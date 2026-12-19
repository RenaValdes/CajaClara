-- =============================================================================
-- CajaClara · Importar cartola y resumen de ingresos/gastos
--
-- Ambas funciones son security invoker: corren con los permisos de quien las
-- llama, así que el RLS de cada tabla sigue aplicando (solo tu empresa).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- importar_cartola: guarda las líneas de una cartola sin duplicar.
--
-- p_filas: arreglo JSON de líneas ya leídas del CSV, en el orden del archivo:
--   [{"fecha":"2026-12-01","descripcion":"...","nro_documento":"123","monto":-50000}, ...]
--   monto en CLP entero: positivo = abono (entra plata), negativo = cargo.
--
-- Dos capas contra duplicados:
--   1. El mismo archivo (mismo sha256) no se procesa dos veces.
--   2. Cada línea lleva una huella; si una cartola nueva se traslapa con una
--      anterior, las líneas repetidas se saltan.
-- -----------------------------------------------------------------------------

create or replace function public.importar_cartola(
  p_empresa_id      uuid,
  p_banco           text,
  p_numero          text,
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
  v_cuenta_id      uuid;
  v_importacion_id uuid;
  v_leidas         integer := jsonb_array_length(p_filas);
  v_nuevas         integer;
begin
  if not public.es_miembro(p_empresa_id) then
    raise exception 'No tienes acceso a esta empresa' using errcode = '42501';
  end if;

  if v_leidas = 0 then
    raise exception 'El archivo no trae movimientos' using errcode = '22023';
  end if;

  -- 1. ¿Este mismo archivo ya se importó?
  if exists (
    select 1 from public.importaciones
    where empresa_id = p_empresa_id and tipo = 'cartola' and sha256 = p_sha256
  ) then
    return jsonb_build_object('archivo_repetido', true, 'filas_leidas', v_leidas, 'filas_nuevas', 0);
  end if;

  -- Cuenta bancaria: se reutiliza si ya existe.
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

  -- 2. Insertar líneas; la huella distingue líneas idénticas del mismo día por
  --    su número de ocurrencia dentro del archivo.
  with filas as (
    select
      f.orden,
      (f.fila ->> 'fecha')::date                as fecha,
      coalesce(f.fila ->> 'descripcion', '')    as descripcion,
      nullif(trim(f.fila ->> 'nro_documento'), '') as nro_documento,
      (f.fila ->> 'monto')::bigint              as monto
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

  return jsonb_build_object('archivo_repetido', false, 'filas_leidas', v_leidas, 'filas_nuevas', v_nuevas);
end;
$$;

revoke execute on function public.importar_cartola(uuid, text, text, text, text, jsonb) from public, anon;
grant execute on function public.importar_cartola(uuid, text, text, text, text, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- resumen_movimientos: ingresos, gastos y neto de la cartola en un período.
-- Sumas en bigint (CLP enteros). p_desde/p_hasta nulos = sin límite.
-- -----------------------------------------------------------------------------

create or replace function public.resumen_movimientos(
  p_empresa_id uuid,
  p_desde      date default null,
  p_hasta      date default null
)
returns table (
  ingresos        bigint,
  gastos          bigint,
  neto            bigint,
  movimientos     bigint,
  primera_fecha   date,
  ultima_fecha    date
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(sum(m.monto) filter (where m.monto > 0), 0)::bigint,
    coalesce(-sum(m.monto) filter (where m.monto < 0), 0)::bigint,
    coalesce(sum(m.monto), 0)::bigint,
    count(*)::bigint,
    min(m.fecha),
    max(m.fecha)
  from public.movimientos_bancarios m
  where m.empresa_id = p_empresa_id
    and (p_desde is null or m.fecha >= p_desde)
    and (p_hasta is null or m.fecha <= p_hasta);
$$;

revoke execute on function public.resumen_movimientos(uuid, date, date) from public, anon;
grant execute on function public.resumen_movimientos(uuid, date, date) to authenticated;
