import test from "node:test";
import assert from "node:assert/strict";
import { crearCsvCosechas, etiquetaMes, leerRespuestaCosechas, resumirPeriodo } from "./cosechas-model.mjs";

const grupo = (capital, extra = {}) => ({
  creditos: 2, pagados: 1, renovados: 0, perdidos: 0, activos: 1,
  capital: `${capital}.00`, interes_pactado: `${capital * 0.2}.00`, cobrado: "0.00", interes_cobrado: "0.00",
  capital_recuperado: "0.00", capital_renovado: "0.00", capital_perdido: "0.00", capital_otros_cerrados: "0.00",
  capital_al_dia: "0.00", capital_atrasado: "0.00", capital_dejo_de_pagar: "0.00", capital_vencido: "0.00", saldo_activo: "0.00", resultado: "0.00",
  ...extra,
});
const cosecha = (mes, nuevos, renovaciones = grupo(0, { creditos: 0, activos: 0, pagados: 0 })) => ({
  mes, en_curso: mes === "2026-10", nuevos, renovaciones, total: nuevos,
});
const respuesta = (x = {}) => ({
  version: 2,
  contexto: { tiendaId: 4, hoy: "2026-10-10", meses: 3 },
  cosechas: [
    cosecha("2026-08", grupo(1000, { capital_recuperado: "900.00", capital_perdido: "100.00", interes_cobrado: "50.00", resultado: "-50.00" })),
    cosecha("2026-10", grupo(2000, { capital_recuperado: "500.00", capital_atrasado: "200.00", capital_dejo_de_pagar: "100.00", capital_al_dia: "1200.00" })),
    cosecha("2026-09", grupo(1000, { capital_recuperado: "600.00", capital_renovado: "200.00", capital_vencido: "100.00",
      capital_otros_cerrados: "100.00", interes_cobrado: "120.00", resultado: "20.00" })),
  ],
  ...x,
});

test("ordena de la más reciente a la más antigua y calcula porcentajes sobre el capital", () => {
  const r = leerRespuestaCosechas(respuesta(), 4);
  assert.deepEqual(r.cosechas.map((c) => c.mes), ["2026-10", "2026-09", "2026-08"]);
  assert.equal(r.cosechas[0].enCurso, true);
  const sep = r.cosechas[1].grupos.nuevos;
  assert.equal(sep.perdido, 100);
  assert.equal(sep.conAtraso, 100);
  assert.equal(sep.pct.recuperado, 60);
  assert.equal(sep.pct.perdido, 10);
  assert.equal(sep.pct.resultado, 2);
  const partes = ["recuperado", "renovado", "alDia", "atrasado", "dejoDePagar", "vencido", "perdido"].reduce((s, k) => s + sep.pct[k], 0);
  assert.equal(partes, 100);
  assert.equal(r.cosechas[0].grupos.renovaciones.pct.recuperado, null);
});

test("resume el período sumando las cosechas", () => {
  const p = resumirPeriodo(leerRespuestaCosechas(respuesta(), 4), "nuevos");
  assert.equal(p.capital, 4000);
  assert.equal(p.recuperado, 2000);
  assert.equal(p.pct.recuperado, 50);
  assert.equal(p.perdido, 200);
  assert.equal(p.conAtraso, 400);
  assert.equal(p.resultado, -30);
  assert.equal(p.creditos, 6);
});

test("rechaza respuestas de otra ruta, otra versión o sin cosechas", () => {
  assert.throws(() => leerRespuestaCosechas(respuesta(), 5), /incompleta/);
  assert.throws(() => leerRespuestaCosechas(respuesta({ version: 1 }), 4), /incompleta/);
  assert.throws(() => leerRespuestaCosechas(respuesta({ cosechas: [{ mes: "2026-13" }] }), 4), /incompleta/);
});

test("etiqueta de mes y CSV sin fórmulas", () => {
  assert.equal(etiquetaMes("2026-01"), "Enero 2026");
  const csv = crearCsvCosechas(leerRespuestaCosechas(respuesta(), 4), "nuevos", "+Ruta").split("\n");
  assert.equal(csv.length, 4);
  assert.match(csv[1], /^"'\+Ruta","Dinero nuevo","2026-10","2","2000","500","25"/);
  assert.match(csv[2], /"2026-09".*"100","10","120","20","2"$/);
});
