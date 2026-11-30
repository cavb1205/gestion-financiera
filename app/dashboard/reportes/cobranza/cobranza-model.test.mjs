import test from "node:test";
import assert from "node:assert/strict";
import {
  crearCsvCobranza, diasEntre, filtrarCreditos, leerRespuestaCobranza, nivelCumplimiento, validarPeriodo,
} from "./cobranza-model.mjs";

const vencidos = { programados: 4, con_pago: 1, sin_pago: 1, no_visitados: 2, cobrado: "50000.00" };
const dia = (fecha, extra = {}) => ({
  fecha, en_curso: false, sin_cobro: false, esperado: "1200.00", cobrado_de_cuotas: "900.00", pendiente: "300.00",
  recaudo: "1050.00", programados: 20, con_pago: 14, adelantados: 1, sin_pago: 2, no_visitados: 3,
  cumplimiento_pct: 75.0, vencidos, ...extra,
});
const respuesta = (extra = {}) => ({
  version: 2,
  contexto: { tiendaId: 4, inicio: "2026-11-29", fin: "2026-11-30", hoy: "2026-11-30", zonaHoraria: "America/Bogota", diaSinCobro: 6 },
  dias: [dia("2026-11-30", { en_curso: true }),
    dia("2026-11-29", { sin_cobro: true, esperado: "0.00", cobrado_de_cuotas: "0.00", pendiente: "0.00", programados: 0, cumplimiento_pct: null, recaudo: "60.00" })],
  totales: { ...dia("total"), esperado: "2400.00" },
  ...extra,
});

test("valida el período: orden, futuro y máximo 31 días", () => {
  assert.equal(validarPeriodo("2026-11-01", "2026-11-30", "2026-11-30"), null);
  assert.match(validarPeriodo("2026-11-05", "2026-11-01", "2026-11-30"), /posterior a Hasta/);
  assert.match(validarPeriodo("2026-11-01", "2026-12-01", "2026-11-30"), /posterior a hoy/);
  assert.match(validarPeriodo("2026-10-01", "2026-11-01", "2026-11-30"), /31 días/);
  assert.equal(diasEntre("2026-10-31", "2026-11-30"), 31);
  assert.match(validarPeriodo("", "2026-11-01", "2026-11-30"), /dos fechas/);
});

test("lee días, domingo sin cobro, adelantos y vencidos", () => {
  const r = leerRespuestaCobranza(respuesta(), "2026-11-29", "2026-11-30", 4);
  const domingo = r.dias.find((d) => d.fecha === "2026-11-29");
  assert.equal(domingo.sinCobro, true);
  assert.equal(domingo.cumplimientoPct, null);
  assert.equal(domingo.recaudo, 60);
  assert.equal(r.totales.esperado, 2400);
  assert.equal(r.totales.adelantados, 1);
  assert.deepEqual(r.totales.vencidos, { cobrado: 50000, programados: 4, con_pago: 1, sin_pago: 1, no_visitados: 2 });
  assert.equal(r.creditos, null);
});

test("rechaza respuestas de otra ruta, otro período o la versión anterior", () => {
  assert.throws(() => leerRespuestaCobranza(respuesta(), "2026-11-29", "2026-11-30", 5), /incompleta/);
  assert.throws(() => leerRespuestaCobranza(respuesta(), "2026-11-29", "2026-11-28", 4), /incompleta/);
  assert.throws(() => leerRespuestaCobranza({ ...respuesta(), version: 1 }, "2026-11-29", "2026-11-30", 4), /incompleta/);
});

test("clientes del día: al día primero por estado, vencidos al final; filtros", () => {
  const creditos = [
    { venta_id: 1, cliente: "Pagó", cuota: "60", abonado: "60", pendiente: "0", estado: "con_abono" },
    { venta_id: 2, cliente: "Falla", cuota: "60", abonado: "0", pendiente: "60", estado: "sin_abono" },
    { venta_id: 3, cliente: "Adelanto", cuota: "60", abonado: "0", pendiente: "0", estado: "adelantado" },
    { venta_id: 4, cliente: "Grande", cuota: "90", abonado: "0", pendiente: "90", estado: "sin_registro" },
    { venta_id: 5, cliente: "Vencido", cuota: "90", abonado: "0", pendiente: "90", estado: "sin_registro", vencido: true },
  ];
  const r = leerRespuestaCobranza(respuesta({ creditos }), "2026-11-29", "2026-11-30", 4);
  assert.deepEqual(r.creditos.map((c) => c.ventaId), [4, 2, 3, 1, 5]);
  assert.deepEqual(filtrarCreditos(r.creditos, "pendientes").map((c) => c.ventaId), [4, 2]);
  assert.deepEqual(filtrarCreditos(r.creditos, "adelantado").map((c) => c.ventaId), [3]);
  assert.deepEqual(filtrarCreditos(r.creditos, "vencidos").map((c) => c.ventaId), [5]);
  assert.equal(filtrarCreditos(r.creditos, "todos").length, 5);
});

test("nivel de cumplimiento y CSV sin fórmulas", () => {
  assert.deepEqual([95, 80, 50, null].map(nivelCumplimiento), ["bueno", "regular", "bajo", "sin_dato"]);
  const r = leerRespuestaCobranza(respuesta(), "2026-11-29", "2026-11-30", 4);
  const lineas = crearCsvCobranza(r, "=Ruta").split("\n");
  assert.match(lineas[1], /^"'=Ruta","2026-11-29 \(domingo, sin cobro\)"/);
  assert.match(lineas[2], /"2026-11-30 \(en curso\)"/);
  assert.match(lineas[3], /"Total 2026-11-29 a 2026-11-30","2400"/);
});
