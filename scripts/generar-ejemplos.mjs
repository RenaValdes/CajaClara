// Genera los archivos de ejemplo (datos INVENTADOS) en public/ejemplos/:
//   rcv-ventas-ejemplo.csv, rcv-compras-ejemplo.csv, cartola-ejemplo.csv y .xlsx
//
// Son coherentes entre sí: la cartola trae los pagos de varias facturas del RCV
// (mismo monto, folio en "Nº Documento"), para que la conciliación tenga qué sugerir.
//
// Uso: npm run ejemplos

import { writeFileSync } from "node:fs";

import writeExcelFile from "write-excel-file/node";

const dir = new URL("../public/ejemplos/", import.meta.url).pathname;

const clientes = [
  ["77.111.222-6", "Minimarket Don Lucho Ltda"],
  ["76.222.333-3", "Almacenes La Esquina SpA"],
  ["78.333.444-5", "Restaurante El Fogón Ltda"],
  ["76.444.555-4", "Botillería San Pedro SpA"],
  ["77.555.666-8", "Supermercados del Valle S.A."],
  ["76.666.777-5", "Casino Industrial Norte Ltda"],
  ["76.200.300-7", "Hotel Cordillera Ltda"],
];
const proveedores = [
  ["79.777.888-5", "Importadora Andes Foods S.A."],
  ["76.888.999-6", "Embotelladora Central SpA"],
  ["77.999.000-1", "Transportes Rápido Sur Ltda"],
  ["76.100.200-7", "Envases y Embalajes Maipo SpA"],
];

const iva = (neto) => Math.floor((neto * 19 + 50) / 100);
const dia = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const ddmmaaaa = (iso) => iso.split("-").reverse().join("/");
const miles = (n) => (n === 0 ? "" : n.toLocaleString("es-CL"));
const sinTildes = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const ULTIMO_DIA = "2026-12-18";

// --- RCV de ventas -----------------------------------------------------------
const ventas = [];
for (let i = 0; i < 14; i++) {
  const [rut, razon] = clientes[i % clientes.length];
  const tipo = i === 9 ? 61 : 33; // una nota de crédito
  const neto = tipo === 61 ? 180000 : (300 + ((i * 457) % 2200)) * 1000;
  ventas.push({ n: i + 1, tipo, rut, razon, folio: 2001 + i, fecha: dia("2026-11-03", i * 3), neto, iva: iva(neto) });
}
writeFileSync(
  `${dir}rcv-ventas-ejemplo.csv`,
  [
    "Nro;Tipo Doc;Tipo Venta;Rut cliente;Razon Social;Folio;Fecha Docto;Fecha Recepcion;Fecha Acuse Recibo;Monto Exento;Monto Neto;Monto IVA;Monto total;IVA Retenido Total",
    ...ventas.map((v) =>
      [v.n, v.tipo, "Del Giro", v.rut, v.razon, v.folio, ddmmaaaa(v.fecha), `${ddmmaaaa(v.fecha)} 10:15:00`, "", 0, v.neto, v.iva, v.neto + v.iva, 0].join(";"),
    ),
    ";39;Resumen boletas;;;;;0;845000;160550;1005550;0",
  ].join("\n") + "\n",
);

// --- RCV de compras ----------------------------------------------------------
const compras = [];
for (let i = 0; i < 8; i++) {
  const [rut, razon] = proveedores[i % proveedores.length];
  const neto = (250 + ((i * 613) % 1500)) * 1000;
  compras.push({ n: i + 1, rut, razon, folio: 8101 + i * 3, fecha: dia("2026-11-05", i * 5), neto, iva: iva(neto) });
}
writeFileSync(
  `${dir}rcv-compras-ejemplo.csv`,
  [
    "Nro;Tipo Doc;Tipo Compra;RUT Proveedor;Razon Social;Folio;Fecha Docto;Fecha Recepcion;Fecha Acuse;Monto Exento;Monto Neto;Monto IVA Recuperable;Monto Iva No Recuperable;Codigo IVA No Rec.;Monto Total",
    ...compras.map((c) =>
      [c.n, 33, "Del Giro", c.rut, c.razon, c.folio, ddmmaaaa(c.fecha), `${ddmmaaaa(c.fecha)} 09:00:00`, "", 0, c.neto, c.iva, 0, "", c.neto + c.iva].join(";"),
    ),
  ].join("\n") + "\n",
);

// --- Cartola -----------------------------------------------------------------
const movs = [];
// Pagos de clientes: 2 de cada 3 facturas, unos 25 días después.
ventas.forEach((v, i) => {
  const fecha = dia(v.fecha, 25);
  if (v.tipo === 33 && i % 3 !== 2 && fecha <= ULTIMO_DIA) {
    movs.push({ fecha, glosa: `TRANSF DE ${sinTildes(v.razon)}`, doc: String(v.folio), monto: v.neto + v.iva });
  }
});
// Pagos a proveedores: la mitad, 20 días después.
compras.forEach((c, i) => {
  const fecha = dia(c.fecha, 20);
  if (i % 2 === 0 && fecha <= ULTIMO_DIA) {
    movs.push({ fecha, glosa: `PAGO A ${sinTildes(c.razon)}`, doc: String(c.folio), monto: -(c.neto + c.iva) });
  }
});
// Gastos fijos y otros.
movs.push(
  { fecha: "2026-11-05", glosa: "ARRIENDO BODEGA", doc: "", monto: -1200000 },
  { fecha: "2026-12-05", glosa: "ARRIENDO BODEGA", doc: "", monto: -1200000 },
  { fecha: "2026-11-10", glosa: "HONORARIOS CONTADOR", doc: "", monto: -250000 },
  { fecha: "2026-12-10", glosa: "HONORARIOS CONTADOR", doc: "", monto: -250000 },
  { fecha: "2026-11-20", glosa: "PAGO F29 TESORERIA", doc: "", monto: -912400 },
  { fecha: "2026-11-28", glosa: "PAGO REMUNERACIONES", doc: "", monto: -4800000 },
  { fecha: "2026-11-08", glosa: "COMISION MANTENCION CUENTA", doc: "", monto: -12500 },
  { fecha: "2026-12-09", glosa: "COMISION MANTENCION CUENTA", doc: "", monto: -12500 },
  // Dos depósitos idénticos el mismo día: los dos son reales y se importan.
  { fecha: "2026-11-15", glosa: "DEPOSITO EN EFECTIVO", doc: "", monto: 350000 },
  { fecha: "2026-11-15", glosa: "DEPOSITO EN EFECTIVO", doc: "", monto: 350000 },
);
movs.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));

let saldo = 12500000;
const filasCartola = [["Fecha", "Descripción", "Nº Documento", "Cargo", "Abono", "Saldo"]];
filasCartola.push(["01/11/2026", "SALDO INICIAL", "", "", "", miles(saldo)]);
for (const m of movs) {
  saldo += m.monto;
  filasCartola.push([ddmmaaaa(m.fecha), m.glosa, m.doc, miles(m.monto < 0 ? -m.monto : 0), miles(m.monto > 0 ? m.monto : 0), miles(saldo)]);
}
writeFileSync(`${dir}cartola-ejemplo.csv`, filasCartola.map((f) => f.join(";")).join("\n") + "\n");

// Mismo contenido en Excel, con fechas y montos como valores reales (no texto)
// y unas filas de título encima, como las que ponen los bancos.
saldo = 12500000;
const excel = [
  [{ value: "Cartola de cuenta corriente (datos de ejemplo)", fontWeight: "bold" }],
  [{ value: "Banco Ejemplo · Cuenta 000-12345-67" }],
  [],
  ["Fecha", "Descripción", "Nº Documento", "Cargo", "Abono", "Saldo"].map((value) => ({ value, fontWeight: "bold" })),
];
for (const m of movs) {
  saldo += m.monto;
  excel.push([
    { type: Date, value: new Date(`${m.fecha}T00:00:00Z`), format: "dd/mm/yyyy" },
    { value: m.glosa },
    { value: m.doc },
    m.monto < 0 ? { type: Number, value: -m.monto, format: "#,##0" } : null,
    m.monto > 0 ? { type: Number, value: m.monto, format: "#,##0" } : null,
    { type: Number, value: saldo, format: "#,##0" },
  ]);
}
await writeExcelFile(excel, { columns: [{ width: 12 }, { width: 42 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }] })
  .toFile(`${dir}cartola-ejemplo.xlsx`);

const ingresos = movs.filter((m) => m.monto > 0).reduce((s, m) => s + m.monto, 0);
const gastos = movs.filter((m) => m.monto < 0).reduce((s, m) => s - m.monto, 0);
console.log(`ventas ${ventas.length}, compras ${compras.length}, movimientos ${movs.length}`);
console.log(`ingresos ${ingresos}, gastos ${gastos}, saldo final ${saldo} (${movs.at(-1).fecha})`);
