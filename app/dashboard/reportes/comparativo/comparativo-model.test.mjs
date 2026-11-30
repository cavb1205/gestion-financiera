import test from "node:test";
import assert from "node:assert/strict";
import { resumirReporte } from "../utilidad/report-model.js";
import {
  calcVariacion, crearCsvComparativo, metricasVisibles, rangoMes, resumirMes,
} from "./comparativo-model.mjs";

const fila = (fecha, extra = {}) => ({
  fecha, cantidadVentas: 2, totalVendido: 1000000, interesesGenerados: 200000, gastos: 50000, perdidas: 0,
  perdidaCapital: 0, interesNoCobrado: 0, utilidad: 150000, utilidadEstimada: 150000,
  capitalRecuperado: 400000, interesesCobrados: 120000, utilidadCobrada: 70000, recaudos: 520000,
  recaudosAplicados: 520000, recaudosConciliados: 520000, recaudosFueraRuta: 0, recaudosDeOtrasRutas: 0,
  recaudosSinVenta: 0, recaudosNegativos: 0, recaudosPorRevisar: 0, aportes: 0, utilidadesRetiradas: 30000,
  categoriasGastos: { Gasolina: 50000 }, capitalNuevos: 600000, capitalRenovado: 400000, capitalSinClasificar: 0,
  capitalPerdidaDeclarado: 0, interesPerdidaDeclarado: 0, cantidadDeclaracionesPerdida: 0, declaracionesPorRevisar: 0,
  ...extra,
});

const respuesta = (rango, filas) => ({
  version: 2, filas,
  contexto: { tiendaId: 7, inicio: rango.inicio, fin: rango.fin, perdidasSinFecha: { cantidad: 0, capitalActual: 0 } },
});

test("el mes en curso termina hoy y un mes futuro se marca", () => {
  assert.deepEqual(rangoMes({ year: 2026, month: 10 }, "2026-11-30"),
    { inicio: "2026-11-01", fin: "2026-11-30", futuro: false, enCurso: false });
  assert.deepEqual(rangoMes({ year: 2026, month: 11 }, "2026-12-15"),
    { inicio: "2026-12-01", fin: "2026-12-15", futuro: false, enCurso: true });
  assert.equal(rangoMes({ year: 2027, month: 0 }, "2026-12-15").futuro, true);
  assert.equal(rangoMes({ year: 2028, month: 1 }, "2028-03-01").fin, "2028-02-29");
});

test("usa el resultado cobrado del reporte de utilidad, no el interés pactado", () => {
  const rango = { inicio: "2026-10-01", fin: "2026-10-31" };
  const filas = [fila("2026-10-02"), fila("2026-10-03", { capitalPerdidaDeclarado: 90000, gastos: 10000,
    utilidadCobrada: 110000, categoriasGastos: { Arriendo: 10000 } })];
  const mes = resumirMes(respuesta(rango, filas), rango, 7);
  const utilidad = resumirReporte(filas);
  assert.equal(mes.resultadoCobrado, utilidad.utilidadCobrada);
  assert.equal(mes.resultadoCobrado, 180000);
  assert.equal(mes.interesesCobrados, 240000);           // no 400000 de interés pactado
  assert.equal(mes.perdidasDeclaradas, 90000);
  assert.equal(mes.resultadoTrasPerdidas, 90000);
  assert.equal(mes.capitalRenovado, 800000);
  assert.equal(mes.retiros, 60000);
  assert.equal(mes.margen, 75);
  assert.deepEqual(mes.categorias, { Gasolina: 50000, Arriendo: 10000 });
});

test("un mes sin movimientos da ceros y sin margen", () => {
  const rango = { inicio: "2026-09-01", fin: "2026-09-30" };
  const mes = resumirMes(respuesta(rango, []), rango, 7);
  assert.equal(mes.resultadoCobrado, 0);
  assert.equal(mes.cantidadVentas, 0);
  assert.equal(mes.margen, null);
  assert.deepEqual(mes.categorias, {});
});

test("rechaza la respuesta de otra ruta o de otro período", () => {
  const rango = { inicio: "2026-10-01", fin: "2026-10-31" };
  assert.throws(() => resumirMes(respuesta(rango, [fila("2026-10-02")]), rango, 8), /incompleta/);
  assert.throws(() => resumirMes(respuesta({ ...rango, fin: "2026-10-30" }, []), rango, 7), /incompleta/);
});

test("variación, métricas opcionales y CSV sin fórmulas", () => {
  assert.equal(calcVariacion(150, 100), 50);
  assert.equal(calcVariacion(5, 0), null);
  assert.equal(calcVariacion(0, 0), 0);
  const rango = { inicio: "2026-10-01", fin: "2026-10-31" };
  const base = resumirMes(respuesta(rango, [fila("2026-10-02", { categoriasGastos: { "=HACK()": 50000 } })]), rango, 7);
  assert.ok(!metricasVisibles(base, base).some((m) => m.clave === "capitalSinClasificar"));
  const csv = crearCsvComparativo({ mesA: { year: 2026, month: 9 }, mesB: { year: 2026, month: 9 }, anterior: base, actual: base });
  assert.match(csv, /"Resultado cobrado","70000","70000","0","0.0%"/);
  assert.match(csv, /"'?Gasto: =HACK\(\)"/);
  assert.doesNotMatch(csv, /^"=/m);
});
