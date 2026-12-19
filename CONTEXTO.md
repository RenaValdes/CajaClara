# Contexto del proyecto — léelo antes de ayudar

> Resumen autosuficiente a 2026-12-19. El detalle está en el vault "Segundo
> Cerebro" (repo privado `RenaValdes/segundo-cerebro`). Responde en español.

## Qué es
Inteligencia financiera de gestión para PYMEs chilenas: con las facturas
electrónicas (DTE del SII) y los movimientos del banco, decirle al dueño cuánta
caja tendrá en 90 días, quién le debe y está atrasado, y avisar si el F29 no
cuadra con sus facturas. **No** es software contable ni de cumplimiento.

## Fundador
Ingeniero Civil Industrial e Informático. Etapa: **solo la idea**, sin
entrevistas ni clientes.

## Decisiones vigentes
- **Modelo (2026-12-18): servicio primero.** Diagnóstico pagado → implementación →
  mensualidad. El SaaS queda como evolución posible. Marca sugerida: CajaClara.
- **Cliente:** PYME pequeña/mediana. Rubro candidato: distribuidoras y mayoristas
  que venden a crédito (**por validar** con contactos reales).
- **Canal:** directo y boca a boca. No reclutar contadores por ahora.
- **SII:** vía proveedor-API (SimpleAPI, LibreDTE u OpenFactura), no integración
  directa *(propuesta)*.
- **Datos:** PostgreSQL y dinero en decimales exactos *(aceptada)*.
- **Backend:** sin definir (en pausa).

## Precios (hipótesis, sin contrastar entre sí)
- Plan de servicio: diagnóstico USD 250–450; tablero USD 600–1.200 de setup más
  USD 120–250/mes; alertas F29 USD 80–150/mes.
- Investigación previa: CLP 70–120k/mes es realista si se compara con lo que se
  paga al contador, no con el software. No hay disposición a pagar validada.

## Competencia y hueco
Nubox y Defontana (contabilidad/ERP), Chipax (caja y banco; la proyección está
en su plan más alto), Xepelin (gestión gratuita que alimenta su factoring).
Hueco: interpretar, anticipar y alertar de forma neutral, en lenguaje de dueño.

## Banco
El Sistema de Finanzas Abiertas se habría postergado a julio 2027 (dato de prensa,
confirmar en CMF). Plan: cartolas → agregador (Fintoc o Floid) → SFA, con la
ingesta desacoplada del proveedor.

## Siguiente paso
Validar antes de construir: 10–15 entrevistas (método The Mom Test). Buscar 2–3 clientes dispuestos a pagar. Entregar el primer
diagnóstico **a mano**; después construir una sola función: proyección de caja
más alerta de descalce.

## Riesgos
- Mayor riesgo: demanda, no técnica.
- Acceso al SII y al banco exige autorización escrita, solo lectura y separación
  de datos por cliente (Ley de protección de datos).
- El flujo proyectado es una estimación: mostrar supuestos y escenarios.
- El plan de servicio y los precios fueron generados por IA o investigados por
  web: tratarlos como hipótesis.
