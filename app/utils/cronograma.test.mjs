import test from "node:test";
import assert from "node:assert/strict";
import { leerCronograma, diasEntre, cuandoToca } from "./cronograma.mjs";

const fila = (numero, fecha, estado, abonado = "0.00", pagada_el = null) => ({
  numero, fecha, valor: "300000.00", abonado, pendiente: String(300000 - Number(abonado)), estado, pagada_el,
});

test("resume próxima cuota y lo vencido", () => {
  const c = leerCronograma({ fecha_consulta: "2026-10-23", plazo: "Semanal", cuotas: [
    fila(1, "2026-10-15", "vencida", "100000.00"), fila(2, "2026-10-22", "vencida"),
    fila(3, "2026-10-29", "pendiente"), fila(4, "2026-11-05", "pendiente")] });
  assert.equal(c.vencidas, 2);
  assert.equal(c.importeVencido, 500000);
  assert.deepEqual([c.proxima.numero, c.proxima.dias], [1, -8]);
  assert.equal(c.siguiente.numero, 3);
  assert.equal(c.pagadas, 0);
});

test("crédito al día: la próxima es la siguiente fecha", () => {
  const c = leerCronograma({ fecha_consulta: "2026-10-15", plazo: "Semanal", cuotas: [
    fila(1, "2026-10-15", "pagada", "300000.00", "2026-10-15"), fila(2, "2026-10-22", "parcial", "150000.00")] });
  assert.deepEqual([c.proxima.numero, c.proxima.dias, c.proxima.pendiente, c.cuotas[0].pagadaEl], [2, 7, 150000, "2026-10-15"]);
  assert.equal(c.vencidas, 0);
});

test("todo pagado, vacío o inválido", () => {
  assert.equal(leerCronograma({ fecha_consulta: "2026-10-15", cuotas: [fila(1, "2026-10-15", "pagada", "300000.00")] }).proxima, null);
  assert.equal(leerCronograma(null), null);
  assert.equal(leerCronograma({ fecha_consulta: "2026-10-15", cuotas: [] }), null);
  assert.equal(leerCronograma({ fecha_consulta: "2026-10-15", cuotas: [{ fecha: "x", estado: "pagada" }] }), null);
});

test("días y textos", () => {
  assert.equal(diasEntre("2026-12-31", "2027-01-02"), 2);
  assert.equal(diasEntre("2026-03-07", "2026-03-09"), 2); // cambio de horario no afecta
  assert.deepEqual([0, 1, -1, 5, -3].map(cuandoToca), ["hoy", "mañana", "ayer", "en 5 días", "hace 3 días"]);
});

test("con cuotas vencidas, la siguiente incluye la de hoy", () => {
  const c = leerCronograma({ fecha_consulta: "2026-12-10", plazo: "Semanal", cuotas: [
    fila(1, "2026-12-03", "vencida"), fila(2, "2026-12-10", "hoy"), fila(3, "2026-12-17", "pendiente")] });
  assert.deepEqual([c.proxima.numero, c.siguiente.numero], [1, 2]);
});
