import test from "node:test";
import assert from "node:assert/strict";
import { revisionesDeRuta } from "./dashboard-model.mjs";

test("revisiones de una ruta sin lo que ya muestra Atención", () => {
  const r = revisionesDeRuta({ por_tipo: { VENTA_CON_ALERTAS: 62, RIESGO_CARTERA: 15, SIN_PRIMER_ABONO: 2, INCONSISTENCIA: 2, CIERRE_AUSENTE: 1 } });
  assert.equal(r.total, 65);
  assert.equal(r.detalle, "62 créditos otorgados con señales para revisar · 2 datos inconsistentes (por ejemplo, saldo negativo) · 1 aviso de cierres de caja pendientes");
  assert.equal(revisionesDeRuta({ total: 3 }), null);
  assert.equal(revisionesDeRuta({ por_tipo: { RIESGO_CARTERA: 4 } }).total, 0);
});
