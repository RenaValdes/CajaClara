/**
 * Cuadre del F29 contra el Registro de Compras y Ventas (RCV).
 *
 * El dueño (o su contador) ingresa lo que declaró en el F29 de cada mes y aquí
 * se compara, línea por línea, con lo que suma el RCV que ya está cargado en
 * CajaClara. No hay conexión con el SII: los dos lados los entrega la empresa.
 *
 * Códigos del F29 según las instrucciones del SII (formulario vigente 2024):
 *   502 IVA de facturas emitidas        510 IVA de notas de crédito emitidas
 *   538 Total débitos                   520 IVA de facturas recibidas del giro
 *   528 IVA de notas de crédito recibidas
 *   504 Remanente de crédito del mes anterior
 *   537 Total créditos                  89  IVA determinado (a pagar)
 *   77  Remanente para el mes siguiente 563 Ingresos brutos (base del PPM)
 *   142 Ventas exentas o no gravadas
 *
 * Sin dependencias de Next ni de Supabase, para poder probarlo solo. Montos en CLP enteros.
 */

export type DocumentoIva = {
  direccion: "venta" | "compra";
  tipo_dte: number;
  fecha_emision: string; // AAAA-MM-DD
  monto_neto: number;
  monto_exento: number;
  monto_iva: number;
  monto_iva_no_recuperable: number;
};

export type DeclaracionF29 = {
  periodo: string; // AAAA-MM-01
  c502: number;
  c510: number;
  c538: number;
  c520: number;
  c528: number;
  c504: number;
  c537: number;
  c089: number;
  c077: number;
  c563: number | null;
  c142: number | null;
};

/** Los campos del formulario, en el orden en que se piden. */
export const CAMPOS_F29 = [
  { campo: "c502", codigo: "502", nombre: "IVA de facturas emitidas", grupo: "Débitos" },
  { campo: "c510", codigo: "510", nombre: "IVA de notas de crédito emitidas", grupo: "Débitos" },
  { campo: "c538", codigo: "538", nombre: "Total débitos", grupo: "Débitos" },
  { campo: "c520", codigo: "520", nombre: "IVA de facturas recibidas del giro", grupo: "Créditos" },
  { campo: "c528", codigo: "528", nombre: "IVA de notas de crédito recibidas", grupo: "Créditos" },
  { campo: "c504", codigo: "504", nombre: "Remanente del mes anterior", grupo: "Créditos" },
  { campo: "c537", codigo: "537", nombre: "Total créditos", grupo: "Créditos" },
  { campo: "c089", codigo: "89", nombre: "IVA determinado (a pagar)", grupo: "Resultado" },
  { campo: "c077", codigo: "77", nombre: "Remanente para el mes siguiente", grupo: "Resultado" },
  { campo: "c563", codigo: "563", nombre: "Ingresos brutos (base PPM)", grupo: "Informativo", opcional: true },
  { campo: "c142", codigo: "142", nombre: "Ventas exentas o no gravadas", grupo: "Informativo", opcional: true },
] as const satisfies readonly {
  campo: keyof Omit<DeclaracionF29, "periodo">;
  codigo: string;
  nombre: string;
  grupo: string;
  opcional?: boolean;
}[];

// Tipos de documento del SII.
const FACTURAS = new Set([30, 33]); // factura (papel) y factura electrónica afectas
const EXENTAS = new Set([32, 34]); // facturas exentas o no afectas
const NOTAS_CREDITO = new Set([60, 61]);
const NOTAS_DEBITO = new Set([55, 56]);

/** Diferencia aceptada: $1.000 o 0,5% del monto, lo que sea mayor. */
export function tolerancia(monto: number): number {
  return Math.max(1000, Math.round((Math.abs(monto) * 5) / 1000));
}

export const TEXTO_TOLERANCIA = "Se acepta una diferencia de hasta $1.000 o 0,5% del monto (lo que sea mayor).";

/** "2026-11-15" → "2026-11-01" */
export const periodoDe = (fecha: string) => `${fecha.slice(0, 7)}-01`;

/** El F29 de un mes se declara hasta el día 20 del mes siguiente. */
export function plazoDeclaracion(periodo: string): string {
  const [a, m] = periodo.split("-").map(Number);
  const sig = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  return `${sig}-20`;
}

export type ResumenRcv = {
  periodo: string;
  documentos: number;
  ivaFacturasEmitidas: number;
  ivaNcEmitidas: number;
  ivaNdEmitidas: number;
  ivaOtrosEmitidos: number;
  ivaFacturasRecibidas: number; // solo la parte recuperable
  ivaNcRecibidas: number;
  ivaNdRecibidas: number;
  ivaOtrosRecibidos: number;
  ivaNoRecuperable: number;
  debito: number; // facturas + ND + otros − NC
  credito: number; // recuperable: facturas + ND + otros − NC
  ventasNetas: number; // neto + exento, con NC restando
  ventasExentas: number;
};

function resumenVacio(periodo: string): ResumenRcv {
  return {
    periodo,
    documentos: 0,
    ivaFacturasEmitidas: 0,
    ivaNcEmitidas: 0,
    ivaNdEmitidas: 0,
    ivaOtrosEmitidos: 0,
    ivaFacturasRecibidas: 0,
    ivaNcRecibidas: 0,
    ivaNdRecibidas: 0,
    ivaOtrosRecibidos: 0,
    ivaNoRecuperable: 0,
    debito: 0,
    credito: 0,
    ventasNetas: 0,
    ventasExentas: 0,
  };
}

/** Suma el RCV por mes de emisión. */
export function resumirRcv(docs: DocumentoIva[]): Map<string, ResumenRcv> {
  const meses = new Map<string, ResumenRcv>();
  for (const d of docs) {
    const p = periodoDe(d.fecha_emision);
    let r = meses.get(p);
    if (!r) meses.set(p, (r = resumenVacio(p)));
    r.documentos++;
    const nc = NOTAS_CREDITO.has(d.tipo_dte);
    const signo = nc ? -1 : 1;
    if (d.direccion === "venta") {
      if (FACTURAS.has(d.tipo_dte)) r.ivaFacturasEmitidas += d.monto_iva;
      else if (nc) r.ivaNcEmitidas += d.monto_iva;
      else if (NOTAS_DEBITO.has(d.tipo_dte)) r.ivaNdEmitidas += d.monto_iva;
      else r.ivaOtrosEmitidos += d.monto_iva;
      r.debito += signo * d.monto_iva;
      r.ventasNetas += signo * (d.monto_neto + d.monto_exento);
      r.ventasExentas += signo * (EXENTAS.has(d.tipo_dte) ? d.monto_neto + d.monto_exento : d.monto_exento);
    } else {
      const recuperable = d.monto_iva - d.monto_iva_no_recuperable;
      if (FACTURAS.has(d.tipo_dte)) r.ivaFacturasRecibidas += recuperable;
      else if (nc) r.ivaNcRecibidas += recuperable;
      else if (NOTAS_DEBITO.has(d.tipo_dte)) r.ivaNdRecibidas += recuperable;
      else r.ivaOtrosRecibidos += recuperable;
      r.ivaNoRecuperable += signo * d.monto_iva_no_recuperable;
      r.credito += signo * recuperable;
    }
  }
  return meses;
}

export type EstadoLinea = "cuadra" | "no_cuadra" | "info" | "sin_dato";

export type LineaCuadre = {
  clave: string;
  codigo: string; // código del F29 o "—"
  nombre: string;
  comoSeCalcula: string;
  declarado: number | null;
  calculado: number | null;
  diferencia: number | null; // declarado − calculado
  estado: EstadoLinea;
  causas: string[];
};

export type EstadoMes = "cuadra" | "no_cuadra" | "sin_f29" | "por_declarar" | "sin_rcv";

export type CuadreMes = {
  periodo: string;
  estado: EstadoMes;
  declaracion: DeclaracionF29 | null;
  rcv: ResumenRcv | null;
  lineas: LineaCuadre[];
  /** Líneas que no cuadran (las informativas no cuentan). */
  descuadres: number;
  /** Diferencia del IVA a pagar: declarado − calculado con el RCV. */
  diferenciaIva: number | null;
};

const MAS_DECLARADO =
  "El F29 declara más de lo que suma el RCV cargado: puede faltar subir documentos de este mes a CajaClara.";
const MENOS_DECLARADO =
  "El RCV suma más de lo declarado: puede haber documentos sin declarar, o que se declararon en otro mes.";

const CAUSAS: Record<string, string[]> = {
  "502": [
    "Facturas emitidas con fecha de un mes y declaradas en otro.",
    "Facturas exentas o de exportación mezcladas con las afectas.",
    "Un error de digitación en el formulario.",
  ],
  "510": [
    "Notas de crédito que corrigen facturas de otro mes.",
    "Notas de crédito emitidas fuera de plazo o no registradas en el RCV.",
  ],
  "538": [
    "Notas de débito, liquidaciones-factura u otros débitos que no están en las líneas de facturas.",
    "Ventas con boleta: van en el F29 pero no en el detalle del RCV.",
  ],
  "520": [
    "Compras recibidas en un mes y registradas en otro: el SII permite registrarlas después.",
    "Facturas de activo fijo, que se declaran en el código 525 y no en el 520.",
    "Facturas con IVA no recuperable o de uso común, que no dan crédito completo.",
    "Facturas reclamadas o pendientes de aceptar en el RCV.",
  ],
  "528": ["Notas de crédito de proveedores que llegaron en otro mes."],
  "537": [
    "Créditos que no vienen en facturas del RCV: importaciones, activo fijo, impuesto específico al combustible.",
    "Un remanente del mes anterior (código 504) mal arrastrado.",
  ],
  iva: [
    "Es el resultado de los débitos menos los créditos: revisa primero esas líneas.",
    "Ajustes del formulario como IVA postergado, retenciones o reintegros.",
  ],
  aritmetica: [
    "Total débitos menos total créditos no da el IVA determinado ni el remanente declarados.",
    "Revisa si algún código se digitó mal al ingresar el F29.",
  ],
  remanente: [
    "El remanente usado (504) no es el que quedó en el F29 del mes anterior (77).",
    "Puede haber una rectificatoria del mes anterior que no está ingresada aquí.",
  ],
};

function comparar(
  clave: string,
  codigo: string,
  nombre: string,
  comoSeCalcula: string,
  declarado: number | null,
  calculado: number | null,
  opciones: { informativa?: boolean; direccional?: boolean } = {},
): LineaCuadre {
  if (declarado === null || calculado === null) {
    return { clave, codigo, nombre, comoSeCalcula, declarado, calculado, diferencia: null, estado: "sin_dato", causas: [] };
  }
  const diferencia = declarado - calculado;
  const base = Math.max(Math.abs(declarado), Math.abs(calculado));
  const fuera = Math.abs(diferencia) > tolerancia(base);
  const estado: EstadoLinea = opciones.informativa ? "info" : fuera ? "no_cuadra" : "cuadra";
  const causas = fuera
    ? [
        ...(opciones.direccional === false ? [] : [diferencia > 0 ? MAS_DECLARADO : MENOS_DECLARADO]),
        ...(CAUSAS[clave] ?? []),
      ]
    : [];
  return { clave, codigo, nombre, comoSeCalcula, declarado, calculado, diferencia, estado, causas };
}

/**
 * Compara un mes. `anterior` es el F29 del mes previo, si está ingresado,
 * para revisar que el remanente se haya arrastrado bien.
 */
export function cuadrarMes(
  periodo: string,
  f: DeclaracionF29 | null,
  rcv: ResumenRcv | null,
  anterior: DeclaracionF29 | null = null,
  hoy?: string,
): CuadreMes {
  const r = rcv ?? resumenVacio(periodo);
  const tieneRcv = !!rcv && rcv.documentos > 0;
  const d = <K extends keyof DeclaracionF29>(k: K) => (f ? f[k] : null);
  const ivaDeclarado = f ? f.c089 - f.c077 : null;
  const creditoMasRemanente = f ? r.credito + f.c504 : r.credito;

  const lineas: LineaCuadre[] = [
    comparar("502", "502", "IVA de facturas emitidas", "IVA de las facturas de venta del RCV", d("c502"), r.ivaFacturasEmitidas),
    comparar("510", "510", "IVA de notas de crédito emitidas", "IVA de las notas de crédito de venta", d("c510"), r.ivaNcEmitidas),
    comparar(
      "538",
      "538",
      "Total débitos",
      "Facturas + notas de débito + otros documentos de venta − notas de crédito",
      d("c538"),
      r.debito,
    ),
    comparar(
      "520",
      "520",
      "IVA de facturas recibidas",
      "IVA recuperable de las facturas de compra (sin el IVA no recuperable)",
      d("c520"),
      r.ivaFacturasRecibidas,
    ),
    comparar("528", "528", "IVA de notas de crédito recibidas", "IVA de las notas de crédito de compra", d("c528"), r.ivaNcRecibidas),
    comparar(
      "537",
      "537",
      "Total créditos",
      "Crédito del RCV + remanente del mes anterior (504)",
      d("c537"),
      creditoMasRemanente,
    ),
    comparar(
      "iva",
      "89 − 77",
      "IVA a pagar (o remanente si es negativo)",
      "Débito del RCV − crédito del RCV − remanente anterior",
      ivaDeclarado,
      r.debito - creditoMasRemanente,
    ),
  ];

  if (f) {
    lineas.push(
      comparar(
        "aritmetica",
        "538 − 537",
        "Cuentas del propio formulario",
        "Total débitos − total créditos, comparado con 89 − 77",
        f.c089 - f.c077,
        f.c538 - f.c537,
        { direccional: false },
      ),
    );
    if (anterior) {
      lineas.push(
        comparar(
          "remanente",
          "504",
          "Remanente arrastrado",
          "Código 77 del F29 del mes anterior",
          f.c504,
          anterior.c077,
          { direccional: false },
        ),
      );
    }
  }

  lineas.push(
    comparar(
      "563",
      "563",
      "Ingresos brutos",
      "Neto + exento de las ventas del RCV − notas de crédito (sin boletas)",
      d("c563"),
      r.ventasNetas,
      { informativa: true },
    ),
    comparar("142", "142", "Ventas exentas", "Monto exento de las ventas del RCV", d("c142"), r.ventasExentas, {
      informativa: true,
    }),
  );

  const descuadres = lineas.filter((l) => l.estado === "no_cuadra").length;
  let estado: EstadoMes;
  if (!f) estado = hoy && hoy <= plazoDeclaracion(periodo) ? "por_declarar" : "sin_f29";
  else if (!tieneRcv) estado = "sin_rcv";
  else estado = descuadres > 0 ? "no_cuadra" : "cuadra";

  const lineaIva = lineas.find((l) => l.clave === "iva")!;
  return {
    periodo,
    estado,
    declaracion: f,
    rcv: tieneRcv ? r : null,
    lineas,
    descuadres: f && tieneRcv ? descuadres : 0,
    diferenciaIva: f && tieneRcv ? lineaIva.diferencia : null,
  };
}

const mesAnterior = (periodo: string) => {
  const [a, m] = periodo.split("-").map(Number);
  return m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, "0")}-01`;
};

/** Todos los meses con RCV o con F29, del más reciente al más antiguo. */
export function cuadrarPeriodos(docs: DocumentoIva[], declaraciones: DeclaracionF29[], hoy: string): CuadreMes[] {
  const rcv = resumirRcv(docs);
  const f29 = new Map(declaraciones.map((x) => [x.periodo, x]));
  const periodos = [...new Set([...rcv.keys(), ...f29.keys()])]
    // Documentos con fecha futura no tienen F29 todavía.
    .filter((p) => p <= periodoDe(hoy))
    .sort()
    .reverse();
  return periodos.map((p) =>
    cuadrarMes(p, f29.get(p) ?? null, rcv.get(p) ?? null, f29.get(mesAnterior(p)) ?? null, hoy),
  );
}

const nombreMes = new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" });
/** "2026-11-01" → "noviembre de 2026" */
export const nombrePeriodo = (periodo: string) => nombreMes.format(new Date(`${periodo}T00:00:00Z`));

/** "2026-11" o "2026-11-01" → "2026-11-01"; null si no es un mes válido. */
export function leerPeriodo(texto: string): string | null {
  const m = /^(\d{4})-(\d{2})(?:-01)?$/.exec(texto.trim());
  if (!m) return null;
  const mes = Number(m[2]);
  if (mes < 1 || mes > 12 || Number(m[1]) < 2000) return null;
  return `${m[1]}-${m[2]}-01`;
}

export type AlertaF29 =
  | { tipo: "no_cuadra"; meses: CuadreMes[]; peor: CuadreMes }
  | { tipo: "falta"; mes: CuadreMes };

/**
 * La alerta que va en Inicio y Gestión: meses del último año que no cuadran
 * o, si todos cuadran, el F29 cuyo plazo venció hace poco y no está ingresado.
 * Los meses antiguos sin F29 no alertan aquí (se ven en Cuadre F29).
 */
export function alertaF29(meses: CuadreMes[], hoy: string): AlertaF29 | null {
  const haceUnAno = `${Number(hoy.slice(0, 4)) - 1}${hoy.slice(4, 7)}-01`;
  const noCuadran = meses.filter((m) => m.estado === "no_cuadra" && m.periodo >= haceUnAno);
  if (noCuadran.length > 0) {
    const peor = noCuadran.reduce((a, b) => (Math.abs(b.diferenciaIva ?? 0) > Math.abs(a.diferenciaIva ?? 0) ? b : a));
    return { tipo: "no_cuadra", meses: noCuadran, peor };
  }
  const reciente = meses.find((m) => m.estado === "sin_f29" && plazoDeclaracion(m.periodo) >= restarUnMes(hoy));
  return reciente ? { tipo: "falta", mes: reciente } : null;
}

function restarUnMes(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  return m === 1 ? `${a - 1}-12-${String(d).padStart(2, "0")}` : `${a}-${String(m - 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
