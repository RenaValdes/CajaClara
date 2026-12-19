// Prueba del esquema SQL sin Docker ni Supabase: aplica las migraciones y el
// seed en un Postgres en memoria (PGlite) con una imitación mínima del esquema
// `auth` de Supabase, y comprueba las reglas de CLAUDE.md.
//
// Uso: npm run db:probar

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const raiz = new URL("..", import.meta.url).pathname;
const db = new PGlite({ extensions: { pgcrypto } });

// --- Imitación mínima de Supabase -------------------------------------------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema extensions;
  create extension pgcrypto with schema extensions;

  create schema auth;
  create table auth.users (
    instance_id uuid, id uuid primary key, aud text, role text, email text,
    encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text,
    email_change_token_new text, email_change text
  );
  create table auth.identities (
    id uuid primary key, user_id uuid references auth.users (id), provider_id text,
    identity_data jsonb, provider text, last_sign_in_at timestamptz,
    created_at timestamptz, updated_at timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
  $$;

  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`);

// --- Migraciones y seed -----------------------------------------------------
const dirMigraciones = join(raiz, "supabase/migrations");
for (const archivo of readdirSync(dirMigraciones).filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(join(dirMigraciones, archivo), "utf8"));
  console.log(`migración aplicada: ${archivo}`);
}
await db.exec(readFileSync(join(raiz, "supabase/seed.sql"), "utf8"));
console.log("seed aplicado\n");

// --- Utilidades ---------------------------------------------------------------
const DEMO = "d0000000-0000-4000-8000-000000000001";
const OTRO = "a0000000-0000-4000-8000-000000000099";
const EMPRESA_DEMO = "e0000000-0000-4000-8000-000000000001";
let fallas = 0;

async function comoUsuario(userId, fn) {
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [
      userId ? JSON.stringify({ sub: userId, role: "authenticated" }) : "",
    ]);
    await db.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

async function uno(sql, params = []) {
  const { rows } = await db.query(sql, params);
  return rows[0];
}

async function prueba(nombre, fn) {
  try {
    await fn();
    console.log(`  ok    ${nombre}`);
  } catch (e) {
    fallas++;
    console.log(`  FALLA ${nombre}\n        ${e.message}`);
  }
}

function igual(real, esperado, que) {
  if (real !== esperado) throw new Error(`${que}: esperaba ${esperado}, obtuve ${real}`);
}

async function debeFallar(fn, patron) {
  try {
    await fn();
  } catch (e) {
    if (patron.test(e.message)) return;
    throw new Error(`falló por otra razón: ${e.message}`);
  }
  throw new Error("debía fallar y no falló");
}

await db.query(`insert into auth.users (id, email) values ($1, 'otra@empresa.test')`, [OTRO]);

// --- Pruebas ------------------------------------------------------------------
console.log("Seguridad por empresa (RLS)");

await prueba("el usuario demo ve su empresa y sus documentos", () =>
  comoUsuario(DEMO, async () => {
    igual(Number((await uno("select count(*) n from empresas")).n), 1, "empresas");
    igual(Number((await uno("select count(*) n from documentos")).n), 32, "documentos");
  }),
);

await prueba("otro usuario no ve nada de la empresa demo", () =>
  comoUsuario(OTRO, async () => {
    for (const t of ["empresas", "contrapartes", "documentos", "movimientos_bancarios",
      "conciliaciones", "gastos_recurrentes", "cuentas_bancarias", "miembros_empresa",
      "documentos_con_saldo"]) {
      igual(Number((await uno(`select count(*) n from ${t}`)).n), 0, t);
    }
  }),
);

await prueba("otro usuario no puede escribir en la empresa demo", () =>
  comoUsuario(OTRO, () =>
    debeFallar(
      () => db.query(
        `insert into gastos_recurrentes (empresa_id, descripcion, monto) values ($1, 'x', 1000)`,
        [EMPRESA_DEMO],
      ),
      /row-level security/,
    ),
  ),
);

await prueba("crear_empresa deja al usuario como dueño y solo ve la suya", () =>
  comoUsuario(OTRO, async () => {
    await db.query(`select crear_empresa('Comercial El Roble Ltda', '77.200.300-5')`);
    const e = await uno("select nombre, rut from empresas");
    igual(e.rut, "77200300-5", "RUT normalizado");
    igual(Number((await uno("select count(*) n from documentos")).n), 0, "documentos");
  }),
);

await prueba("sin sesión (anon) no se puede leer ninguna tabla", () =>
  comoUsuario(null, () =>
    (async () => {
      for (const t of ["empresas", "documentos", "movimientos_bancarios", "documentos_con_saldo"]) {
        await db.exec("savepoint s");
        await debeFallar(() => db.query(`select * from ${t}`), /permission denied/);
        await db.exec("rollback to savepoint s");
      }
    })(),
  ),
);

console.log("\nReimportar sin duplicar");

await prueba("el mismo documento no entra dos veces", () =>
  comoUsuario(DEMO, async () => {
    const d = await uno("select * from documentos where direccion = 'venta' limit 1");
    const r = await db.query(
      `insert into documentos (empresa_id, direccion, tipo_dte, folio, rut_contraparte, fecha_emision, monto_total)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (empresa_id, direccion, rut_contraparte, tipo_dte, folio) do nothing`,
      [d.empresa_id, d.direccion, d.tipo_dte, d.folio, d.rut_contraparte, d.fecha_emision, d.monto_total],
    );
    igual(r.affectedRows, 0, "filas insertadas");
  }),
);

await prueba("el mismo movimiento de cartola no entra dos veces, pero uno idéntico real sí", () =>
  comoUsuario(DEMO, async () => {
    const m = await uno("select * from movimientos_bancarios where descripcion = 'ARRIENDO BODEGA' limit 1");
    const insertar = (ocurrencia) => db.query(
      `insert into movimientos_bancarios (empresa_id, cuenta_id, fecha, descripcion, monto, huella)
       values ($1, $2, $3, $4, $5, huella_movimiento($2, $3, $5, $4, null, $6))
       on conflict (cuenta_id, huella) do nothing`,
      [m.empresa_id, m.cuenta_id, m.fecha, m.descripcion, m.monto, ocurrencia],
    );
    igual((await insertar(1)).affectedRows, 0, "repetido");
    igual((await insertar(2)).affectedRows, 1, "segunda ocurrencia del día");
  }),
);

await prueba("el mismo archivo no se registra dos veces", () =>
  comoUsuario(DEMO, async () => {
    const sha = "a".repeat(64);
    const q = `insert into importaciones (empresa_id, tipo, nombre_archivo, sha256)
               values ($1, 'cartola', 'cartola.csv', $2) on conflict do nothing`;
    igual((await db.query(q, [EMPRESA_DEMO, sha])).affectedRows, 1, "primera vez");
    igual((await db.query(q, [EMPRESA_DEMO, sha])).affectedRows, 0, "segunda vez");
  }),
);

console.log("\nMontos e integridad");

await prueba("los montos son enteros (bigint)", async () => {
  const { rows } = await db.query(`
    select table_name, column_name, data_type from information_schema.columns
    where table_schema = 'public' and (column_name like 'monto%' or column_name = 'saldo')
      and table_name not like '%con_saldo'`);
  for (const c of rows) igual(c.data_type, "bigint", `${c.table_name}.${c.column_name}`);
});

await prueba("no se aceptan montos negativos en documentos", () =>
  comoUsuario(DEMO, () =>
    debeFallar(
      () => db.query(
        `insert into documentos (empresa_id, direccion, tipo_dte, folio, rut_contraparte, fecha_emision, monto_total)
         values ($1, 'venta', 33, 999999, '11111111-1', current_date, -1)`,
        [EMPRESA_DEMO],
      ),
      /check constraint/,
    ),
  ),
);

await prueba("un documento no puede apuntar a una contraparte de otra empresa", async () => {
  const otra = (await uno(
    `insert into empresas (nombre, rut) values ('Otra SpA', '76300400-7') returning id`,
  )).id;
  const cp = (await uno(`select id from contrapartes where empresa_id = $1 limit 1`, [EMPRESA_DEMO])).id;
  await debeFallar(
    () => db.query(
      `insert into documentos (empresa_id, contraparte_id, direccion, tipo_dte, folio, rut_contraparte, fecha_emision, monto_total)
       values ($1, $2, 'venta', 33, 1, '11111111-1', current_date, 1000)`,
      [otra, cp],
    ),
    /foreign key/,
  );
});

console.log("\nDatos de prueba");

await prueba("las ventas cubren los cuatro tramos de antigüedad", () =>
  comoUsuario(DEMO, async () => {
    const { rows } = await db.query(
      `select distinct tramo from documentos_con_saldo where direccion = 'venta' and saldo > 0`,
    );
    const tramos = rows.map((r) => r.tramo).sort().join(",");
    igual(tramos, "1_30,31_60,al_dia,mas_60", "tramos");
  }),
);

await prueba("hay pagos confirmados, uno sugerido y uno parcial", () =>
  comoUsuario(DEMO, async () => {
    const r = await uno(`select
      count(*) filter (where estado = 'confirmada') confirmadas,
      count(*) filter (where estado = 'sugerida') sugeridas from conciliaciones`);
    if (Number(r.confirmadas) < 5) throw new Error(`pocas confirmadas: ${r.confirmadas}`);
    igual(Number(r.sugeridas), 1, "sugeridas");
    const parcial = await uno(
      `select count(*) n from documentos_con_saldo where pagado > 0 and saldo > 0`,
    );
    igual(Number(parcial.n), 1, "documentos con pago parcial");
  }),
);

await prueba("correr el seed dos veces no duplica ni falla", async () => {
  const antes = Number((await uno("select count(*) n from documentos")).n);
  await db.exec(readFileSync(join(raiz, "supabase/seed.sql"), "utf8"));
  igual(Number((await uno("select count(*) n from documentos")).n), antes, "documentos");
});

console.log("\nImportar cartola y resumen");

const filasEjemplo = [
  { fecha: "2020-11-02", descripcion: "TRANSF DE CLIENTE", nro_documento: "1023", monto: 1428000 },
  { fecha: "2020-11-04", descripcion: "PAGO A PROVEEDOR", nro_documento: "5091", monto: -2380000 },
  { fecha: "2020-11-15", descripcion: "DEPOSITO EN EFECTIVO", nro_documento: null, monto: 350000 },
  { fecha: "2020-11-15", descripcion: "DEPOSITO EN EFECTIVO", nro_documento: null, monto: 350000 },
];
const importar = (empresa, sha, filas) => uno(
  `select importar_cartola($1, 'Banco Ejemplo', '111-222', 'cartola.csv', $2, $3::jsonb) r`,
  [empresa, sha, JSON.stringify(filas)],
).then((x) => x.r);

await prueba("importa la cartola y cuenta dos depósitos idénticos del mismo día", () =>
  comoUsuario(DEMO, async () => {
    const r = await importar(EMPRESA_DEMO, "b".repeat(64), filasEjemplo);
    igual(r.filas_nuevas, 4, "filas nuevas");
    igual(r.archivo_repetido, false, "archivo repetido");
  }),
);

await prueba("el mismo archivo otra vez no agrega nada", () =>
  comoUsuario(DEMO, async () => {
    await importar(EMPRESA_DEMO, "b".repeat(64), filasEjemplo);
    const r = await importar(EMPRESA_DEMO, "b".repeat(64), filasEjemplo);
    igual(r.archivo_repetido, true, "archivo repetido");
    igual(r.filas_nuevas, 0, "filas nuevas");
  }),
);

await prueba("otra cartola que se traslapa solo agrega las líneas nuevas", () =>
  comoUsuario(DEMO, async () => {
    await importar(EMPRESA_DEMO, "b".repeat(64), filasEjemplo);
    const nueva = [...filasEjemplo.slice(2),
      { fecha: "2020-11-20", descripcion: "PAGO F29", nro_documento: null, monto: -912400 }];
    const r = await importar(EMPRESA_DEMO, "c".repeat(64), nueva);
    igual(r.filas_nuevas, 1, "filas nuevas");
  }),
);

await prueba("no se puede importar en una empresa ajena", () =>
  comoUsuario(OTRO, () =>
    debeFallar(() => importar(EMPRESA_DEMO, "d".repeat(64), filasEjemplo), /No tienes acceso/),
  ),
);

await prueba("el resumen suma ingresos, gastos y neto en pesos enteros", () =>
  comoUsuario(DEMO, async () => {
    await importar(EMPRESA_DEMO, "b".repeat(64), filasEjemplo);
    const r = await uno(
      `select * from resumen_movimientos($1, '2020-11-01', '2020-11-30')`, [EMPRESA_DEMO],
    );
    igual(Number(r.ingresos), 2128000, "ingresos");
    igual(Number(r.gastos), 2380000, "gastos");
    igual(Number(r.neto), -252000, "neto");
    igual(Number(r.movimientos), 4, "movimientos");
  }),
);

await prueba("el resumen de otro usuario no ve la empresa demo", () =>
  comoUsuario(OTRO, async () => {
    const r = await uno(`select * from resumen_movimientos($1)`, [EMPRESA_DEMO]);
    igual(Number(r.movimientos), 0, "movimientos");
  }),
);

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
