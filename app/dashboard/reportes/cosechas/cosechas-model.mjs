// Cosechas: lee /tiendas/reportes/cosechas/t/<id>/?meses=N (backend Tiendas/reporte_cosechas.py).
// Cada cosecha son los créditos desembolsados en un mes y qué pasó, a hoy, con su capital.
import { parseMoney } from "../../../utils/format.js";
import { MESES } from "../comparativo/comparativo-model.mjs";

export const OPCIONES_MESES = [6, 12, 24];
export const GRUPOS = [
  { clave: "total", etiqueta: "Todos" },
  { clave: "nuevos", etiqueta: "Dinero nuevo" },
  { clave: "renovaciones", etiqueta: "Renovaciones" },
];
// Partes en que se reparte el capital de cada cosecha (suman el 100 %).
export const PARTES = [
  { clave: "recuperado", etiqueta: "Recuperado", color: "bg-emerald-500" },
  { clave: "renovado", etiqueta: "Renovado", color: "bg-sky-400" },
  { clave: "alDia", etiqueta: "Por cobrar al día", color: "bg-slate-300 dark:bg-slate-600" },
  // Lo pendiente con atraso: mismos grupos y colores que el dashboard, Cartera y Evolución de la mora.
  { clave: "atrasado", etiqueta: "Van atrasados", color: "bg-amber-400" },
  { clave: "dejoDePagar", etiqueta: "Dejaron de pagar", color: "bg-orange-500" },
  { clave: "vencido", etiqueta: "Fecha final pasada", color: "bg-rose-500" },
  { clave: "perdido", etiqueta: "Perdido", color: "bg-rose-800" },
];

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const DINERO = {
  capital: "capital", interesPactado: "interes_pactado", cobrado: "cobrado", interesCobrado: "interes_cobrado",
  recuperado: "capital_recuperado", renovado: "capital_renovado", perdidoDeclarado: "capital_perdido",
  otrosCerrados: "capital_otros_cerrados", alDia: "capital_al_dia", atrasado: "capital_atrasado",
  dejoDePagar: "capital_dejo_de_pagar",
  vencido: "capital_vencido", saldoActivo: "saldo_activo", resultado: "resultado",
};
const CONTEOS = ["creditos", "pagados", "renovados", "perdidos", "activos"];

export const etiquetaMes = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
const pct = (parte, total) => (total ? (parte / total) * 100 : null);

function completar(g) {
  const perdido = g.perdidoDeclarado + g.otrosCerrados;
  // Con atraso = lo pendiente que no va al día (van atrasados + dejaron de pagar + fecha final pasada).
  const conAtraso = g.atrasado + g.dejoDePagar + g.vencido;
  const pendiente = conAtraso + g.alDia;
  return {
    ...g, perdido, conAtraso, pendiente,
    pct: {
      recuperado: pct(g.recuperado, g.capital), renovado: pct(g.renovado, g.capital),
      alDia: pct(g.alDia, g.capital), atrasado: pct(g.atrasado, g.capital), dejoDePagar: pct(g.dejoDePagar, g.capital),
      vencido: pct(g.vencido, g.capital), perdido: pct(perdido, g.capital), conAtraso: pct(conAtraso, g.capital),
      pendiente: pct(pendiente, g.capital),
      resultado: pct(g.resultado, g.capital), interesCobrado: pct(g.interesCobrado, g.interesPactado),
    },
  };
}

function leerGrupo(g) {
  const base = Object.fromEntries(Object.entries(DINERO).map(([k, campo]) => [k, parseMoney(g?.[campo])]));
  for (const c of CONTEOS) base[c] = Number(g?.[c]) || 0;
  return completar(base);
}

/** Valida que la respuesta sea de la ruta pedida; cosechas de la más reciente a la más antigua. */
export function leerRespuestaCosechas(data, tiendaId) {
  const c = data?.contexto;
  if (data?.version !== 2 || !c || Number(c.tiendaId) !== Number(tiendaId) || !Array.isArray(data.cosechas)) {
    throw new Error("Respuesta incompleta del reporte de cosechas.");
  }
  const cosechas = data.cosechas.filter((x) => MES.test(x?.mes || "")).map((x) => ({
    mes: x.mes, enCurso: Boolean(x.en_curso),
    grupos: Object.fromEntries(GRUPOS.map(({ clave }) => [clave, leerGrupo(x[clave])])),
  })).sort((a, b) => b.mes.localeCompare(a.mes));
  if (!cosechas.length) throw new Error("Respuesta incompleta del reporte de cosechas.");
  return { tiendaId: Number(tiendaId), hoy: c.hoy, meses: cosechas.length, cosechas };
}

/** Suma todas las cosechas del período para un grupo (nuevos, renovaciones o total). */
export function resumirPeriodo(reporte, grupo) {
  const suma = Object.fromEntries([...Object.keys(DINERO), ...CONTEOS].map((k) => [k, 0]));
  for (const c of reporte.cosechas) {
    const g = c.grupos[grupo];
    for (const k of Object.keys(suma)) suma[k] += g[k];
  }
  return completar(suma);
}

function escaparCsv(valor) {
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

const redondo = (v) => (v === null ? "" : Math.round(v * 10) / 10);

export function crearCsvCosechas(reporte, grupo, nombreRuta) {
  const etiquetaGrupo = GRUPOS.find((g) => g.clave === grupo)?.etiqueta || grupo;
  const filas = [["Ruta", "Créditos", "Mes de origen", "N.º de créditos", "Capital prestado", "Recuperado", "% recuperado",
    "Renovado", "Por cobrar al día", "Van atrasados", "Dejaron de pagar", "Fecha final pasada", "Perdido", "% perdido",
    "Interés cobrado", "Resultado", "% resultado"]];
  for (const c of reporte.cosechas) {
    const g = c.grupos[grupo];
    filas.push([nombreRuta, etiquetaGrupo, c.mes, g.creditos, g.capital, g.recuperado, redondo(g.pct.recuperado),
      g.renovado, g.alDia, g.atrasado, g.dejoDePagar, g.vencido, g.perdido, redondo(g.pct.perdido), g.interesCobrado, g.resultado,
      redondo(g.pct.resultado)]);
  }
  return "﻿" + filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
