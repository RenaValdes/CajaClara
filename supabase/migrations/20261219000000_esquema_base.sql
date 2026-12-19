-- =============================================================================
-- CajaClara · Esquema base (v1)
--
-- Reglas que este archivo hace cumplir (ver CLAUDE.md del proyecto):
--   * Montos en CLP como enteros (bigint). Nunca float.
--   * Row Level Security en todas las tablas: cada empresa ve solo lo suyo.
--   * Claves de unicidad naturales para que reimportar un archivo no duplique.
--   * Las relaciones entre tablas llevan empresa_id en la FK, así una fila de
--     una empresa nunca puede apuntar a una fila de otra.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utilidades
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Empresas y quién pertenece a cada una
-- -----------------------------------------------------------------------------

create table public.empresas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (length(trim(nombre)) > 0),
  -- RUT normalizado: sin puntos, con guion y DV en mayúscula. Ej: 76123456-K
  rut         text not null unique check (rut ~ '^[0-9]{7,8}-[0-9K]$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.empresas is 'Cada pyme cliente. Todo dato de negocio cuelga de una empresa.';

create table public.miembros_empresa (
  empresa_id  uuid not null references public.empresas (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  -- Sin roles complejos en la v1: el dueño y quien él invite.
  rol         text not null default 'dueno' check (rol in ('dueno', 'miembro')),
  created_at  timestamptz not null default now(),
  primary key (empresa_id, user_id)
);

create index miembros_empresa_user_id_idx on public.miembros_empresa (user_id);

comment on table public.miembros_empresa is 'Usuarios de Supabase Auth con acceso a una empresa. Base de todas las políticas RLS.';

-- ¿El usuario de la sesión pertenece a esta empresa?
-- security definer para poder leer miembros_empresa sin recursión de RLS.
create or replace function public.es_miembro(p_empresa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.miembros_empresa m
    where m.empresa_id = p_empresa_id
      and m.user_id = (select auth.uid())
  );
$$;

-- Crear una empresa y quedar como su dueño, en una sola transacción.
-- Es la única vía para crear empresas desde la app (no hay política de INSERT).
create or replace function public.crear_empresa(p_nombre text, p_rut text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id   uuid;
begin
  if v_user is null then
    raise exception 'Debes iniciar sesión para crear una empresa';
  end if;

  insert into public.empresas (nombre, rut)
  values (trim(p_nombre), upper(replace(replace(trim(p_rut), '.', ''), ' ', '')))
  returning id into v_id;

  insert into public.miembros_empresa (empresa_id, user_id, rol)
  values (v_id, v_user, 'dueno');

  return v_id;
end;
$$;

revoke execute on function public.crear_empresa(text, text) from public, anon;
grant execute on function public.crear_empresa(text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Registro de archivos importados (RCV del SII, cartolas)
-- -----------------------------------------------------------------------------

create table public.importaciones (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references public.empresas (id) on delete cascade,
  tipo            text not null check (tipo in ('rcv_ventas', 'rcv_compras', 'cartola')),
  nombre_archivo  text not null,
  -- Hash del archivo: subir dos veces el mismo archivo se detecta al tiro.
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  filas_leidas    integer not null default 0 check (filas_leidas >= 0),
  filas_nuevas    integer not null default 0 check (filas_nuevas >= 0),
  creado_por      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  unique (empresa_id, id),
  unique (empresa_id, tipo, sha256)
);

-- -----------------------------------------------------------------------------
-- Contrapartes: clientes y proveedores, con su plazo de pago
-- -----------------------------------------------------------------------------

create table public.contrapartes (
  id                uuid primary key default gen_random_uuid(),
  empresa_id        uuid not null references public.empresas (id) on delete cascade,
  rut               text not null check (rut ~ '^[0-9]{7,8}-[0-9K]$'),
  razon_social      text not null,
  es_cliente        boolean not null default false,
  es_proveedor      boolean not null default false,
  -- Días para calcular el vencimiento cuando el documento no lo trae (el RCV no lo trae).
  plazo_pago_dias   integer not null default 30 check (plazo_pago_dias between 0 and 365),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (empresa_id, id),
  unique (empresa_id, rut)
);

-- -----------------------------------------------------------------------------
-- Documentos tributarios (facturas, notas de crédito/débito) del RCV
-- -----------------------------------------------------------------------------

create table public.documentos (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas (id) on delete cascade,
  contraparte_id      uuid,
  importacion_id      uuid,
  -- venta = me deben (CxC) · compra = debo (CxP)
  direccion           text not null check (direccion in ('venta', 'compra')),
  -- Código SII: 33 factura, 34 exenta, 46 compra, 56 nota débito, 61 nota crédito, etc.
  tipo_dte            smallint not null check (tipo_dte > 0),
  folio               bigint not null check (folio > 0),
  rut_contraparte     text not null check (rut_contraparte ~ '^[0-9]{7,8}-[0-9K]$'),
  fecha_emision       date not null,
  -- Si viene vacío se usa fecha_emision + plazo de la contraparte (ver vista).
  fecha_vencimiento   date check (fecha_vencimiento is null or fecha_vencimiento >= fecha_emision),
  -- Montos CLP enteros y siempre positivos; el signo de una nota de crédito lo da tipo_dte.
  monto_neto          bigint not null default 0 check (monto_neto >= 0),
  monto_exento        bigint not null default 0 check (monto_exento >= 0),
  monto_iva           bigint not null default 0 check (monto_iva >= 0),
  monto_total         bigint not null check (monto_total >= 0),
  anulado             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (empresa_id, id),
  -- Clave natural: un mismo documento del SII no entra dos veces al reimportar.
  unique (empresa_id, direccion, rut_contraparte, tipo_dte, folio),
  foreign key (empresa_id, contraparte_id) references public.contrapartes (empresa_id, id),
  foreign key (empresa_id, importacion_id) references public.importaciones (empresa_id, id)
);

create index documentos_vencimiento_idx on public.documentos (empresa_id, direccion, fecha_vencimiento);
create index documentos_contraparte_idx on public.documentos (empresa_id, contraparte_id);

-- -----------------------------------------------------------------------------
-- Cuentas y movimientos bancarios (cartolas)
-- -----------------------------------------------------------------------------

create table public.cuentas_bancarias (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas (id) on delete cascade,
  banco         text not null,
  numero        text not null,
  alias         text,
  moneda        text not null default 'CLP' check (moneda = 'CLP'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (empresa_id, id),
  unique (empresa_id, banco, numero)
);

create table public.movimientos_bancarios (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references public.empresas (id) on delete cascade,
  cuenta_id        uuid not null,
  importacion_id   uuid,
  fecha            date not null,
  descripcion      text not null default '',
  nro_documento    text,
  -- Positivo = abono (entra plata) · negativo = cargo (sale plata). CLP entero.
  monto            bigint not null check (monto <> 0),
  saldo            bigint,
  -- Huella estable que calcula el importador a partir de
  -- (cuenta, fecha, monto, descripción, nro_documento, n° de ocurrencia en el día).
  -- El n° de ocurrencia distingue dos movimientos idénticos reales del mismo día.
  huella           text not null,
  created_at       timestamptz not null default now(),
  unique (empresa_id, id),
  unique (cuenta_id, huella),
  foreign key (empresa_id, cuenta_id) references public.cuentas_bancarias (empresa_id, id) on delete cascade,
  foreign key (empresa_id, importacion_id) references public.importaciones (empresa_id, id)
);

create index movimientos_fecha_idx on public.movimientos_bancarios (empresa_id, fecha);

-- Fórmula única de la huella, para que importador y seed calculen lo mismo.
-- p_ocurrencia = 1 para la primera línea idéntica del día en la cartola, 2 para la segunda, etc.
create or replace function public.huella_movimiento(
  p_cuenta_id uuid,
  p_fecha date,
  p_monto bigint,
  p_descripcion text,
  p_nro_documento text,
  p_ocurrencia integer
)
returns text
language sql
immutable
set search_path = ''
as $$
  select md5(concat_ws('|',
    p_cuenta_id::text,
    p_fecha::text,
    p_monto::text,
    lower(regexp_replace(trim(coalesce(p_descripcion, '')), '\s+', ' ', 'g')),
    coalesce(trim(p_nro_documento), ''),
    p_ocurrencia::text
  ));
$$;

-- -----------------------------------------------------------------------------
-- Conciliaciones: qué movimiento paga qué documento
-- -----------------------------------------------------------------------------

create table public.conciliaciones (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references public.empresas (id) on delete cascade,
  documento_id     uuid not null,
  movimiento_id    uuid not null,
  -- Permite pagos parciales y un movimiento que paga varias facturas.
  monto_aplicado   bigint not null check (monto_aplicado > 0),
  -- La app sugiere, el usuario confirma.
  estado           text not null default 'sugerida' check (estado in ('sugerida', 'confirmada', 'rechazada')),
  origen           text not null default 'automatica' check (origen in ('automatica', 'manual')),
  confirmada_por   uuid references auth.users (id) on delete set null,
  confirmada_en    timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (documento_id, movimiento_id),
  check ((estado = 'confirmada') = (confirmada_en is not null)),
  foreign key (empresa_id, documento_id) references public.documentos (empresa_id, id) on delete cascade,
  foreign key (empresa_id, movimiento_id) references public.movimientos_bancarios (empresa_id, id) on delete cascade
);

create index conciliaciones_movimiento_idx on public.conciliaciones (movimiento_id);

-- -----------------------------------------------------------------------------
-- Gastos recurrentes ingresados a mano (sueldos, arriendo, impuestos...)
-- -----------------------------------------------------------------------------

create table public.gastos_recurrentes (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references public.empresas (id) on delete cascade,
  descripcion    text not null,
  categoria      text not null default 'otro'
                 check (categoria in ('sueldos', 'arriendo', 'impuestos', 'servicios', 'creditos', 'otro')),
  monto          bigint not null check (monto > 0),
  frecuencia     text not null default 'mensual'
                 check (frecuencia in ('semanal', 'quincenal', 'mensual', 'anual', 'unica')),
  -- Para frecuencia mensual/anual: día del mes en que se paga (29–31 se ajusta al último día).
  dia_pago       smallint check (dia_pago between 1 and 31),
  fecha_inicio   date not null default current_date,
  fecha_fin      date check (fecha_fin is null or fecha_fin >= fecha_inicio),
  activo         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- updated_at automático
-- -----------------------------------------------------------------------------

create trigger empresas_updated_at before update on public.empresas
  for each row execute function public.set_updated_at();
create trigger contrapartes_updated_at before update on public.contrapartes
  for each row execute function public.set_updated_at();
create trigger documentos_updated_at before update on public.documentos
  for each row execute function public.set_updated_at();
create trigger cuentas_bancarias_updated_at before update on public.cuentas_bancarias
  for each row execute function public.set_updated_at();
create trigger conciliaciones_updated_at before update on public.conciliaciones
  for each row execute function public.set_updated_at();
create trigger gastos_recurrentes_updated_at before update on public.gastos_recurrentes
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.empresas              enable row level security;
alter table public.miembros_empresa      enable row level security;
alter table public.importaciones         enable row level security;
alter table public.contrapartes          enable row level security;
alter table public.documentos            enable row level security;
alter table public.cuentas_bancarias     enable row level security;
alter table public.movimientos_bancarios enable row level security;
alter table public.conciliaciones        enable row level security;
alter table public.gastos_recurrentes    enable row level security;

-- Empresas: se ven y editan las propias; se crean solo con crear_empresa().
create policy "empresas: miembros leen" on public.empresas
  for select to authenticated using (public.es_miembro(id));
create policy "empresas: miembros editan" on public.empresas
  for update to authenticated using (public.es_miembro(id)) with check (public.es_miembro(id));

-- Miembros: cada uno ve las membresías de sus empresas. Altas y bajas, por ahora,
-- solo desde el servidor (service_role) o crear_empresa().
create policy "miembros: ver los de mis empresas" on public.miembros_empresa
  for select to authenticated using (public.es_miembro(empresa_id));

-- Tablas de negocio: un miembro hace todo dentro de su empresa, nada fuera de ella.
create policy "importaciones: solo mi empresa" on public.importaciones
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));
create policy "contrapartes: solo mi empresa" on public.contrapartes
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));
create policy "documentos: solo mi empresa" on public.documentos
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));
create policy "cuentas_bancarias: solo mi empresa" on public.cuentas_bancarias
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));
create policy "movimientos_bancarios: solo mi empresa" on public.movimientos_bancarios
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));
create policy "conciliaciones: solo mi empresa" on public.conciliaciones
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));
create policy "gastos_recurrentes: solo mi empresa" on public.gastos_recurrentes
  for all to authenticated
  using (public.es_miembro(empresa_id)) with check (public.es_miembro(empresa_id));

-- -----------------------------------------------------------------------------
-- Vista de apoyo: saldo pendiente y antigüedad de cada documento
-- security_invoker = la vista respeta el RLS de quien consulta.
-- -----------------------------------------------------------------------------

create view public.documentos_con_saldo
with (security_invoker = true)
as
select
  d.id,
  d.empresa_id,
  d.direccion,
  d.tipo_dte,
  d.folio,
  d.rut_contraparte,
  c.razon_social,
  d.fecha_emision,
  coalesce(d.fecha_vencimiento, d.fecha_emision + coalesce(c.plazo_pago_dias, 30)) as vencimiento,
  -- Nota de crédito (61) resta.
  case when d.tipo_dte = 61 then -d.monto_total else d.monto_total end as total_con_signo,
  coalesce(p.pagado, 0) as pagado,
  (case when d.tipo_dte = 61 then -d.monto_total else d.monto_total end) - coalesce(p.pagado, 0) as saldo,
  greatest(current_date - coalesce(d.fecha_vencimiento, d.fecha_emision + coalesce(c.plazo_pago_dias, 30)), 0) as dias_vencido,
  case
    when current_date <= coalesce(d.fecha_vencimiento, d.fecha_emision + coalesce(c.plazo_pago_dias, 30)) then 'al_dia'
    when current_date - coalesce(d.fecha_vencimiento, d.fecha_emision + coalesce(c.plazo_pago_dias, 30)) <= 30 then '1_30'
    when current_date - coalesce(d.fecha_vencimiento, d.fecha_emision + coalesce(c.plazo_pago_dias, 30)) <= 60 then '31_60'
    else 'mas_60'
  end as tramo
from public.documentos d
left join public.contrapartes c on c.id = d.contraparte_id
left join lateral (
  select sum(x.monto_aplicado)::bigint as pagado
  from public.conciliaciones x
  where x.documento_id = d.id and x.estado = 'confirmada'
) p on true
where not d.anulado;

comment on view public.documentos_con_saldo is
  'CxC/CxP por antigüedad. Vencimiento = fecha_vencimiento o emisión + plazo de la contraparte (supuesto visible).';

-- -----------------------------------------------------------------------------
-- Visitantes sin sesión (rol anon) no tocan nada, ni hoy ni en tablas futuras.
-- -----------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
