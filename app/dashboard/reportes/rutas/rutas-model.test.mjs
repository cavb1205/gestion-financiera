import test from "node:test";
import assert from "node:assert/strict";
import { AVISOS, leerMisRutas, ordenarRutas, resumenRutas } from "./rutas-model.mjs";

const fila = (x = {}) => ({
  id: 3, nombre: "Ruta Uno", hasta: "2026-12-07", rentabilidad_mensual_pct: 12.2, rentabilidad_neta_pct: 11.0,
  utilidad_4: 800000, utilidad_4_anterior: 1000000, interes_4: 1200000, gastos_4: 400000,
  retiros_8: 2100000, utilidad_8: 1700000, retiros_sobre_utilidad_pct: 123.5, prestado_4: 9000000, prestado_4_anterior: 8000000,
  capital: { hoy: 7700000, hace_4: 8960000, hace_12: 11160000, cambio_4_pct: -14.1, cambio_12_pct: -31.0 },
  caja: 2330700, caja_dias_de_cobro: 4.6, con_atraso_pct: 59.6, con_atraso_pct_hace_4: 76.5,
  avisos: ["se_achica", "retira_mas"], ...x,
});

test("normaliza cada ruta y ordena los avisos de más a menos graves", () => {
  const [r] = leerMisRutas({ version: 1, rutas: [fila()] });
  assert.equal(r.rentabilidad, 12.2);
  assert.equal(r.cambioUtilidad, -20);
  assert.deepEqual(r.capital, { hoy: 7700000, hace4: 8960000, hace12: 11160000, cambio4: -14.1, cambio12: -31 });
  assert.deepEqual(r.avisos, ["retira_mas", "se_achica"]);
  assert.equal(r.graves, 1);
});

test("tolera datos faltantes y descarta avisos desconocidos o filas inválidas", () => {
  const rutas = leerMisRutas({ version: 1, rutas: [
    fila({ rentabilidad_mensual_pct: null, caja: null, caja_dias_de_cobro: null, capital: { hoy: 0, hace_4: 0, hace_12: 0, cambio_4_pct: null, cambio_12_pct: null }, avisos: ["nuevo_aviso"] }),
    fila({ id: "x" }), fila({ hasta: "ayer" }), null,
  ] });
  assert.equal(rutas.length, 1);
  assert.equal(rutas[0].rentabilidad, null);
  assert.equal(rutas[0].caja, null);
  assert.deepEqual(rutas[0].avisos, []);
  assert.throws(() => leerMisRutas({ rutas: [] }), /incompleta/);
});

test("ordena por atención, rentabilidad o nombre", () => {
  const rutas = leerMisRutas({ version: 1, rutas: [
    fila({ id: 1, nombre: "Beta", rentabilidad_mensual_pct: 5, avisos: ["se_achica"] }),
    fila({ id: 2, nombre: "alfa", rentabilidad_mensual_pct: null, avisos: [] }),
    fila({ id: 3, nombre: "Gamma", rentabilidad_mensual_pct: 20, avisos: ["pierde", "caja_quieta"] }),
  ] });
  assert.deepEqual(ordenarRutas(rutas, "avisos").map((r) => r.id), [3, 1, 2]);
  assert.deepEqual(ordenarRutas(rutas, "rentabilidad").map((r) => r.id), [1, 3, 2]);
  assert.deepEqual(ordenarRutas(rutas, "nombre").map((r) => r.id), [2, 1, 3]);
  assert.deepEqual(resumenRutas(rutas), { total: 3, conAvisos: 2, conAvisosGraves: 1, perdiendo: 0 });
});

test("cada aviso del backend tiene texto", () => {
  for (const clave of ["pierde", "retira_mas", "se_achica", "presta_poco", "caja_negativa", "caja_quieta", "atraso_sube"]) {
    assert.ok(AVISOS[clave]?.texto, clave);
  }
});
