import test from "node:test";
import assert from "node:assert/strict";
import { crearCsvMora, diferenciaPp, leerRespuestaMora, resumenMora } from "./mora-model.mjs";

const foto = (fecha, enMoraPct, extra = {}) => ({
  fecha,
  cartera: { creditos: 50, saldo: "10000000.00" },
  al_dia: { creditos: 40, saldo: "7000000.00" },
  en_mora: { creditos: 10, saldo: "3000000.00", pct: enMoraPct },
  mas_30: { creditos: 4, saldo: "1200000.00", pct: 12.0 },
  vencidos: { creditos: 6, saldo: "1500000.00", pct: 15.0 },
  tramos: [
    { clave: "hasta_7", desde: 1, hasta: 7, creditos: 3, saldo: "900000.00", pct: 9.0 },
    { clave: "mas_60", desde: 61, hasta: null, creditos: 2, saldo: "800000.00", pct: 8.0 },
  ],
  ...extra,
});
const fechas = ["2026-11-30", "2026-11-23", "2026-11-16", "2026-11-09", "2026-11-02", "2026-10-26"];
const respuesta = (x = {}) => ({
  version: 1,
  contexto: { tiendaId: 4, hasta: "2026-11-30", hoy: "2026-12-01", semanas: 6 },
  fotos: fechas.map((f, i) => foto(f, 30 - i)),
  ...x,
});

test("ordena las fotos de la más antigua a la más reciente y completa los tramos", () => {
  const r = leerRespuestaMora(respuesta(), "2026-11-30", 4);
  assert.deepEqual(r.fotos.map((f) => f.fecha), [...fechas].reverse());
  const ultima = r.fotos.at(-1);
  assert.equal(ultima.enMora.pct, 30);
  assert.equal(ultima.tramos.length, 5);
  assert.equal(ultima.tramos.find((t) => t.clave === "8_15").saldo, 0);
  assert.equal(ultima.tramos.find((t) => t.clave === "mas_60").saldo, 800000);
});

test("compara la última foto con la de 4 semanas antes", () => {
  const r = leerRespuestaMora(respuesta(), "2026-11-30", 4);
  const { ultima, base } = resumenMora(r);
  assert.equal(base.fecha, "2026-11-02");
  assert.equal(diferenciaPp(ultima.enMora.pct, base.enMora.pct), 4);
  const corta = leerRespuestaMora(respuesta({ fotos: [foto("2026-11-30", 20), foto("2026-11-23", 25)] }), "2026-11-30", 4);
  assert.equal(resumenMora(corta).base.fecha, "2026-11-23");
  assert.equal(diferenciaPp(null, 3), null);
});

test("cartera vacía deja los porcentajes en null", () => {
  const r = leerRespuestaMora(respuesta({ fotos: [foto("2026-11-30", null, { cartera: { creditos: 0, saldo: "0.00" } })] }), "2026-11-30", 4);
  assert.equal(r.fotos[0].enMora.pct, null);
  assert.equal(resumenMora(r).base, null);
});

test("rechaza respuestas de otra ruta, otra fecha o sin fotos", () => {
  assert.throws(() => leerRespuestaMora(respuesta(), "2026-11-30", 5), /incompleta/);
  assert.throws(() => leerRespuestaMora(respuesta(), "2026-11-29", 4), /incompleta/);
  assert.throws(() => leerRespuestaMora(respuesta({ fotos: [] }), "2026-11-30", 4), /incompleta/);
});

test("CSV por fecha sin fórmulas", () => {
  const csv = crearCsvMora(leerRespuestaMora(respuesta(), "2026-11-30", 4), "=Ruta").split("\n");
  assert.match(csv[1], /^"'=Ruta","2026-10-26","10000000","50","3000000","25"/);
  assert.equal(csv.length, 7);
});
