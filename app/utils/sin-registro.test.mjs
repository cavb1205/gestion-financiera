import test from "node:test";
import assert from "node:assert/strict";
import { leerSinRegistro, textoCreditos } from "./sin-registro.mjs";

const respuesta = (x = {}) => ({
  fecha: "2026-11-26", dia_sin_cobro: false, cantidad: 1, pendiente: "25000.00",
  creditos: [{ venta_id: 12997, cliente_id: 3446, cliente: "Roxana Nuñez", cuota: "25000.00", vencido: false }], ...x,
});

test("lee los créditos sin registro del día", () => {
  const r = leerSinRegistro(respuesta(), "2026-11-26");
  assert.deepEqual(r, {
    fecha: "2026-11-26", diaSinCobro: false, cantidad: 1, pendiente: 25000,
    creditos: [{ ventaId: 12997, clienteId: 3446, cliente: "Roxana Nuñez", cuota: 25000, vencido: false }],
  });
});

test("descarta respuestas de otra fecha, incompletas o filas inválidas", () => {
  assert.equal(leerSinRegistro(respuesta(), "2026-11-27"), null);
  assert.equal(leerSinRegistro(null), null);
  assert.equal(leerSinRegistro({ fecha: "2026-11-26" }), null);
  const r = leerSinRegistro(respuesta({ creditos: [{ venta_id: "x" }, { venta_id: 5, cliente: "", cuota: "10" }] }));
  assert.deepEqual(r.creditos.map((c) => [c.ventaId, c.cliente, c.cuota]), [[5, "Crédito 5", 10]]);
  assert.equal(r.cantidad, 1);
});

test("domingo sin cuotas y textos", () => {
  const r = leerSinRegistro(respuesta({ dia_sin_cobro: true, creditos: [] }));
  assert.equal(r.diaSinCobro, true);
  assert.equal(r.cantidad, 0);
  assert.deepEqual([textoCreditos(1), textoCreditos(3)], ["1 crédito", "3 créditos"]);
});
