-- =============================================================================
-- CajaClara v1.1: cuadre del F29 contra el RCV.
--
-- 1. documentos.monto_iva_no_recuperable: el RCV de compras trae el IVA no
--    recuperable aparte; sirve para calcular el crédito fiscal. monto_iva sigue
--    siendo el IVA total del documento.
-- 2. importar_rcv lo guarda, y al reimportar un archivo lo completa en los
--    documentos que ya estaban (aunque el archivo sea repetido).
-- 3. declaraciones_f29: lo declarado en el F29 de cada mes (a mano o por
--    plantilla CSV). Códigos según las instrucciones del SII:
--    https://www.sii.cl/servicios_online/instrucciones_f29_20241112.pdf
-- =============================================================================

alter table public.documentos
  add column monto_iva_no_recuperable bigint not null default 0
    check (monto_iva_no_recuperable >= 0);

alter table public.documentos
  add constraint documentos_iva_no_rec_menor_que_iva check (monto_iva_no_recuperable <= monto_iva);

-- -----------------------------------------------------------------------------
-- importar_rcv v2
-- -----------------------------------------------------------------------------

create or replace function public.importar_rcv(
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
  v_actualizados    integer;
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

  -- Completa el IVA no recuperable de documentos ya cargados (antes no se guardaba).
  -- Corre también si el archivo es repetido: reimportar un RCV de compras lo corrige.
  with corregidos as (
    update public.documentos d
    set monto_iva_no_recuperable = coalesce((f ->> 'monto_iva_no_recuperable')::bigint, 0)
    from jsonb_array_elements(p_filas) f
    where d.empresa_id = p_empresa_id
      and d.direccion = p_direccion
      and d.rut_contraparte = f ->> 'rut'
      and d.tipo_dte = (f ->> 'tipo_dte')::smallint
      and d.folio = (f ->> 'folio')::bigint
      and d.monto_iva_no_recuperable is distinct from coalesce((f ->> 'monto_iva_no_recuperable')::bigint, 0)
    returning 1
  )
  select count(*) into v_actualizados from corregidos;

  if exists (
    select 1 from public.importaciones
    where empresa_id = p_empresa_id and tipo = v_tipo and sha256 = p_sha256
  ) then
    return jsonb_build_object('archivo_repetido', true, 'filas_leidas', v_leidas,
                              'filas_nuevas', 0, 'contrapartes_nuevas', 0,
                              'documentos_actualizados', v_actualizados);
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
      fecha_emision, monto_neto, monto_exento, monto_iva, monto_iva_no_recuperable, monto_total
    )
    select
      p_empresa_id, c.id, v_importacion_id, p_direccion,
      (f ->> 'tipo_dte')::smallint, (f ->> 'folio')::bigint, f ->> 'rut',
      (f ->> 'fecha_emision')::date,
      coalesce((f ->> 'monto_neto')::bigint, 0), coalesce((f ->> 'monto_exento')::bigint, 0),
      coalesce((f ->> 'monto_iva')::bigint, 0), coalesce((f ->> 'monto_iva_no_recuperable')::bigint, 0),
      (f ->> 'monto_total')::bigint
    from jsonb_array_elements(p_filas) f
    join public.contrapartes c on c.empresa_id = p_empresa_id and c.rut = f ->> 'rut'
    on conflict (empresa_id, direccion, rut_contraparte, tipo_dte, folio) do nothing
    returning 1
  )
  select count(*) into v_nuevas from insertados;

  update public.importaciones set filas_nuevas = v_nuevas where id = v_importacion_id;

  return jsonb_build_object('archivo_repetido', false, 'filas_leidas', v_leidas,
                            'filas_nuevas', v_nuevas, 'contrapartes_nuevas', v_contrapartes,
                            'documentos_actualizados', v_actualizados);
end;
$$;

-- -----------------------------------------------------------------------------
-- declaraciones_f29
-- -----------------------------------------------------------------------------

create table public.declaraciones_f29 (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas (id) on delete cascade,
  -- Primer día del mes que se declara.
  periodo     date not null check (extract(day from periodo) = 1),
  -- Montos CLP enteros, tal como aparecen en el formulario.
  c502        bigint not null default 0 check (c502 >= 0), -- débito: facturas emitidas
  c510        bigint not null default 0 check (c510 >= 0), -- débito: notas de crédito emitidas (resta)
  c538        bigint not null default 0 check (c538 >= 0), -- total débitos
  c520        bigint not null default 0 check (c520 >= 0), -- crédito: facturas recibidas del giro
  c528        bigint not null default 0 check (c528 >= 0), -- crédito: notas de crédito recibidas (resta)
  c504        bigint not null default 0 check (c504 >= 0), -- remanente de crédito del mes anterior
  c537        bigint not null default 0 check (c537 >= 0), -- total créditos
  c089        bigint not null default 0 check (c089 >= 0), -- IVA determinado (a pagar)
  c077        bigint not null default 0 check (c077 >= 0), -- remanente para el mes siguiente
  c563        bigint check (c563 >= 0),                    -- ingresos brutos (base del PPM), opcional
  c142        bigint check (c142 >= 0),                    -- ventas exentas, opcional
  origen      text not null default 'manual' check (origen in ('manual', 'archivo')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (empresa_id, periodo),
  check (c089 = 0 or c077 = 0)
);

create trigger declaraciones_f29_updated_at before update on public.declaraciones_f29
  for each row execute function public.set_updated_at();

alter table public.declaraciones_f29 enable row level security;

create policy "declaraciones_f29: solo mi empresa" on public.declaraciones_f29
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));

revoke all on public.declaraciones_f29 from anon;

comment on table public.declaraciones_f29 is
  'Lo declarado en el F29 de cada mes, para cuadrarlo contra el RCV. Ingreso manual o plantilla CSV; sin conexión al SII.';
