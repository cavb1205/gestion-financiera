// Cifras del dashboard con las reglas de los reportes (backend Tiendas/dashboard_datos.py):
// interés COBRADO (capital primero), prestado nuevo sin renovaciones y capital perdido declarado.
// Si el backend todavía no envía los campos nuevos, se usan los históricos y se marca `estimado`.

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pct = (parte, total) => (total ? (parte / total) * 100 : null);

const SUFIJO = { dia: "_dia", mes: "_mes", ano: "_ano", total: "" };

/** Resumen de un período (dia, mes, ano o total) a partir de `tienda.tienda` del detalle. */
export function resumenPeriodo(t = {}, periodo = "mes") {
  const s = SUFIJO[periodo] ?? "_mes";
  const total = periodo === "total";
  const campoInteres = `interes_cobrado_${total ? "total" : periodo}`;
  const estimado = t[campoInteres] === undefined;
  const interes = estimado
    ? num(total ? t.ingresos_ventas_finalizadas : t[`utilidad_estimada${s}`])
    : num(t[campoInteres]);
  const prestado = num(t[`ventas_nuevas${s}`] ?? t[`ventas_netas${s}`]);
  const renovado = num(t[`renovaciones${s}`]);
  const gastos = num(total ? t.gastos : t[`gastos${s}`]);
  const perdidas = num(t[`perdidas_capital_${total ? "total" : periodo}`] ?? (total ? t.perdidas : t[`perdidas${s}`]));
  const retiros = num(total ? t.utilidades : t[`utilidades${s}`]);
  const aportes = num(total ? t.inversion : t[`aportes${s}`]);
  const resultado = interes - gastos - perdidas;
  // Cómo se reparte el interés cobrado: gastos, pérdidas y lo que queda (si queda).
  const base = gastos + perdidas + Math.max(resultado, 0);
  return {
    estimado, interes, prestado, renovado, gastos, perdidas, retiros, aportes, resultado,
    margen: interes > 0 ? (resultado / interes) * 100 : null,
    reparto: base > 0
      ? { gastos: (gastos / base) * 100, perdidas: (perdidas / base) * 100, resultado: (Math.max(resultado, 0) / base) * 100 }
      : null,
  };
}

/** Qué parte de lo que tiene la ruta (caja + por cobrar) está en caja. */
export function plataEnCaja(t = {}) {
  const caja = Math.max(0, num(t.caja));
  const porCobrar = Math.max(0, num(t.dinero_x_cobrar));
  return pct(caja, caja + porCobrar);
}

/** Etiqueta del mes o año de la fecha operativa de la ruta (YYYY-MM-DD), sin depender del reloj del equipo. */
export function etiquetaFechaRuta(fechaOperativa, opciones) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaOperativa || "")) return "";
  const [y, m, d] = fechaOperativa.split("-").map(Number);
  return new Intl.DateTimeFormat("es", { timeZone: "UTC", ...opciones }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Movimientos del listado del dashboard desde /tiendas/dashboard/movimientos/ (monto con el signo de la caja). */
export function mapearMovimientos(datos) {
  const lista = (v) => (Array.isArray(v) ? v : []);
  return [
    ...lista(datos?.aportes).map((a) => ({ id: `a${a.id}`, tipo: "aporte", descripcion: `Aporte${a.comentario ? ` · ${a.comentario}` : ""}`, monto: num(a.valor), fecha: a.fecha })),
    ...lista(datos?.gastos).map((g) => ({ id: `g${g.id}`, tipo: "gasto", descripcion: g.tipo_gasto?.tipo_gasto || "Gasto", monto: -num(g.valor), fecha: g.fecha })),
    ...lista(datos?.utilidades).map((u) => ({ id: `u${u.id}`, tipo: "retiro", descripcion: "Retiro de utilidades", monto: -num(u.valor), fecha: u.fecha })),
    ...lista(datos?.ventas).map((v) => {
      const cliente = `${v.cliente?.nombres || ""} ${v.cliente?.apellidos || ""}`.trim() || "cliente";
      // Un crédito nuevo es plata que sale; una renovación refinancia el saldo y no mueve la caja.
      return v.es_renovacion
        ? { id: `v${v.id}`, ventaId: v.id, tipo: "renovacion", descripcion: `Renovación · ${cliente}`, monto: 0, referencia: num(v.valor_venta), fecha: v.fecha_venta }
        : { id: `v${v.id}`, ventaId: v.id, tipo: "venta", descripcion: `Crédito a ${cliente}`, monto: -num(v.valor_venta), fecha: v.fecha_venta };
    }),
    ...lista(datos?.abonos).map((a) => ({
      id: `r${a.fecha}`, tipo: "abono", descripcion: `${a.cantidad} ${num(a.cantidad) === 1 ? "abono" : "abonos"}`,
      monto: num(a.total), fecha: a.fecha,
    })),
  ];
}

/** Alertas de cartera desde /tiendas/dashboard/alertas/ (vencidos y en mora no se cruzan). */
export function leerAlertasCartera(data) {
  if (data?.version !== 1) throw new Error("Respuesta incompleta de las alertas.");
  const medida = (m) => ({ creditos: num(m?.creditos), saldo: Math.round(num(m?.saldo)), pct: m?.pct ?? null });
  return {
    vencidos: medida(data.vencidos),
    enMora: { ...medida(data.en_mora), mas30: medida(data.en_mora?.mas_30) },
    cartera: medida(data.cartera),
  };
}

/**
 * Últimos 30 días desde los totales del reporte de Utilidad v2 (resumirReporte): mismas cifras que
 * Reportes → Utilidad. Prestado = créditos no marcados como renovación (incluye históricos sin clasificar).
 */
export function resumenUltimosDias(tot) {
  if (!tot) return null;
  const v = (k) => num(tot[k]);
  const interes = v("interesesCobrados");
  const gastos = v("gastos");
  const perdidas = v("capitalPerdidaDeclarado");
  return {
    cobrado: v("recaudos"), interes, gastos, perdidas, resultado: interes - gastos - perdidas,
    retiros: v("utilidadesRetiradas"), aportes: v("aportes"),
    prestado: v("capitalNuevos") + v("capitalSinClasificar"), renovado: v("capitalRenovado"),
  };
}

/** Variación porcentual frente al período anterior (null si no hay base). */
export function variacionPct(actual, anterior) {
  if (actual === null || actual === undefined || !anterior) return null;
  return ((actual - anterior) / Math.abs(anterior)) * 100;
}

/** Al día / en mora / vencido como % del saldo de la cartera (para la barra de composición). */
export function composicionCartera(cartera) {
  const total = cartera?.cartera?.saldo || 0;
  if (!total) return null;
  const vencido = (cartera.vencidos.saldo / total) * 100;
  const mora = (cartera.enMora.saldo / total) * 100;
  return { alDia: Math.max(0, 100 - vencido - mora), mora, vencido };
}
