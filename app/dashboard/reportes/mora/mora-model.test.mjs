import test from "node:test";
import assert from "node:assert/strict";
import { crearCsvMora, diferenciaPp, leerRespuestaMora, resumenMora } from "./mora-model.mjs";

const g = (creditos, saldo, pct) => ({ creditos, saldo: `${saldo}.00`, pct });
const foto = (fecha, vencido, extra = {}) => ({
  fecha,
  cartera: { creditos: 50, saldo: "10000000.00" },
  grupos: {
    al_dia: g(20, 10000000 - 2000000 - 1000000 - vencido, null),
    atrasado: g(15, 2000000, 20.0),
    dejo_de_pagar: g(5, 1000000, 10.0),
    vencido: g(10, vencido, vencido / 100000),
  },
  mas_30_sin_abonar: g(4, 1200000, 12.0),
  ...extra,
});
const fechas = ["2026-11-30", "2026-11-23", "2026-11-16", "2026-11-09", "2026-11-02", "2026-10-26"];
const respuesta = (x = {}) => ({
  version: 2,
  contexto: { tiendaId: 4, hasta: "2026-11-30", hoy: "2026-12-01", semanas: 6 },
  fotos: fechas.map((f, i) => foto(f, 3000000 - i * 100000)),
  ...x,
});

test("ordena las fotos y suma el atraso con los tres grupos que no van al día", () => {
  const r = leerRespuestaMora(respuesta(), "2026-11-30", 4);
  assert.deepEqual(r.fotos.map((f) => f.fecha), [...fechas].reverse());
  const ultima = r.fotos.at(-1);
  assert.equal(ultima.grupos.vencido.saldo, 3000000);
  assert.deepEqual(ultima.conAtraso, { creditos: 30, saldo: 6000000, pct: 60 });
  assert.equal(ultima.grupos.al_dia.saldo, 4000000);
  assert.equal(ultima.mas30.pct, 12);
});

test("compara la última foto con la de 4 semanas antes", () => {
  const r = leerRespuestaMora(respuesta(), "2026-11-30", 4);
  const { ultima, base } = resumenMora(r);
  assert.equal(base.fecha, "2026-11-02");
  assert.equal(diferenciaPp(ultima.conAtraso.pct, base.conAtraso.pct), 4);
  assert.equal(diferenciaPp(null, 3), null);
});

test("rechaza respuestas de otra ruta, otra fecha, la versión anterior o sin fotos", () => {
  assert.throws(() => leerRespuestaMora(respuesta(), "2026-11-30", 5), /incompleta/);
  assert.throws(() => leerRespuestaMora(respuesta(), "2026-11-29", 4), /incompleta/);
  assert.throws(() => leerRespuestaMora(respuesta({ version: 1 }), "2026-11-30", 4), /incompleta/);
  assert.throws(() => leerRespuestaMora(respuesta({ fotos: [] }), "2026-11-30", 4), /incompleta/);
});

test("cartera vacía deja los porcentajes en null", () => {
  const vacia = foto("2026-11-30", 0, { cartera: { creditos: 0, saldo: "0.00" } });
  const r = leerRespuestaMora(respuesta({ fotos: [vacia] }), "2026-11-30", 4);
  assert.equal(r.fotos[0].conAtraso.pct, null);
  assert.equal(resumenMora(r).base, null);
});

test("CSV por fecha sin fórmulas", () => {
  const csv = crearCsvMora(leerRespuestaMora(respuesta(), "2026-11-30", 4), "=Ruta").split("\n");
  assert.match(csv[1], /^"'=Ruta","2026-10-26","10000000","50","55"/);
  assert.equal(csv.length, 7);
});
