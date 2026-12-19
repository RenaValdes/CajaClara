# Centralizador financiero para pymes

@CONTEXTO.md

Plan de negocio completo en `docs/Plan de Arranque - CajaClara.pdf` (leer solo si hace falta).

## Para quién
Pymes chilenas pequeñas y medianas que venden a crédito (primer candidato:
distribuidoras y mayoristas, por validar) y que hoy tienen su info financiera
dispersa en el SII (facturas), la cartola del banco, planillas Excel y la cabeza
del dueño o del contador.

**Promesa:** "Cuánto te deben, cuánto debes y cuánta plata vas a tener en 90 días,
en una sola pantalla."

## Stack
- Supabase (Postgres, auth, storage)
- Vercel (deploy)
- Framework: Next.js (App Router) con TypeScript
- UI: Tailwind y shadcn/ui

## Qué entra en la v1
1. **Importar archivos:** Registro de Compras y Ventas (CSV descargado del SII) y
   cartola del banco (CSV o Excel). Sin APIs todavía.
2. **Quién me debe y a quién debo:** facturas pendientes por antigüedad
   (al día, 1–30, 31–60, más de 60 días). El pago se marca cruzando con la
   cartola, con sugerencia automática y confirmación manual.
3. **Flujo de caja a 90 días:** saldo actual + cobros esperados − pagos a
   proveedores − gastos fijos ingresados a mano (sueldos, arriendo, impuestos).

## Qué NO entra en la v1
- Alertas de cuadre F29 (primera candidata para la v1.1)
- Conexión automática con el SII o el banco (SimpleAPI, Fintoc)
- Recordatorios de cobranza por WhatsApp o correo
- IA para clasificar o redactar
- Contabilidad, emisión de facturas, remuneraciones
- Rentabilidad por producto, inventario, aprobación de pagos
- Pagos o suscripciones dentro de la app, app móvil, roles complejos

## Reglas
- Planificar en Plan Mode antes de cambios grandes.
- Nunca subir claves de Supabase: van en `.env.local`, que está en `.gitignore`.
- La clave `service_role` solo se usa en el servidor, nunca con `NEXT_PUBLIC_`.
- Row Level Security activado en todas las tablas; cada empresa ve solo lo suyo.
- Montos en CLP como enteros; nunca `float`.
- Reimportar un archivo no debe duplicar datos.
- El flujo proyectado es una estimación: mostrar siempre los supuestos.
- No subir datos reales de clientes al repo; probar con datos inventados.

## Datos base (borrador)
empresas · contrapartes (con plazo de pago en días) · documentos · movimientos
bancarios · conciliaciones · gastos recurrentes

## Comandos
- dev: `npm run dev`
- build: `npm run build`
- deploy: `git push` (Vercel despliega solo, una vez conectado el repo)
