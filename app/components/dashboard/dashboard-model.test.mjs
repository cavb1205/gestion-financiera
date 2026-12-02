import test from "node:test";
import assert from "node:assert/strict";
import { etiquetaFechaRuta, leerAlertasCartera, mapearMovimientos, plataEnCaja, resumenPeriodo } from "./dashboard-model.mjs";

const tienda = {
  caja: 1000000, dinero_x_cobrar: 3000000,
  gastos_mes: 300000, utilidades_mes: 500000, aportes_mes: 0,
  ventas_netas_mes: 5000000, utilidad_estimada_mes: 1000000, perdidas_mes: 50000,
  interes_cobrado_mes: 900000, ventas_nuevas_mes: 4600000, renovaciones_mes: 400000, perdidas_capital_mes: 100000,
  gastos: 2000000, utilidades: 3000000, inversion: 1000000, perdidas: 700000, ingresos_ventas_finalizadas: 9000000,
  interes_cobrado_total: 8500000, perdidas_capital_total: 400000,
};

test("usa el interés cobrado, el prestado sin renovaciones y el capital perdido", () => {
  const r = resumenPeriodo(tienda, "mes");
  assert.equal(r.estimado, false);
  assert.deepEqual([r.interes, r.prestado, r.renovado, r.gastos, r.perdidas, r.retiros], [900000, 4600000, 400000, 300000, 100000, 500000]);
  assert.equal(r.resultado, 500000);
  assert.equal(Math.round(r.margen), 56);
  assert.deepEqual(Object.values(r.reparto).map(Math.round), [33, 11, 56]);
  const total = resumenPeriodo(tienda, "total");
  assert.deepEqual([total.interes, total.perdidas, total.gastos, total.resultado], [8500000, 400000, 2000000, 6100000]);
});

test("sin los campos nuevos cae en los históricos y lo marca como estimado", () => {
  const viejo = { gastos_mes: 300000, ventas_netas_mes: 5000000, utilidad_estimada_mes: 1000000, perdidas_mes: 50000 };
  const r = resumenPeriodo(viejo, "mes");
  assert.equal(r.estimado, true);
  assert.deepEqual([r.interes, r.prestado, r.perdidas, r.resultado], [1000000, 5000000, 50000, 650000]);
});

test("período sin movimientos y resultado negativo", () => {
  const vacio = resumenPeriodo({ interes_cobrado_mes: 0 }, "mes");
  assert.equal(vacio.margen, null);
  assert.equal(vacio.reparto, null);
  const negativo = resumenPeriodo({ interes_cobrado_mes: 100, gastos_mes: 300 }, "mes");
  assert.equal(negativo.resultado, -200);
  assert.deepEqual(negativo.reparto, { gastos: 100, perdidas: 0, resultado: 0 });
});

test("plata en caja y etiquetas con la fecha de la ruta", () => {
  assert.equal(plataEnCaja(tienda), 25);
  assert.equal(plataEnCaja({ caja: -10, dinero_x_cobrar: 0 }), null);
  assert.equal(etiquetaFechaRuta("2026-12-01", { month: "long" }), "diciembre");
  assert.equal(etiquetaFechaRuta("2026-12-01", { year: "numeric" }), "2026");
  assert.equal(etiquetaFechaRuta("", { month: "long" }), "");
});

test("movimientos: un crédito sale de la caja, la renovación no la mueve y los abonos entran", () => {
  const m = mapearMovimientos({
    gastos: [{ id: 1, tipo_gasto: { tipo_gasto: "Gasolina" }, valor: 40000, fecha: "2026-11-27" }],
    utilidades: [{ id: 2, valor: 1000000, fecha: "2026-11-27" }],
    ventas: [{ id: 3, cliente: { nombres: "Ana", apellidos: "Pérez" }, valor_venta: 2000000, fecha_venta: "2026-11-30", es_renovacion: false },
      { id: 4, cliente: { nombres: "Luis" }, valor_venta: 300000, fecha_venta: "2026-11-30", es_renovacion: true }],
    abonos: [{ fecha: "2026-11-30", total: 850000, cantidad: 12 }, { fecha: "2026-11-29", total: 40000, cantidad: 1 }],
  });
  const porId = Object.fromEntries(m.map((x) => [x.id, x]));
  assert.deepEqual([porId.g1.monto, porId.u2.monto, porId.v3.monto, porId.v4.monto], [-40000, -1000000, -2000000, 0]);
  assert.equal(porId.v3.descripcion, "Crédito a Ana Pérez");
  assert.equal(porId.v3.ventaId, 3);
  assert.equal(porId.v4.tipo, "renovacion");
  assert.equal(porId["r2026-11-30"].descripcion, "12 abonos");
  assert.equal(porId["r2026-11-29"].descripcion, "1 abono");
  assert.equal(porId["r2026-11-30"].monto, 850000);
});

test("alertas de cartera", () => {
  const a = leerAlertasCartera({ version: 1, cartera: { creditos: 26, saldo: 29673000 },
    vencidos: { creditos: 10, saldo: 8127000, pct: 27.4 }, en_mora: { creditos: 1, saldo: 1800000, pct: 6.1, mas_30: { creditos: 0, saldo: 0 } } });
  assert.deepEqual(a.vencidos, { creditos: 10, saldo: 8127000, pct: 27.4 });
  assert.equal(a.enMora.mas30.creditos, 0);
  assert.throws(() => leerAlertasCartera({}), /incompleta/);
});

test("últimos 30 días con las cifras del reporte de Utilidad", async () => {
  const { resumenUltimosDias, variacionPct } = await import("./dashboard-model.mjs");
  const r = resumenUltimosDias({ recaudos: 24142240, interesesCobrados: 4920040, gastos: 3262000, capitalPerdidaDeclarado: 105000,
    utilidadesRetiradas: 4000000, aportes: 0, capitalNuevos: 21150200, capitalSinClasificar: 0, capitalRenovado: 2380000 });
  assert.deepEqual([r.cobrado, r.interes, r.resultado, r.prestado, r.renovado], [24142240, 4920040, 1553040, 21150200, 2380000]);
  assert.equal(resumenUltimosDias(null), null);
  assert.equal(variacionPct(120, 100), 20);
  assert.equal(variacionPct(-50, 100), -150);
  assert.equal(variacionPct(10, 0), null);
});

test("composición de la cartera", async () => {
  const { composicionCartera } = await import("./dashboard-model.mjs");
  const c = composicionCartera({ cartera: { saldo: 1000 }, vencidos: { saldo: 250 }, enMora: { saldo: 100 } });
  assert.deepEqual(c, { alDia: 65, mora: 10, vencido: 25 });
  assert.equal(composicionCartera({ cartera: { saldo: 0 }, vencidos: { saldo: 0 }, enMora: { saldo: 0 } }), null);
  const grupos = { vencidos: { saldo: 250 }, dejaron_de_pagar: { saldo: 50 }, atrasados: { saldo: 200 } };
  assert.deepEqual(composicionCartera({ cartera: { saldo: 1000 } }, grupos), { alDia: 50, atrasado: 20, dejaron: 5, vencido: 25 });
});

test("grupos de Atención y frases por crédito", async () => {
  const { leerGruposAtencion, fraseCredito, detalleGrupo } = await import("./dashboard-model.mjs");
  const g = leerGruposAtencion({ grupos: {
    creditos_activos: 27, con_seguimiento: 20, ultimo_registro: "2026-12-02", dias_sin_registros: 0,
    vencidos: { creditos: 2, saldo: "2750000.00", sin_abonar: 1, items: [
      { venta_id: 1, cliente: "Carla", saldo: "2150000.00", dias_desde_el_final: 16, dias_sin_abonar: 11, sin_abonar: true },
      { venta_id: 2, cliente: "Sara", saldo: "600000.00", dias_desde_el_final: 1, dias_sin_abonar: 1, sin_abonar: false }] },
    dejaron_de_pagar: { creditos: 1, saldo: "1800000.00", items: [{ venta_id: 3, cliente: "Viviana", saldo: "1800000.00", dias_sin_abonar: 24 }] },
    atrasados: { creditos: 2, saldo: "900000.00", importe_atrasado: "570000.00", items: [
      { venta_id: 4, cliente: "Jano", saldo: "800000.00", cuotas_atrasadas: 7.12, importe_atrasado: "570000.00" },
      { venta_id: 5, cliente: "Nestor", saldo: "100000.00", cuotas_atrasadas: 0, importe_atrasado: "0.00" }] },
    por_terminar: { creditos: 1, saldo: "360000.00", items: [{ venta_id: 6, cliente: "Elias", saldo: "360000.00", cuotas_restantes: 1 }] },
  } });
  assert.equal(g.conSeguimiento, 20);
  assert.equal(g.vencidos.items[0].saldo, 2150000);
  const dinero = (v) => `$${v}`;
  assert.equal(fraseCredito("vencidos", g.vencidos.items[0]), "Terminó hace 16 días · 11 días sin abonar");
  assert.equal(fraseCredito("vencidos", g.vencidos.items[1]), "Terminó hace 1 día · sigue abonando");
  assert.equal(fraseCredito("dejaron_de_pagar", g.dejaron_de_pagar.items[0]), "24 días sin abonar");
  assert.equal(fraseCredito("atrasados", g.atrasados.items[0], dinero), "Debe 7,1 cuotas ($570000) · sigue abonando");
  assert.equal(fraseCredito("atrasados", g.atrasados.items[1]), "No abonó en su último día de cobro");
  assert.equal(fraseCredito("por_terminar", g.por_terminar.items[0]), "Le queda 1 cuota");
  assert.equal(detalleGrupo("vencidos", g.vencidos, dinero), "Deben $2750000 · 1 sin abonar hace días");
  assert.equal(detalleGrupo("dejaron_de_pagar", g.dejaron_de_pagar, dinero), "Debe $1800000");
  assert.equal(leerGruposAtencion({ version: 1 }), null);
});
