-- =============================================================================
-- CajaClara · Datos de prueba INVENTADOS (solo para probar)
--
-- Cómo cargarlo:
--   * Supabase en la nube: pega este archivo en el SQL Editor y presiona Run.
--   * Supabase local (Docker): se carga solo con `supabase start` / `supabase db reset`.
-- Es para el proyecto de pruebas: nunca lo cargues donde haya clientes reales.
-- Se puede correr más de una vez sin duplicar datos.
--
-- Usuario demo:  demo@cajaclara.test  /  demo1234
-- Empresa:       Distribuidora Los Aromos SpA (ficticia)
-- Todas las fechas se calculan desde hoy, para que siempre haya facturas
-- al día, vencidas 1–30, 31–60 y más de 60 días.
-- =============================================================================

-- Usuario demo en Supabase Auth -----------------------------------------------
-- Si ya creaste demo@cajaclara.test en el panel (Authentication → Users), se usa
-- ese. Si no existe, se crea aquí con contraseña demo1234.
do $$
declare
  v_id uuid := 'd0000000-0000-4000-8000-000000000001';
begin
  -- Se busca por id y por correo: si alguien le cambió el correo al usuario demo,
  -- igual se reconoce y el seed se puede correr otra vez sin error.
  if exists (select 1 from auth.users where id = v_id or lower(email) = 'demo@cajaclara.test') then
    raise notice 'El usuario demo ya existe: se reutiliza.';
    return;
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id,
    'authenticated', 'authenticated', 'demo@cajaclara.test',
    extensions.crypt('demo1234', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) values (
    'd0000000-0000-4000-8000-000000000002', v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', 'demo@cajaclara.test', 'email_verified', true),
    'email', now(), now(), now()
  );
end;
$$;

-- Datos de negocio --------------------------------------------------------------
do $$
declare
  v_user     uuid;
  v_emp      constant uuid := 'e0000000-0000-4000-8000-000000000001';
  v_cuenta   uuid;
  v_clientes uuid[];
  v_provs    uuid[];
  v_cp       record;
  v_doc      uuid;
  v_mov      uuid;
  v_emision  date;
  v_pago     date;
  v_neto     bigint;
  v_iva      bigint;
  v_total    bigint;
  v_tipo     smallint;
  i          integer;
begin
  select id into v_user from auth.users
  where lower(email) = 'demo@cajaclara.test' or id = 'd0000000-0000-4000-8000-000000000001'
  order by (lower(email) = 'demo@cajaclara.test') desc
  limit 1;

  -- Correr el seed dos veces no duplica nada.
  if exists (select 1 from public.empresas where id = v_emp) then
    raise notice 'Los datos demo ya estaban cargados: no se hizo nada.';
    return;
  end if;

  insert into public.empresas (id, nombre, rut)
  values (v_emp, 'Distribuidora Los Aromos SpA', '76543210-3');

  insert into public.miembros_empresa (empresa_id, user_id, rol)
  values (v_emp, v_user, 'dueno');

  -- 6 clientes y 4 proveedores, con distintos plazos de pago.
  insert into public.contrapartes (empresa_id, rut, razon_social, es_cliente, es_proveedor, plazo_pago_dias)
  values
    (v_emp, '77111222-6', 'Minimarket Don Lucho Ltda',       true,  false, 30),
    (v_emp, '76222333-3', 'Almacenes La Esquina SpA',        true,  false, 45),
    (v_emp, '78333444-5', 'Restaurante El Fogón Ltda',       true,  false, 30),
    (v_emp, '76444555-4', 'Botillería San Pedro SpA',        true,  false, 15),
    (v_emp, '77555666-8', 'Supermercados del Valle S.A.',    true,  false, 60),
    (v_emp, '76666777-5', 'Casino Industrial Norte Ltda',    true,  false, 30),
    (v_emp, '79777888-5', 'Importadora Andes Foods S.A.',    false, true,  30),
    (v_emp, '76888999-6', 'Embotelladora Central SpA',       false, true,  45),
    (v_emp, '77999000-1', 'Transportes Rápido Sur Ltda',     false, true,  15),
    (v_emp, '76100200-7', 'Envases y Embalajes Maipo SpA',   false, true,  30);

  select array_agg(id order by rut) into v_clientes
  from public.contrapartes where empresa_id = v_emp and es_cliente;
  select array_agg(id order by rut) into v_provs
  from public.contrapartes where empresa_id = v_emp and es_proveedor;

  -- Saldo informado hoy (lo que diría la última cartola).
  insert into public.cuentas_bancarias (empresa_id, banco, numero, alias, saldo_actual, saldo_actual_fecha)
  values (v_emp, 'Banco Demo', '000-12345-67', 'Cuenta corriente', 9850000, current_date)
  returning id into v_cuenta;

  -- 22 documentos de venta (me deben) -------------------------------------------
  for i in 1..22 loop
    select * into v_cp from public.contrapartes where id = v_clientes[(i % 6) + 1];
    v_emision := current_date - ((i * 11) % 130);
    v_neto    := (200 + ((i * 379) % 2400)) * 1000;
    v_tipo    := case when i = 7 then 61 else 33 end;  -- una nota de crédito
    if v_tipo = 61 then v_neto := 150000; end if;
    v_iva     := (v_neto * 19 + 50) / 100;               -- IVA 19 %, redondeo entero
    v_total   := v_neto + v_iva;

    insert into public.documentos (
      empresa_id, contraparte_id, direccion, tipo_dte, folio, rut_contraparte,
      fecha_emision, monto_neto, monto_iva, monto_total
    ) values (
      v_emp, v_cp.id, 'venta', v_tipo, 1000 + i, v_cp.rut,
      v_emision, v_neto, v_iva, v_total
    ) returning id into v_doc;

    -- Un tercio ya está pagado (cruzado con la cartola y confirmado).
    -- La factura 8 tiene un pago calzado pero solo SUGERIDO, para probar la confirmación.
    -- La factura 10 tiene un abono parcial (la mitad).
    v_pago := v_emision + v_cp.plazo_pago_dias - 3;
    if v_tipo = 33 and (i % 3 = 0 or i in (8, 10)) and v_pago < current_date
       and v_pago > current_date - 90 then
      if i = 10 then v_total := v_total / 2; end if;

      insert into public.movimientos_bancarios (empresa_id, cuenta_id, fecha, descripcion, nro_documento, monto, huella)
      values (v_emp, v_cuenta, v_pago, 'TRANSF DE ' || upper(v_cp.razon_social), (1000 + i)::text, v_total,
              public.huella_movimiento(v_cuenta, v_pago, v_total, 'TRANSF DE ' || upper(v_cp.razon_social), (1000 + i)::text, 1))
      returning id into v_mov;

      insert into public.conciliaciones (
        empresa_id, documento_id, movimiento_id, monto_aplicado, estado, origen, confirmada_por, confirmada_en
      ) values (
        v_emp, v_doc, v_mov, v_total,
        case when i = 8 then 'sugerida' else 'confirmada' end,
        'automatica',
        case when i = 8 then null else v_user end,
        case when i = 8 then null else now() end
      );
    end if;
  end loop;

  -- 10 documentos de compra (debo) ----------------------------------------------
  for i in 1..10 loop
    select * into v_cp from public.contrapartes where id = v_provs[(i % 4) + 1];
    v_emision := current_date - ((i * 13) % 100);
    v_neto    := (150 + ((i * 523) % 1800)) * 1000;
    v_iva     := (v_neto * 19 + 50) / 100;
    v_total   := v_neto + v_iva;

    insert into public.documentos (
      empresa_id, contraparte_id, direccion, tipo_dte, folio, rut_contraparte,
      fecha_emision, monto_neto, monto_iva, monto_total
    ) values (
      v_emp, v_cp.id, 'compra', 33, 5000 + i * 7, v_cp.rut,
      v_emision, v_neto, v_iva, v_total
    ) returning id into v_doc;

    -- La mitad ya está pagada.
    v_pago := v_emision + v_cp.plazo_pago_dias;
    if i % 2 = 0 and v_pago < current_date and v_pago > current_date - 90 then
      insert into public.movimientos_bancarios (empresa_id, cuenta_id, fecha, descripcion, nro_documento, monto, huella)
      values (v_emp, v_cuenta, v_pago, 'PAGO A ' || upper(v_cp.razon_social), (5000 + i * 7)::text, -v_total,
              public.huella_movimiento(v_cuenta, v_pago, -v_total, 'PAGO A ' || upper(v_cp.razon_social), (5000 + i * 7)::text, 1))
      returning id into v_mov;

      insert into public.conciliaciones (
        empresa_id, documento_id, movimiento_id, monto_aplicado, estado, origen, confirmada_por, confirmada_en
      ) values (v_emp, v_doc, v_mov, v_total, 'confirmada', 'manual', v_user, now());
    end if;
  end loop;

  -- Gastos fijos ingresados a mano ----------------------------------------------
  insert into public.gastos_recurrentes (empresa_id, descripcion, categoria, monto, frecuencia, dia_pago, fecha_inicio)
  values
    (v_emp, 'Sueldos (5 personas)',      'sueldos',   4800000, 'mensual', 30, current_date - 365),
    (v_emp, 'Arriendo bodega',           'arriendo',  1200000, 'mensual', 5,  current_date - 365),
    (v_emp, 'F29 (IVA y PPM, estimado)', 'impuestos',  900000, 'mensual', 20, current_date - 365),
    (v_emp, 'Contador',                  'servicios',  250000, 'mensual', 10, current_date - 365);

  -- Esos gastos también salieron en la cartola los últimos dos meses.
  for i in 1..2 loop
    insert into public.movimientos_bancarios (empresa_id, cuenta_id, fecha, descripcion, monto, huella)
    values
      (v_emp, v_cuenta, current_date - (i * 30) + 2, 'PAGO REMUNERACIONES', -4800000,
       public.huella_movimiento(v_cuenta, current_date - (i * 30) + 2, -4800000, 'PAGO REMUNERACIONES', null, 1)),
      (v_emp, v_cuenta, current_date - (i * 30) - 20, 'ARRIENDO BODEGA', -1200000,
       public.huella_movimiento(v_cuenta, current_date - (i * 30) - 20, -1200000, 'ARRIENDO BODEGA', null, 1));
  end loop;
end;
$$;

-- F29 de ejemplo (cuadre F29) ---------------------------------------------------
-- Dos meses declarados: el antepasado cuadra con el RCV; el pasado no, porque
-- se declararon $50.000 de más en IVA de compras (como si se hubiera colado una
-- factura de activo fijo en el código 520). Bloque aparte para que, si los datos
-- demo ya estaban cargados, al correr el seed de nuevo igual se agreguen.
do $$
declare
  v_emp    constant uuid := 'e0000000-0000-4000-8000-000000000001';
  v_pasado constant date := (date_trunc('month', current_date) - interval '1 month')::date;
begin
  if not exists (select 1 from public.empresas where id = v_emp) then
    return;
  end if;
  if to_regclass('public.declaraciones_f29') is null then
    raise notice 'Falta la migración del cuadre F29: corre "npx supabase db push" y vuelve a correr este archivo.';
    return;
  end if;

  with rcv as (
    select
      date_trunc('month', fecha_emision)::date as periodo,
      sum(monto_iva) filter (where direccion = 'venta' and tipo_dte in (30, 33)) as iva_fact_emit,
      sum(monto_iva) filter (where direccion = 'venta' and tipo_dte in (60, 61)) as iva_nc_emit,
      sum(case when tipo_dte in (60, 61) then -monto_iva else monto_iva end)
        filter (where direccion = 'venta') as debito,
      sum(monto_iva - monto_iva_no_recuperable)
        filter (where direccion = 'compra' and tipo_dte in (30, 33)) as iva_fact_rec,
      sum(monto_iva - monto_iva_no_recuperable)
        filter (where direccion = 'compra' and tipo_dte in (60, 61)) as iva_nc_rec,
      sum(case when tipo_dte in (60, 61) then -1 else 1 end * (monto_iva - monto_iva_no_recuperable))
        filter (where direccion = 'compra') as credito,
      sum(case when tipo_dte in (60, 61) then -1 else 1 end * (monto_neto + monto_exento))
        filter (where direccion = 'venta') as ventas
    from public.documentos
    where empresa_id = v_emp
      and fecha_emision >= v_pasado - interval '1 month'
      and fecha_emision < v_pasado + interval '1 month'
    group by 1
  ), base as (
    select periodo,
      coalesce(iva_fact_emit, 0) as c502, coalesce(iva_nc_emit, 0) as c510, coalesce(debito, 0) as c538,
      coalesce(iva_fact_rec, 0) + case when periodo = v_pasado then 50000 else 0 end as c520,
      coalesce(iva_nc_rec, 0) as c528,
      coalesce(credito, 0) + case when periodo = v_pasado then 50000 else 0 end as c537,
      coalesce(ventas, 0) as c563
    from rcv
  )
  insert into public.declaraciones_f29
    (empresa_id, periodo, c502, c510, c538, c520, c528, c504, c537, c089, c077, c563, origen)
  select v_emp, periodo, c502, c510, c538, c520, c528, 0, c537,
    greatest(c538 - c537, 0), greatest(c537 - c538, 0), greatest(c563, 0), 'manual'
  from base
  on conflict (empresa_id, periodo) do nothing;
end;
$$;
