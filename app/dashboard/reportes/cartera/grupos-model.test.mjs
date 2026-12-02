import test from "node:test";
import assert from "node:assert/strict";
import { leerGruposAtencion } from "../../../components/dashboard/dashboard-model.mjs";
import { crearCsvCartera, filtrarCreditos, resumenCartera } from "./grupos-model.mjs";

const item = (id, cliente, saldo, extra = {}) => ({ venta_id: id, cliente, saldo: `${saldo}.00`, capital_pendiente: `${saldo * 0.8}.00`, cuota: "60.00", ...extra });
const grupos = leerGruposAtencion({ grupos: {
  creditos_activos: 5, con_seguimiento: 3,
  vencidos: { creditos: 1, saldo: "600.00", sin_abonar: 1, items: [item(1, "=Carla", 600, { dias_desde_el_final: 16, dias_sin_abonar: 11, sin_abonar: true })] },
  dejaron_de_pagar: { creditos: 1, saldo: "300.00", items: [item(2, "Viviana", 300, { dias_sin_abonar: 24 })] },
  atrasados: { creditos: 1, saldo: "500.00", importe_atrasado: "120.00", items: [item(3, "Jano", 500, { cuotas_atrasadas: 2, importe_atrasado: "120.00" })] },
  al_dia: { creditos: 2, saldo: "600.00", items: [item(4, "Elías", 360, { dias_sin_abonar: 0, cuotas_restantes: 2 }), item(5, "Sara", 240, { dias_sin_abonar: 2, cuotas_restantes: 6 })] },
  por_terminar: { creditos: 1, saldo: "360.00", items: [item(4, "Elías", 360, { cuotas_restantes: 2 })] },
} });

test("resumen de la cartera con los mismos grupos del dashboard", () => {
  const r = resumenCartera(grupos);
  assert.equal(r.saldo, 2000);
  assert.equal(r.capital, 1600);
  assert.deepEqual(r.conAtraso, { creditos: 3, saldo: 1400 });
  assert.equal(Math.round(r.pct.al_dia), 30);
});

test("filtra por grupo y por texto sin tildes", () => {
  assert.deepEqual(filtrarCreditos(grupos, "al_dia", "elias").map((i) => i.venta_id), [4]);
  assert.deepEqual(filtrarCreditos(grupos, "por_terminar").map((i) => i.venta_id), [4]);
  assert.deepEqual(filtrarCreditos(grupos, "atrasados", "3").map((i) => i.venta_id), [3]);
});

test("CSV con grupo y frase, sin fórmulas", () => {
  const csv = crearCsvCartera(grupos, "Ruta").split("\n");
  assert.equal(csv.length, 6);
  assert.match(csv[1], /^"Ruta","Fecha final pasada","1","'=Carla","600","480","","Terminó hace 16 días · 11 días sin abonar"$/);
  assert.match(csv[4], /"Al día","4","Elías".*"Abonó en su último día de cobro · le quedan 2 cuotas"$/);
});
