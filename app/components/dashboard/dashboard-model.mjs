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

/**
 * Composición del saldo de la cartera en % (barra del resumen de Cartera). Con los grupos de
 * Atención: al día, van atrasados, dejaron de pagar y vencidos (los mismos de la lista).
 */
export function composicionCartera(cartera, grupos = null) {
  const total = cartera?.cartera?.saldo || 0;
  if (!total) return null;
  const p = (saldo) => (num(saldo) / total) * 100;
  if (grupos) {
    const vencido = p(grupos.vencidos.saldo), dejaron = p(grupos.dejaron_de_pagar.saldo), atrasado = p(grupos.atrasados.saldo);
    return { alDia: Math.max(0, 100 - vencido - dejaron - atrasado), atrasado, dejaron, vencido };
  }
  const vencido = p(cartera.vencidos.saldo);
  const mora = p(cartera.enMora.saldo);
  return { alDia: Math.max(0, 100 - vencido - mora), mora, vencido };
}

// ── Atención: grupos del backend (GET /tiendas/dashboard/alertas/, campo `grupos`) ──
export const GRUPOS_ATENCION = [
  { clave: "vencidos", tono: "rose", titulo: (n) => `${n} ${n === 1 ? "ya pasó su fecha final" : "ya pasaron su fecha final"}`,
    ayuda: "Terminó el plazo del crédito y todavía debe." },
  { clave: "dejaron_de_pagar", tono: "orange", titulo: (n) => `${n} ${n === 1 ? "dejó de pagar" : "dejaron de pagar"}`,
    ayuda: "Varios días de cobro seguidos sin abonar: 3 o más en diarios, 9 en semanales y 35 en mensuales. Los domingos no cuentan." },
  { clave: "atrasados", tono: "amber", titulo: (n) => `${n} ${n === 1 ? "va atrasado" : "van atrasados"}`,
    ayuda: "Siguen abonando, pero menos de lo que les toca." },
  { clave: "por_terminar", tono: "sky", titulo: (n) => `${n} ${n === 1 ? "termina pronto y va al día" : "terminan pronto y van al día"}`,
    ayuda: "Les quedan 3 cuotas o menos y no deben nada atrasado: buen momento para ofrecer renovación." },
];

const lista = (v) => (Array.isArray(v) ? v : []);
const cuotasTexto = (n) => {
  const r = Math.round(num(n) * 10) / 10;
  return `${String(r).replace(".", ",")} ${r === 1 ? "cuota" : "cuotas"}`;
};
const diasTexto = (n) => `${num(n)} ${num(n) === 1 ? "día" : "días"}`;

/** Grupos de Atención normalizados; null si el backend aún no los envía. */
export function leerGruposAtencion(data) {
  const g = data?.grupos;
  if (!g) return null;
  const grupo = (x) => ({
    creditos: num(x?.creditos), saldo: Math.round(num(x?.saldo)),
    sinAbonar: num(x?.sin_abonar), importeAtrasado: Math.round(num(x?.importe_atrasado)),
    items: lista(x?.items).map((i) => ({ ...i, saldo: Math.round(num(i.saldo)), importe_atrasado: Math.round(num(i.importe_atrasado)),
      capital_pendiente: Math.round(num(i.capital_pendiente)), cuota: Math.round(num(i.cuota)) })),
  });
  return {
    creditosActivos: num(g.creditos_activos), conSeguimiento: num(g.con_seguimiento),
    ultimoRegistro: g.ultimo_registro || null, diasSinRegistros: g.dias_sin_registros ?? null,
    vencidos: grupo(g.vencidos), dejaron_de_pagar: grupo(g.dejaron_de_pagar),
    atrasados: grupo(g.atrasados), por_terminar: grupo(g.por_terminar),
    al_dia: grupo(g.al_dia),
  };
}

/** Frase corta y clara para un crédito de un grupo. */
export function fraseCredito(clave, i, formatoDinero = (v) => String(v)) {
  if (clave === "vencidos") {
    const fin = num(i.dias_desde_el_final) === 0 ? "Terminó hoy" : `Terminó hace ${diasTexto(i.dias_desde_el_final)}`;
    return i.sin_abonar ? `${fin} · ${diasTexto(i.dias_sin_abonar)} sin abonar` : `${fin} · sigue abonando`;
  }
  if (clave === "dejaron_de_pagar") {
    return i.sin_primer_abono ? `Nunca ha abonado · ${diasTexto(i.dias_sin_abonar)} desde el préstamo` : `${diasTexto(i.dias_sin_abonar)} sin abonar`;
  }
  if (clave === "atrasados") {
    if (i.sin_primer_abono) return "Todavía no hace su primer abono";
    if (num(i.cuotas_atrasadas) < 1) return "No abonó en su último día de cobro";
    return `Debe ${cuotasTexto(i.cuotas_atrasadas)}${i.importe_atrasado ? ` (${formatoDinero(i.importe_atrasado)})` : ""} · sigue abonando`;
  }
  if (clave === "por_terminar") return `Le ${num(i.cuotas_restantes) === 1 ? "queda" : "quedan"} ${cuotasTexto(i.cuotas_restantes)}`;
  if (clave === "al_dia") {
    const restan = i.cuotas_restantes != null && num(i.cuotas_restantes) <= 3
      ? ` · le ${num(i.cuotas_restantes) === 1 ? "queda" : "quedan"} ${cuotasTexto(i.cuotas_restantes)}` : "";
    return `${num(i.dias_sin_abonar) === 0 ? "Abonó en su último día de cobro" : `${diasTexto(i.dias_sin_abonar)} sin abonar`}${restan}`;
  }
  return "";
}

/** Resumen de una fila de grupo (debajo del título). */
export function detalleGrupo(clave, g, formatoDinero = (v) => String(v)) {
  const deben = `${g.creditos === 1 ? "Debe" : "Deben"} ${formatoDinero(g.saldo)}`;
  if (clave === "vencidos") return g.sinAbonar ? `${deben} · ${g.sinAbonar} sin abonar hace días` : `${deben} · todos siguen abonando`;
  if (clave === "atrasados") return g.importeAtrasado ? `${formatoDinero(g.importeAtrasado)} en cuotas atrasadas · siguen abonando` : "Siguen abonando, pero menos de lo que les toca";
  if (clave === "por_terminar") return `${deben} · buen momento para ofrecer renovación`;
  return deben;
}

// Tipos que la lista "Atención" del dashboard ya muestra como créditos atrasados: no se repiten.
const YA_EN_ATENCION = new Set(["RIESGO_CARTERA", "SIN_PRIMER_ABONO"]);
const NOMBRES_TIPO = {
  VENTA_CON_ALERTAS: ["crédito otorgado con señales para revisar", "créditos otorgados con señales para revisar"],
  INCONSISTENCIA: ["dato inconsistente (por ejemplo, saldo negativo)", "datos inconsistentes (por ejemplo, saldo negativo)"],
  CIERRE_AUSENTE: ["aviso de cierres de caja pendientes", "avisos de cierres de caja pendientes"],
};

/** Revisiones administrativas pendientes de una ruta, sin lo que ya muestra "Atención". */
export function revisionesDeRuta(resumen) {
  if (!resumen?.por_tipo) return null;
  const tipos = Object.entries(resumen.por_tipo).filter(([tipo, n]) => !YA_EN_ATENCION.has(tipo) && n > 0)
    .sort((a, b) => b[1] - a[1]);
  return {
    total: tipos.reduce((s, [, n]) => s + n, 0),
    detalle: tipos.map(([tipo, n]) => `${n} ${(NOMBRES_TIPO[tipo] || ["caso", "casos"])[n === 1 ? 0 : 1]}`).join(" · "),
  };
}
