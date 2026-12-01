import test from "node:test";
import assert from "node:assert/strict";
import { crearCsvFallas, filtrarFallas, nombreCliente, resumirFallas } from "./fallas-model.mjs";

const cliente = (nombres) => ({ nombres, apellidos: "Pérez", identificacion: "123" });
const recaudos = [
  { id: 1, valor_recaudo: "5000.00", venta: { id: 10, cliente: cliente("Ana") } },
  { id: 2, valor_recaudo: "3000.00", venta: { id: 11, cliente: cliente("Luis") } },
  { id: 3, valor_recaudo: "0.00", venta: { id: 12, cliente: cliente("Marta") },
    visita_blanco: { tipo_falla: "Casa o Local Cerrado", comentario: "volver\nmañana" } },
  { id: 4, valor_recaudo: "0.00", venta: { id: 13, cliente: cliente("Pedro") },
    visita_blanco: { tipo_falla: "Cliente no Tiene Dinero", comentario: "" } },
  { id: 5, valor_recaudo: "0.00", venta: 14, visita_blanco: { tipo_falla: "Casa o Local Cerrado" } },
  { id: 6, valor_recaudo: "90000.00", es_renovacion: true, venta: { id: 15 } },
];

test("resume la jornada sin contar renovaciones", () => {
  const r = resumirFallas(recaudos);
  assert.equal(r.visitas, 5);
  assert.equal(r.exitosas, 2);
  assert.equal(r.cobrado, 8000);
  assert.equal(r.promedio, 4000);
  assert.equal(r.renovaciones, 1);
  assert.equal(r.fallidas.length, 3);
  assert.equal(r.tasaFallo, 60);
  assert.deepEqual(r.motivos.map((m) => [m.motivo, m.cantidad]), [["Casa o Local Cerrado", 2], ["Cliente no Tiene Dinero", 1]]);
  assert.equal(Math.round(r.motivos[0].pct), 67);
});

test("jornada vacía", () => {
  const r = resumirFallas([]);
  assert.equal(r.tasaFallo, null);
  assert.deepEqual(r.motivos, []);
  assert.equal(resumirFallas({ message: "sin datos" }).visitas, 0);
});

test("filtra por motivo y búsqueda sin tildes", () => {
  const { fallidas } = resumirFallas(recaudos);
  assert.equal(filtrarFallas(fallidas, "Casa o Local Cerrado", "").length, 2);
  assert.deepEqual(filtrarFallas(fallidas, "Todos", "manana").map((r) => r.id), [3]);
  assert.deepEqual(filtrarFallas(fallidas, "Todos", "14").map((r) => r.id), [5]);
  assert.equal(nombreCliente(fallidas[2]), "Venta #14");
});

test("CSV en una línea por falla y sin fórmulas", () => {
  const { fallidas } = resumirFallas(recaudos);
  const csv = crearCsvFallas([{ ...fallidas[0], venta: { id: 12, cliente: { nombres: "=HYPERLINK()" } } }], "2026-11-30").split("\n");
  assert.equal(csv.length, 2);
  assert.equal(csv[1], '"2026-11-30","12","\'=HYPERLINK()","Casa o Local Cerrado","volver mañana"');
});
