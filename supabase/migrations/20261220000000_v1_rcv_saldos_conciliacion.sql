-- =============================================================================
-- CajaClara · v1: importar RCV, saldo de cuentas y apoyo a la conciliación
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Saldo informado de cada cuenta (lo trae la columna "Saldo" de la cartola o lo
-- ingresa el usuario). Es el punto de partida del flujo de caja.
-- -----------------------------------------------------------------------------

alter table public.cuentas_bancarias
  add column saldo_actual bigint,
  add column saldo_actual_fecha date,
  add constraint saldo_con_fecha check ((saldo_actual is null) = (saldo_actual_fecha is null));

comment on column public.cuentas_bancarias.saldo_actual is
  'Último saldo conocido (CLP). Saldo de hoy = este valor + movimientos posteriores a saldo_actual_fecha.';

-- Saldo de caja de hoy por cuenta.
create view public.saldos_cuentas
with (security_invoker = true)
as
select
  c.id,
  c.empresa_id,
  c.banco,
  c.numero,
  c.alias,
  c.saldo_actual,
  c.saldo_actual_fecha,
  case
    when c.saldo_actual is null then null
    else c.saldo_actual + coalesce((
      select sum(m.monto) from public.movimientos_bancarios m
      where m.cuenta_id = c.id and m.fecha > c.saldo_actual_fecha
    ), 0)
  end::bigint as saldo_hoy,
  (select max(m.fecha) from public.movimientos_bancarios m where m.cuenta_id = c.id) as ultimo_movimiento
from public.cuentas_bancarias c;

-- -----------------------------------------------------------------------------
-- importar_cartola v2: además guarda el saldo final que trae el archivo.
-- p_saldo_final: {"fecha":"2026-12-17","saldo":15605800} o null.
-- -----------------------------------------------------------------------------

drop function public.importar_cartola(uuid, text, text, text, text, jsonb);

create function public.importar_cartola(
  p_empresa_id      uuid,
  p_banco           text,
  p_numero          text,
  p_nombre_archivo  text,
  p_sha256          text,
  p_filas           jsonb,
  p_saldo_final     jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cuenta_id      uuid;
  v_importacion_id uuid;
  v_leidas         integer := jsonb_array_length(p_filas);
  v_nuevas         integer;
  v_saldo_fecha    date := (p_saldo_final ->> 'fecha')::date;
  v_saldo          bigint := (p_saldo_final ->> 'saldo')::bigint;
begin
  if not public.es_miembro(p_empresa_id) then
    raise exception 'No tienes acceso a esta empresa' using errcode = '42501';
  end if;

  if v_leidas = 0 then
    raise exception 'El archivo no trae movimientos' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.importaciones
    where empresa_id = p_empresa_id and tipo = 'cartola' and sha256 = p_sha256
  ) then
    return jsonb_build_object('archivo_repetido', true, 'filas_leidas', v_leidas, 'filas_nuevas', 0);
  end if;

  select id into v_cuenta_id
  from public.cuentas_bancarias
  where empresa_id = p_empresa_id and banco = trim(p_banco) and numero = trim(p_numero);

  if v_cuenta_id is null then
    insert into public.cuentas_bancarias (empresa_id, banco, numero)
    values (p_empresa_id, trim(p_banco), trim(p_numero))
    returning id into v_cuenta_id;
  end if;

  insert into public.importaciones (empresa_id, tipo, nombre_archivo, sha256, filas_leidas)
  values (p_empresa_id, 'cartola', p_nombre_archivo, p_sha256, v_leidas)
  returning id into v_importacion_id;

  with filas as (
    select
      f.orden,
      (f.fila ->> 'fecha')::date                   as fecha,
      coalesce(f.fila ->> 'descripcion', '')       as descripcion,
      nullif(trim(f.fila ->> 'nro_documento'), '') as nro_documento,
      (f.fila ->> 'monto')::bigint                 as monto
    from jsonb_array_elements(p_filas) with ordinality as f(fila, orden)
  ),
  con_ocurrencia as (
    select
      filas.*,
      row_number() over (
        partition by fecha, monto,
          lower(regexp_replace(trim(descripcion), '\s+', ' ', 'g')),
          coalesce(nro_documento, '')
        order by orden
      )::integer as ocurrencia
    from filas
  ),
  insertadas as (
    insert into public.movimientos_bancarios (
      empresa_id, cuenta_id, importacion_id, fecha, descripcion, nro_documento, monto, huella
    )
    select
      p_empresa_id, v_cuenta_id, v_importacion_id, fecha, descripcion, nro_documento, monto,
      public.huella_movimiento(v_cuenta_id, fecha, monto, descripcion, nro_documento, ocurrencia)
    from con_ocurrencia
    order by orden
    on conflict (cuenta_id, huella) do nothing
    returning 1
  )
  select count(*) into v_nuevas from insertadas;

  update public.importaciones set filas_nuevas = v_nuevas where id = v_importacion_id;

  -- El saldo del archivo reemplaza al guardado solo si es igual o más reciente.
  if v_saldo_fecha is not null and v_saldo is not null then
    update public.cuentas_bancarias
    set saldo_actual = v_saldo, saldo_actual_fecha = v_saldo_fecha
    where id = v_cuenta_id
      and (saldo_actual_fecha is null or saldo_actual_fecha <= v_saldo_fecha);
  end if;

  return jsonb_build_object('archivo_repetido', false, 'filas_leidas', v_leidas, 'filas_nuevas', v_nuevas);
end;
$$;

revoke execute on function public.importar_cartola(uuid, text, text, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.importar_cartola(uuid, text, text, text, text, jsonb, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- importar_rcv: documentos del Registro de Compras y Ventas del SII.
--
-- p_direccion: 'venta' (RCV de ventas, me deben) o 'compra' (RCV de compras, debo).
-- p_filas: [{"tipo_dte":33,"folio":1234,"rut":"76123456-7","razon_social":"...",
--            "fecha_emision":"2026-12-01","monto_exento":0,"monto_neto":100000,
--            "monto_iva":19000,"monto_total":119000}, ...]
--
-- Crea las contrapartes que no existan (con plazo de 30 días por defecto) y salta
-- los documentos que ya estaban: la clave natural es RUT + tipo + folio.
-- -----------------------------------------------------------------------------

create function public.importar_rcv(
  p_empresa_id      uuid,
  p_direccion       text,
  p_nombre_archivo  text,
  p_sha256          text,
  p_filas           jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tipo            text := case p_direccion when 'venta' then 'rcv_ventas' when 'compra' then 'rcv_compras' end;
  v_importacion_id  uuid;
  v_leidas          integer := jsonb_array_length(p_filas);
  v_nuevas          integer;
  v_contrapartes    integer;
begin
  if not public.es_miembro(p_empresa_id) then
    raise exception 'No tienes acceso a esta empresa' using errcode = '42501';
  end if;
  if v_tipo is null then
    raise exception 'Dirección inválida: %', p_direccion using errcode = '22023';
  end if;
  if v_leidas = 0 then
    raise exception 'El archivo no trae documentos' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.importaciones
    where empresa_id = p_empresa_id and tipo = v_tipo and sha256 = p_sha256
  ) then
    return jsonb_build_object('archivo_repetido', true, 'filas_leidas', v_leidas,
                              'filas_nuevas', 0, 'contrapartes_nuevas', 0);
  end if;

  insert into public.importaciones (empresa_id, tipo, nombre_archivo, sha256, filas_leidas)
  values (p_empresa_id, v_tipo, p_nombre_archivo, p_sha256, v_leidas)
  returning id into v_importacion_id;

  -- Contrapartes nuevas.
  with nuevas as (
    insert into public.contrapartes (empresa_id, rut, razon_social, es_cliente, es_proveedor)
    select distinct on (f ->> 'rut')
      p_empresa_id, f ->> 'rut', coalesce(nullif(trim(f ->> 'razon_social'), ''), f ->> 'rut'),
      p_direccion = 'venta', p_direccion = 'compra'
    from jsonb_array_elements(p_filas) f
    on conflict (empresa_id, rut) do nothing
    returning 1
  )
  select count(*) into v_contrapartes from nuevas;

  -- Las que ya existían quedan marcadas como cliente o proveedor según el archivo.
  update public.contrapartes c
  set es_cliente   = c.es_cliente or p_direccion = 'venta',
      es_proveedor = c.es_proveedor or p_direccion = 'compra'
  where c.empresa_id = p_empresa_id
    and c.rut in (select f ->> 'rut' from jsonb_array_elements(p_filas) f)
    and ((p_direccion = 'venta' and not c.es_cliente) or (p_direccion = 'compra' and not c.es_proveedor));

  with insertados as (
    insert into public.documentos (
      empresa_id, contraparte_id, importacion_id, direccion, tipo_dte, folio, rut_contraparte,
      fecha_emision, monto_neto, monto_exento, monto_iva, monto_total
    )
    select
      p_empresa_id, c.id, v_importacion_id, p_direccion,
      (f ->> 'tipo_dte')::smallint, (f ->> 'folio')::bigint, f ->> 'rut',
      (f ->> 'fecha_emision')::date,
      coalesce((f ->> 'monto_neto')::bigint, 0), coalesce((f ->> 'monto_exento')::bigint, 0),
      coalesce((f ->> 'monto_iva')::bigint, 0), (f ->> 'monto_total')::bigint
    from jsonb_array_elements(p_filas) f
    join public.contrapartes c on c.empresa_id = p_empresa_id and c.rut = f ->> 'rut'
    on conflict (empresa_id, direccion, rut_contraparte, tipo_dte, folio) do nothing
    returning 1
  )
  select count(*) into v_nuevas from insertados;

  update public.importaciones set filas_nuevas = v_nuevas where id = v_importacion_id;

  return jsonb_build_object('archivo_repetido', false, 'filas_leidas', v_leidas,
                            'filas_nuevas', v_nuevas, 'contrapartes_nuevas', v_contrapartes);
end;
$$;

revoke execute on function public.importar_rcv(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.importar_rcv(uuid, text, text, text, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- documentos_con_saldo v2: suma contraparte_id y el saldo comprometido por
-- sugerencias pendientes (para no sugerir dos veces el mismo pago).
-- -----------------------------------------------------------------------------

drop view public.documentos_con_saldo;

create view public.documentos_con_saldo
with (security_invoker = true)
as
select
  d.id,
  d.empresa_id,
  d.contraparte_id,
  d.direccion,
  d.tipo_dte,
  d.folio,
  d.rut_contraparte,
  coalesce(c.razon_social, d.rut_contraparte) as razon_social,
  d.fecha_emision,
  d.fecha_vencimiento is null as vencimiento_estimado,
  v.vencimiento,
  case when d.tipo_dte = 61 then -d.monto_total else d.monto_total end as total_con_signo,
  coalesce(p.pagado, 0)::bigint as pagado,
  ((case when d.tipo_dte = 61 then -d.monto_total else d.monto_total end) - coalesce(p.pagado, 0))::bigint as saldo,
  coalesce(p.sugerido, 0)::bigint as sugerido,
  greatest(current_date - v.vencimiento, 0) as dias_vencido,
  case
    when current_date <= v.vencimiento then 'al_dia'
    when current_date - v.vencimiento <= 30 then '1_30'
    when current_date - v.vencimiento <= 60 then '31_60'
    else 'mas_60'
  end as tramo
from public.documentos d
left join public.contrapartes c on c.id = d.contraparte_id
cross join lateral (
  select coalesce(d.fecha_vencimiento, d.fecha_emision + coalesce(c.plazo_pago_dias, 30)) as vencimiento
) v
left join lateral (
  select
    sum(x.monto_aplicado) filter (where x.estado = 'confirmada') as pagado,
    sum(x.monto_aplicado) filter (where x.estado = 'sugerida') as sugerido
  from public.conciliaciones x
  where x.documento_id = d.id
) p on true
where not d.anulado;

comment on view public.documentos_con_saldo is
  'CxC/CxP por antigüedad. Vencimiento = fecha_vencimiento o emisión + plazo de la contraparte (supuesto visible).';

-- Movimientos con lo que ya tienen conciliado (confirmado o sugerido).
create view public.movimientos_con_conciliacion
with (security_invoker = true)
as
select
  m.id,
  m.empresa_id,
  m.cuenta_id,
  m.fecha,
  m.descripcion,
  m.nro_documento,
  m.monto,
  coalesce(x.confirmado, 0)::bigint as conciliado,
  coalesce(x.sugerido, 0)::bigint as sugerido,
  (abs(m.monto) - coalesce(x.confirmado, 0) - coalesce(x.sugerido, 0))::bigint as disponible
from public.movimientos_bancarios m
left join lateral (
  select
    sum(c.monto_aplicado) filter (where c.estado = 'confirmada') as confirmado,
    sum(c.monto_aplicado) filter (where c.estado = 'sugerida') as sugerido
  from public.conciliaciones c
  where c.movimiento_id = m.id
) x on true;

revoke all on public.saldos_cuentas, public.documentos_con_saldo, public.movimientos_con_conciliacion from anon;
