# CajaClara

Centralizador financiero para pymes chilenas: cuánto te deben, cuánto debes y
cuánta plata vas a tener en 90 días, en una sola pantalla.

> **Estado: versión 1.** Login, base de datos con seguridad por empresa, y las tres
> piezas de la v1: importar archivos (RCV del SII y cartola en CSV o Excel), quién te
> debe y a quién debes por antigüedad con conciliación contra la cartola, y flujo de
> caja a 90 días con sus supuestos a la vista. Las reglas del proyecto están en
> [CLAUDE.md](CLAUDE.md) y el contexto en [CONTEXTO.md](CONTEXTO.md).

## Qué hay en la app

| Pantalla | Qué muestra |
| --- | --- |
| **Inicio** | Te deben, debes, saldo en banco hoy y caja en 90 días; alertas (descalce, pagos por confirmar, falta saldo), gráfico del flujo y antigüedad. |
| **Gestión** | Indicadores con variación vs los 30 días anteriores: días promedio de cobro (DSO), % de cartera vencida, liquidez inmediata, cobros y pagos del período y caja a 90 días (base y pesimista). Antigüedad en barra apilada y tablas comparativas. |
| **Por cobrar** | Facturas de venta pendientes por tramo (al día, 1–30, 31–60, más de 60), resumen por cliente y plazo de pago editable. |
| **Por pagar** | Lo mismo para facturas de compra y proveedores. |
| **Conciliación** | "Buscar pagos" cruza la cartola con las facturas (monto exacto, folio, RUT, nombre y fecha) y propone pares; tú confirmas o rechazas. También se puede conciliar a mano y deshacer. |
| **Flujo 90 días** | Saldo semana a semana (13 semanas): saldo de hoy + cobros esperados − pagos a proveedores − gastos fijos. Muestra siempre los supuestos. Aquí se ingresa el saldo del banco si la cartola no lo trae. |
| **Gastos fijos** | Sueldos, arriendo, impuestos y otros, con frecuencia (mensual, quincenal, semanal, anual o única). |
| **Cuadre F29** | Mes a mes, compara el F29 declarado (ingresado a mano) con el RCV cargado: débitos (502, 510, 538), créditos (520, 528, 537), IVA a pagar (89 − 77), las cuentas del propio formulario y el remanente arrastrado (504 vs 77 del mes anterior). Semáforo por mes, detalle por línea y causas típicas de cada diferencia. Tolerancia: $1.000 o 0,5%. Se ingresa a mano o con una plantilla CSV propia (`public/ejemplos/f29-plantilla.csv`). Alerta en Inicio y Gestión si un mes no cuadra o falta el F29 recién vencido. No se conecta al SII. |
| **Importar** | Cartola (CSV o .xlsx) y Registro de Compras y Ventas del SII (CSV), con archivos de ejemplo e historial. |

## Diseño

- **Paleta:** azul marino (`#163d6b`, barra lateral `#0f2740`) con acento verde azulado (`#2dd4bf`). Todos los colores
  son variables en [`src/app/globals.css`](src/app/globals.css): para cambiar la identidad basta con editar ese archivo.
- **Tipografía:** Inter, con cifras de ancho fijo en tablas y ejes para que los montos se alineen.
- **Gráficos:** paleta validada para daltonismo (saldo azul, cobros verde azulado, salidas naranjo), con tooltip al
  pasar el cursor o con las flechas del teclado. Los montos exactos están también en la tabla de Flujo 90 días.
- **Modo oscuro:** opcional, con el botón de la barra lateral; se recuerda en el navegador. Por defecto, modo claro.

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind 4 · shadcn/ui · Supabase (Postgres + Auth) · Vercel

## Ponerlo a andar (Supabase en la nube, sin Docker)

Este es el camino recomendado para partir. La base de datos y el login viven en
Supabase (gratis para pruebas) y la app corre en tu computador.

**Necesitas:** [Node.js](https://nodejs.org) 20 o más, una cuenta en
[supabase.com](https://supabase.com) y este repo clonado en tu computador
(`git clone https://github.com/RenaValdes/CajaClara.git`).
Todos los comandos se corren en una terminal, dentro de la carpeta del repo.

### 1. Crear el proyecto en Supabase

1. Entra a [supabase.com/dashboard](https://supabase.com/dashboard) y presiona **New project**.
2. Ponle un nombre (por ejemplo `cajaclara-pruebas`), elige la región
   **South America (São Paulo)** y escribe una **contraseña de base de datos**.
   Guárdala: la vas a necesitar en el paso 3.
3. Espera uno o dos minutos a que el proyecto termine de crearse.

### 2. Copiar la URL y la clave pública

1. En tu proyecto, presiona el botón **Connect** (arriba) o ve a
   **Project Settings → API Keys**.
2. Copia dos valores:
   - **Project URL**: parece `https://abcdefghijkl.supabase.co`. Las letras entre
     `https://` y `.supabase.co` son tu **Project ref**, que usarás en el paso 3.
   - **Publishable key**: empieza con `sb_publishable_`. Si solo ves la clave
     **anon** (pestaña *Legacy API keys*), también sirve.

> Nunca copies la **secret key** ni la **service_role** en la app. La app no las usa.

### 3. Subir el esquema de la base de datos

```bash
npm install                                    # instala las dependencias (una vez)
npx supabase login                             # abre el navegador para autorizar
npx supabase link --project-ref TU_PROJECT_REF # te pide la contraseña del paso 1
npx supabase db push                           # crea las tablas y la seguridad
```

`db push` muestra la migración que va a aplicar y pide confirmar: responde `Y`.
Cuando termine, en **Table Editor** deberías ver las tablas `empresas`,
`documentos`, `movimientos_bancarios`, etc., cada una con el candado de RLS activo.

### 4. Configurar las variables de la app

```bash
cp .env.example .env.local
```

Abre `.env.local` y pega los valores del paso 2:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://TU_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

`.env.local` no se sube a GitHub (está en `.gitignore`).

### 5. Crear el usuario demo

1. En Supabase, ve a **Authentication → Users** y presiona **Add user → Create new user**.
2. Correo `demo@cajaclara.test`, contraseña `demo1234`.
3. Deja marcada la opción **Auto Confirm User**, para no tener que confirmar el correo.

### 6. Cargar los datos de prueba

1. En Supabase, ve a **SQL Editor** y abre una consulta nueva.
2. Copia **todo** el contenido de [`supabase/seed.sql`](supabase/seed.sql), pégalo y presiona **Run**.
3. Debería decir *Success*. Crea la empresa ficticia "Distribuidora Los Aromos SpA"
   con clientes, proveedores, facturas, una cartola y gastos fijos, todos inventados,
   y deja al usuario demo como dueño.

Si lo corres de nuevo no duplica nada. Si te saltaste el paso 5, el seed crea el
usuario demo por ti. Si ya lo habías cargado antes del cuadre F29, córrelo otra vez:
agrega dos F29 de ejemplo (el antepasado cuadra; el del mes pasado no, por $50.000).

### 7. Correr la app

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000), presiona **Entrar** y usa
`demo@cajaclara.test` / `demo1234`. Deberías ver "Distribuidora Los Aromos SpA" en
*Tus empresas*.

**Para crear cuentas nuevas desde la app:** Supabase manda un correo de confirmación.
En **Authentication → URL Configuration**, pon `http://localhost:3000` como
*Site URL* y agrega `http://localhost:3000/auth/confirm` en *Redirect URLs*.

### 8. Probar la demo completa

1. Entra a la empresa y ve a **Importar**.
2. Sube el RCV de ventas y el de compras de ejemplo
   ([`rcv-ventas-ejemplo.csv`](public/ejemplos/rcv-ventas-ejemplo.csv),
   [`rcv-compras-ejemplo.csv`](public/ejemplos/rcv-compras-ejemplo.csv)).
3. Sube la cartola de ejemplo ([CSV](public/ejemplos/cartola-ejemplo.csv) o
   [Excel](public/ejemplos/cartola-ejemplo.xlsx)). Su columna *Saldo* fija el saldo
   de la cuenta.
4. Ve a **Conciliación** y presiona **Buscar pagos**: aparecen los pagos que calzan
   con facturas. Confírmalos y mira cómo bajan *Por cobrar* y *Por pagar*.
5. Revisa **Flujo 90 días** e **Inicio**.

Todos los ejemplos son inventados (se regeneran con `npm run ejemplos`) y también se
descargan desde la pantalla Importar. Subir el mismo archivo dos veces, o archivos que
se traslapan, no duplica nada.

**Formatos que acepta:** el RCV es el CSV que descarga el SII (separado por `;`,
detecta solo si es de ventas o de compras). La cartola necesita columnas de fecha,
descripción y monto (o cargo y abono); el saldo y el Nº de documento son opcionales
pero ayudan.

### Cuando llegue un cambio a la base de datos

Si un cambio trae un archivo nuevo en `supabase/migrations/`, aplícalo a tu proyecto
de Supabase con `npx supabase db push` (igual que en el paso 3). Si no lo haces, la
app desplegada falla en las pantallas que usan esa parte de la base.

### Si algo falla

| Lo que ves | Qué revisar |
| --- | --- |
| "Faltan NEXT_PUBLIC_SUPABASE_URL…" | Que exista `.env.local` con los dos valores. Reinicia `npm run dev` después de editarlo. |
| "Correo o contraseña incorrectos" | Que el usuario del paso 5 exista y esté confirmado. |
| Entras pero no ves empresas | Que el seed del paso 6 haya corrido sin errores. |
| Al importar dice "No pudimos guardar la cartola" | Que hayas corrido `npx supabase db push` después del último cambio a la base. |
| `db push` pide la contraseña y falla | Es la contraseña de base de datos del paso 1. Se puede cambiar en **Project Settings → Database**. |

## Alternativa: Supabase local con Docker

Si tienes [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado,
puedes correr todo en tu computador sin cuenta en Supabase:

```bash
npm install
npx supabase start          # levanta Postgres + Auth; aplica migraciones y seed solos
cp .env.example .env.local  # pega la URL y la "Publishable key" que muestra `npx supabase status`
npm run dev
```

El usuario demo y los datos ya quedan cargados. Para borrar todo y volver a
empezar: `npx supabase db reset`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | App en modo desarrollo |
| `npm run build` | Compila para producción |
| `npm run lint` | Revisa el código con ESLint |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm test` | Prueba los lectores de RCV y cartola, el flujo y la conciliación |
| `npm run ejemplos` | Regenera los archivos de ejemplo de `public/ejemplos/` |
| `npm run db:probar` | Prueba migraciones, seed y seguridad en un Postgres en memoria (sin Docker) |

## Estructura

```
src/
  proxy.ts               refresca la sesión y protege las rutas privadas
  app/login/             entrar y crear cuenta (correo + contraseña)
  app/auth/confirm/      enlace del correo de confirmación
  app/(app)/inicio/      tus empresas
  app/(app)/empresas/[id]/  inicio, cobrar, pagar, conciliacion, flujo, gastos, importar
  acciones/              server actions (importar, conciliar, gastos, saldos, plazos)
  components/            navegación, gráfico del flujo, tablas por antigüedad, shadcn/ui
  lib/importar/          lectores de RCV y cartola (CSV y Excel)
  lib/flujo.ts           proyección a 90 días y sus supuestos
  lib/conciliacion.ts    sugerencias de pago (movimiento ↔ factura)
  lib/datos.ts           consultas a Supabase usadas por las pantallas
  lib/supabase/          clientes de Supabase (navegador, servidor, proxy)
  lib/dinero.ts          formatear pesos chilenos
public/ejemplos/         RCV y cartolas de ejemplo (datos inventados)
supabase/
  migrations/            esquema SQL versionado
  seed.sql               datos inventados (solo local)
  config.jsonc           configuración de Supabase local
scripts/probar-db.mjs    prueba de la base sin Docker
```

## Base de datos

| Tabla | Para qué |
| --- | --- |
| `empresas` | Cada pyme cliente |
| `miembros_empresa` | Qué usuario ve qué empresa (base de la seguridad) |
| `contrapartes` | Clientes y proveedores, con plazo de pago en días |
| `documentos` | Facturas y notas del RCV, de venta (me deben) o compra (debo) |
| `cuentas_bancarias` | Cuentas del banco |
| `movimientos_bancarios` | Líneas de la cartola (+ entra plata, − sale) |
| `conciliaciones` | Qué movimiento paga qué documento (sugerida o confirmada) |
| `gastos_recurrentes` | Sueldos, arriendo, impuestos, ingresados a mano |
| `importaciones` | Registro de cada archivo subido |

Reglas que cumple la base:

- **Montos en CLP como enteros** (`bigint`), nunca decimales.
- **Row Level Security en todas las tablas:** cada usuario ve solo las empresas de
  las que es miembro. Sin sesión no se lee nada.
- **Reimportar no duplica:** documentos únicos por empresa + venta/compra + RUT +
  tipo DTE + folio; movimientos únicos por cuenta + huella
  (`huella_movimiento()`); archivos únicos por hash.
- **Vencimiento:** si el documento no lo trae, es emisión + plazo de la contraparte.
  La vista `documentos_con_saldo` calcula saldo pendiente y tramo de antigüedad.
- **Saldo de la cuenta:** se guarda el último saldo conocido con su fecha (de la
  columna Saldo de la cartola o ingresado a mano); la vista `saldos_cuentas` le suma
  los movimientos posteriores.

Para cambiar el esquema, crea una migración nueva (`npx supabase migration new nombre`);
no edites una que ya se aplicó en producción.

## Subirlo a internet (cuando corresponda)

1. **Supabase:** usa un proyecto distinto al de pruebas, y aplica el esquema con
   `npx supabase link` y `npx supabase db push` como en el paso 3. **No** cargues el
   seed ni crees el usuario demo ahí.
2. En Supabase → Authentication → URL Configuration, pon tu dominio de Vercel como
   *Site URL* y agrega `https://TU-DOMINIO/auth/confirm` a las *Redirect URLs*.
3. **Vercel:** importa este repo y agrega las variables de `.env.example` con los
   valores del proyecto de Supabase (botón **Connect**).

Nunca subas `.env.local` ni la clave secreta de Supabase al repo.
