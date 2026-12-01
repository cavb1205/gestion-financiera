// Evolución de la mora: lee /tiendas/reportes/mora/<fecha>/t/<id>/?semanas=N (backend
// Tiendas/reporte_mora.py). Cada foto es la cartera al cierre de una fecha, una por semana.
import { parseMoney } from "../../../utils/format.js";

export const OPCIONES_SEMANAS = [8, 12, 26];
export const TRAMOS = [
  { clave: "hasta_7", etiqueta: "Hasta 7 días", color: "bg-amber-300" },
  { clave: "8_15", etiqueta: "8 a 15 días", color: "bg-amber-500" },
  { clave: "16_30", etiqueta: "16 a 30 días", color: "bg-orange-600" },
  { clave: "31_60", etiqueta: "31 a 60 días", color: "bg-rose-600" },
  { clave: "mas_60", etiqueta: "Más de 60 días", color: "bg-rose-900" },
];

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const pct = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
const medida = (m) => ({ creditos: Number(m?.creditos) || 0, saldo: parseMoney(m?.saldo), pct: pct(m?.pct) });

/** Valida que la respuesta sea de la ruta y la fecha pedidas; fotos de la más antigua a la más reciente. */
export function leerRespuestaMora(data, hasta, tiendaId) {
  const c = data?.contexto;
  if (data?.version !== 1 || !c || c.hasta !== hasta || Number(c.tiendaId) !== Number(tiendaId) || !Array.isArray(data.fotos)) {
    throw new Error("Respuesta incompleta del reporte de mora.");
  }
  const fotos = data.fotos.filter((f) => FECHA.test(f?.fecha || "")).map((f) => {
    const porClave = Object.fromEntries((f.tramos || []).map((t) => [t.clave, medida(t)]));
    return {
      fecha: f.fecha,
      cartera: medida(f.cartera), alDia: medida(f.al_dia), enMora: medida(f.en_mora),
      mas30: medida(f.mas_30), vencidos: medida(f.vencidos),
      tramos: TRAMOS.map((t) => ({ ...t, ...(porClave[t.clave] || { creditos: 0, saldo: 0, pct: null }) })),
    };
  }).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!fotos.length) throw new Error("Respuesta incompleta del reporte de mora.");
  return { tiendaId: Number(tiendaId), hasta, hoy: c.hoy, semanas: fotos.length, fotos };
}

/** La foto más reciente y la de 4 semanas antes (o la más antigua disponible). */
export function resumenMora(reporte) {
  const ultima = reporte.fotos.at(-1);
  const base = reporte.fotos.at(-5) || reporte.fotos[0];
  return { ultima, base: base === ultima ? null : base };
}

/** Diferencia en puntos porcentuales; null si falta alguno. */
export function diferenciaPp(actual, anterior) {
  return actual === null || anterior === null || anterior === undefined ? null : actual - anterior;
}

function escaparCsv(valor) {
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

export function crearCsvMora(reporte, nombreRuta) {
  const filas = [["Ruta", "Fecha", "Cartera (saldo)", "Créditos activos", "En mora (saldo)", "% en mora",
    "Más de 30 días (saldo)", "% más de 30 días", ...TRAMOS.map((t) => `${t.etiqueta} (saldo)`),
    "Vencidos con saldo (créditos)", "Vencidos (saldo)"]];
  for (const f of reporte.fotos) {
    filas.push([nombreRuta, f.fecha, f.cartera.saldo, f.cartera.creditos, f.enMora.saldo, f.enMora.pct ?? "",
      f.mas30.saldo, f.mas30.pct ?? "", ...f.tramos.map((t) => t.saldo), f.vencidos.creditos, f.vencidos.saldo]);
  }
  return "﻿" + filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
