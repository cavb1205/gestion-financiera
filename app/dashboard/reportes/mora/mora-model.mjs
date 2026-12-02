// Evolución de la mora: lee /tiendas/reportes/mora/<fecha>/t/<id>/?semanas=N (backend
// Tiendas/reporte_mora.py, versión 2). Cada foto es la cartera al cierre de una fecha, una por
// semana, con la clasificación única de la app (la misma del dashboard, Cartera y Cosechas).
import { parseMoney } from "../../../utils/format.js";

export const OPCIONES_SEMANAS = [8, 12, 26];
// Orden de la barra: de lo sano a lo más grave. Mismos nombres y colores que el dashboard.
export const GRUPOS = [
  { clave: "al_dia", etiqueta: "Al día", color: "bg-emerald-500" },
  { clave: "atrasado", etiqueta: "Van atrasados", color: "bg-amber-400" },
  { clave: "dejo_de_pagar", etiqueta: "Dejaron de pagar", color: "bg-orange-500" },
  { clave: "vencido", etiqueta: "Fecha final pasada", color: "bg-rose-600" },
];
const CON_ATRASO = ["atrasado", "dejo_de_pagar", "vencido"];

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const pct = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
const medida = (m) => ({ creditos: Number(m?.creditos) || 0, saldo: parseMoney(m?.saldo), pct: pct(m?.pct) });

/** Valida que la respuesta sea de la ruta y la fecha pedidas; fotos de la más antigua a la más reciente. */
export function leerRespuestaMora(data, hasta, tiendaId) {
  const c = data?.contexto;
  if (data?.version !== 2 || !c || c.hasta !== hasta || Number(c.tiendaId) !== Number(tiendaId) || !Array.isArray(data.fotos)) {
    throw new Error("Respuesta incompleta del reporte de mora.");
  }
  const fotos = data.fotos.filter((f) => FECHA.test(f?.fecha || "") && f.grupos).map((f) => {
    const grupos = Object.fromEntries(GRUPOS.map((g) => [g.clave, medida(f.grupos[g.clave])]));
    const conSaldo = CON_ATRASO.reduce((s, k) => s + grupos[k].saldo, 0);
    const cartera = medida(f.cartera);
    return {
      fecha: f.fecha, cartera, grupos, mas30: medida(f.mas_30_sin_abonar),
      conAtraso: {
        creditos: CON_ATRASO.reduce((s, k) => s + grupos[k].creditos, 0), saldo: conSaldo,
        pct: cartera.saldo ? Math.round((conSaldo / cartera.saldo) * 1000) / 10 : null,
      },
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
  return actual === null || actual === undefined || anterior === null || anterior === undefined ? null : actual - anterior;
}

function escaparCsv(valor) {
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

export function crearCsvMora(reporte, nombreRuta) {
  const filas = [["Ruta", "Fecha", "Cartera (saldo)", "Créditos activos", "% con atraso",
    ...GRUPOS.flatMap((g) => [`${g.etiqueta} (saldo)`, `${g.etiqueta} (créditos)`]),
    "Más de 30 días sin abonar (saldo)", "% más de 30 días sin abonar"]];
  for (const f of reporte.fotos) {
    filas.push([nombreRuta, f.fecha, f.cartera.saldo, f.cartera.creditos, f.conAtraso.pct ?? "",
      ...GRUPOS.flatMap((g) => [f.grupos[g.clave].saldo, f.grupos[g.clave].creditos]),
      f.mas30.saldo, f.mas30.pct ?? ""]);
  }
  return "﻿" + filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
