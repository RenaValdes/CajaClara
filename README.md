# CajaClara

Centralizador financiero para pymes chilenas: cuánto te deben, cuánto debes y
cuánta plata vas a tener en 90 días, en una sola pantalla.

> **Estado: versión 0 (base técnica).** Hay login, base de datos y seguridad por
> empresa. Todavía no hay importadores ni pantallas de negocio. Las reglas del
> proyecto están en [CLAUDE.md](CLAUDE.md) y el contexto en [CONTEXTO.md](CONTEXTO.md).

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind 4 · shadcn/ui · Supabase (Postgres + Auth) · Vercel

## Levantarlo en tu computador

Necesitas Node.js 20 o más y Docker Desktop (para el Supabase local).

```bash
npm install
npx supabase start          # levanta Postgres + Auth locales; aplica migraciones y seed
cp .env.example .env.local  # y pega la URL y la "Publishable key" que muestra `npx supabase status`
npm run dev                 # http://localhost:3000
```

Entra con el usuario de prueba **demo@cajaclara.test / demo1234**. Ves la empresa
ficticia "Distribuidora Los Aromos SpA" con sus datos inventados.

Para borrar la base local y volver a cargar migraciones y seed: `npx supabase db reset`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | App en modo desarrollo |
| `npm run build` | Compila para producción |
| `npm run lint` | Revisa el código con ESLint |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm run db:probar` | Prueba migraciones, seed y seguridad en un Postgres en memoria (sin Docker) |

## Estructura

```
src/
  proxy.ts               refresca la sesión y protege las rutas privadas
  app/login/             entrar y crear cuenta (correo + contraseña)
  app/auth/confirm/      enlace del correo de confirmación
  app/(app)/inicio/      zona privada (v0: tus empresas)
  lib/supabase/          clientes de Supabase (navegador, servidor, proxy)
  lib/dinero.ts          formatear pesos chilenos
  components/ui/         componentes shadcn/ui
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

Para cambiar el esquema, crea una migración nueva (`npx supabase migration new nombre`);
no edites una que ya se aplicó en producción.

## Subirlo a internet (cuando corresponda)

1. **Supabase:** crea un proyecto en [supabase.com](https://supabase.com), y desde tu
   computador corre `npx supabase link` y luego `npx supabase db push` (sube las
   migraciones; el seed **no** se sube).
2. En Supabase → Authentication → URL Configuration, pon tu dominio de Vercel como
   *Site URL* y agrega `https://TU-DOMINIO/auth/confirm` a las *Redirect URLs*.
3. **Vercel:** importa este repo y agrega las variables de `.env.example` con los
   valores del proyecto de Supabase (Project Settings → API).

Nunca subas `.env.local` ni la clave secreta de Supabase al repo.
