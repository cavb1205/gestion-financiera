import test from "node:test";
import assert from "node:assert/strict";
import {
  crearCsvRentabilidad, leerRespuestaRentabilidad, leerSemanas, lineasCuadre, retirosSobreUtilidad, tendenciaCapital, variacion,
} from "./rentabilidad-model.mjs";

const periodo = (x = {}) => ({
  cobrado: 5000000, interes_cobrado: 1200000, capital_recuperado: 3800000, gastos_operacion: 300000,
  gastos_extraordinarios: 0, ajustes_caja_como_gasto: 0, perdidas_declaradas: 100000, utilidad_operativa: 900000,
  utilidad_neta: 800000, retiros: 400000, aportes: 0, prestado_nuevo: 2000000, creditos_nuevos: 6, renovaciones: 3,
  flujo_caja: 2300000, margen_pct: 75.0, retiros_pct_de_la_utilidad: 44.4, ...x,
});
const serie = (n) => Array.from({ length: n }, (_, k) => ({
  hasta: `2026-11-${String(30 - 7 * k).padStart(2, "0")}`, interes_cobrado: 300000 + k, gastos_operacion: 75000,
  gastos_extraordinarios: 0, utilidad_operativa: 225000 + k,
}));
const respuesta = (x = {}) => ({
  version: 1,
  contexto: { tiendaId: 4, hasta: "2026-11-30", hoy: "2026-12-01", desde: "2026-10-06", semanas: 8 },
  ultimas_4_semanas: periodo(), cuatro_semanas_anteriores: periodo({ interes_cobrado: 1000000, utilidad_operativa: 700000 }),
  serie: serie(4),
  capital: { en_cartera: 9000000, caja: 1000000, invertido: 10000000, en_cartera_hace_4_semanas: 8000000, cambio_cartera_pct: 12.5 },
  rentabilidad: { mensual_pct: 9.0, neta_mensual_pct: 8.0 },
  riesgo: { capital_en_riesgo: 1500000, capital_en_posible_perdida: 600000, creditos_en_posible_perdida: 4 },
  gastos_extraordinarios: [{ fecha: "2026-11-20", tipo: "Gastos Varios", valor: 3000000, comentario: "=carro", registrado_por: "Ana" }],
  ajustes_caja_como_gasto: [], gastos_operacion_por_tipo: [{ tipo: "Gasolina", valor: 200000 }],
  ...x,
});

test("normaliza la respuesta y ordena la serie de la semana más antigua a la más reciente", () => {
  const r = leerRespuestaRentabilidad(respuesta(), "2026-11-30", 4);
  assert.equal(r.actual.utilidad_operativa, 900000);
  assert.equal(r.anterior.interes_cobrado, 1000000);
  assert.deepEqual(r.serie.map((s) => s.hasta), ["2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
  assert.equal(r.rentabilidad.mensual, 9);
  assert.equal(r.capital.cambioPct, 12.5);
  assert.equal(r.riesgo.creditosEnPosiblePerdida, 4);
  assert.equal(r.extraordinarios[0].valor, 3000000);
});

test("rentabilidad o cambio de cartera ausentes quedan en null, no en cero", () => {
  const r = leerRespuestaRentabilidad(respuesta({
    rentabilidad: { mensual_pct: null, neta_mensual_pct: null },
    capital: { en_cartera: 0, caja: 0, invertido: 0, en_cartera_hace_4_semanas: 0, cambio_cartera_pct: null },
  }), "2026-11-30", 4);
  assert.equal(r.rentabilidad.mensual, null);
  assert.equal(r.capital.cambioPct, null);
});

test("rechaza respuestas de otra ruta, otra fecha o incompletas", () => {
  assert.throws(() => leerRespuestaRentabilidad(respuesta(), "2026-11-30", 5), /incompleta/);
  assert.throws(() => leerRespuestaRentabilidad(respuesta(), "2026-11-29", 4), /incompleta/);
  assert.throws(() => leerRespuestaRentabilidad({ ...respuesta(), capital: null }, "2026-11-30", 4), /incompleta/);
});

test("variación y retiros por encima de la utilidad", () => {
  assert.equal(variacion(900, 700).toFixed(1), "28.6");
  assert.equal(variacion(5, 0), null);
  assert.equal(variacion(-100, 100), -200);
  assert.equal(retirosSobreUtilidad({ retiros: 400, utilidad_operativa: 900 }), null);
  assert.equal(retirosSobreUtilidad({ retiros: 1000, utilidad_operativa: 900 }), 100);
  assert.equal(retirosSobreUtilidad({ retiros: 300, utilidad_operativa: -50 }), 300);
});

test("CSV con la comparación, la serie y sin fórmulas", () => {
  const csv = crearCsvRentabilidad(leerRespuestaRentabilidad(respuesta(), "2026-11-30", 4), "Ruta X");
  assert.match(csv, /"Utilidad operativa","700000","900000","28.6"/);
  assert.match(csv, /"2026-11-30","300000","75000","0","225000"/);
  assert.match(csv, /"'=carro"/);
});

const caja = (x = {}) => ({
  desde: "2026-11-03", hasta: "2026-11-30", sin_historial: false, historial_desde: "2026-08-17", parcial: false,
  inicial: 2468002, final: 2682002, entradas: { cobrado: 27328000, aportes: 0 },
  salidas: { prestado: 22450000, gastos: 4664000, retiros: 0 }, ajustes: 0, variacion: 214000,
  correcciones: { movimientos: 37, neto: -2561200 }, diferencia: 0, cuadra: true,
  ociosa: { dias_de_cobro: 24, cobro_diario_promedio: 1138666.67, caja_promedio_al_cierre: 2492787.71,
    dias_de_cobro_en_caja_al_final: 2.4, dias_de_cobro_en_caja_promedio: 2.2 }, ...x,
});

test("lee el cuadre de caja y sus líneas suman la variación", () => {
  const c = leerRespuestaRentabilidad(respuesta({ caja: caja() }), "2026-11-30", 4).caja;
  assert.equal(c.cuadra, true);
  assert.equal(c.ociosa.diasAlFinal, 2.4);
  assert.equal(c.ociosa.cobroDiario, 1138666.67);
  const lineas = lineasCuadre(c);
  assert.deepEqual(lineas.map((l) => l.clave), ["cobrado", "aportes", "prestado", "gastos", "retiros"]);
  assert.equal(c.inicial + lineas.reduce((s, l) => s + l.signo * l.valor, 0), c.final);
  const conAjuste = lineasCuadre(leerRespuestaRentabilidad(respuesta({ caja: caja({ ajustes: -5000 }) }), "2026-11-30", 4).caja);
  assert.deepEqual(conAjuste.at(-1), { clave: "ajustes", etiqueta: "Ajustes de caja", valor: 5000, signo: -1 });
});

test("sin bloque de caja, sin historial o con historial parcial", () => {
  assert.equal(leerRespuestaRentabilidad(respuesta(), "2026-11-30", 4).caja, null);
  assert.deepEqual(leerRespuestaRentabilidad(respuesta({ caja: { desde: "2026-11-03", hasta: "2026-11-30", sin_historial: true } }), "2026-11-30", 4).caja,
    { desde: "2026-11-03", hasta: "2026-11-30", sinHistorial: true });
  const p = leerRespuestaRentabilidad(respuesta({ caja: caja({ parcial: true, historial_desde: "2026-11-10" }) }), "2026-11-30", 4).caja;
  assert.equal(p.parcial, true);
  assert.equal(p.historialDesde, "2026-11-10");
});

test("el CSV incluye el cuadre de caja", () => {
  const csv = crearCsvRentabilidad(leerRespuestaRentabilidad(respuesta({ caja: caja() }), "2026-11-30", 4), "Ruta");
  assert.match(csv, /"Caja al inicio","2468002"/);
  assert.match(csv, /"Créditos nuevos desembolsados","-22450000"/);
  assert.match(csv, /"Cuadra con el registro de caja","Sí"/);
  assert.match(csv, /"Días de cobro en caja al final","2.4"/);
});

test("serie de 12 o 26 semanas con el capital en la calle de cada semana", () => {
  const conCapital = serie(3).map((s, k) => ({ ...s, capital_en_cartera: [9000000, 9500000, 10000000][k] }));
  const r = leerRespuestaRentabilidad(respuesta({ contexto: { ...respuesta().contexto, semanas: 12 }, serie: conCapital }), "2026-11-30", 4);
  assert.equal(r.semanas, 12);
  assert.deepEqual(r.serie.map((s) => s.capital), [10000000, 9500000, 9000000]);
  assert.deepEqual(tendenciaCapital(r.serie), { desde: "2026-11-16", hasta: "2026-11-30", inicio: 10000000, fin: 9000000, cambioPct: -10 });
  assert.match(crearCsvRentabilidad(r, "Ruta X"), /"2026-11-30","300000","75000","0","225000","9000000"/);
  // Respuestas sin el campo nuevo: sin tendencia, y semanas fuera de lo permitido vuelven a 8.
  const vieja = leerRespuestaRentabilidad(respuesta({ contexto: { ...respuesta().contexto, semanas: 9 } }), "2026-11-30", 4);
  assert.equal(vieja.semanas, 8);
  assert.equal(tendenciaCapital(vieja.serie), null);
  assert.deepEqual([leerSemanas("26"), leerSemanas(null), leerSemanas("abc")], [26, 8, 8]);
});
