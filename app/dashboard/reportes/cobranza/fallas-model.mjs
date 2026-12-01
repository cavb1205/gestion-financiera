// Fallas del día (pestaña de Cobranza, antes Reportes → Visitas): lee
// /recaudos/list/<fecha>/t/<id>/?vista=lista y resume las visitas de esa jornada.
import { parseMoney } from "../../../utils/format.js";
import { clientSearchValues, createTextMatcher } from "../../../utils/text.js";

export const MOTIVOS = [
  { clave: "Casa o Local Cerrado", color: "bg-slate-500" },
  { clave: "Cliente no Tiene Dinero", color: "bg-rose-500" },
  { clave: "Cliente de Viaje", color: "bg-sky-500" },
  { clave: "Cliente no Aparece", color: "bg-amber-500" },
  { clave: "Cliente Enfermo", color: "bg-violet-500" },
  { clave: "Dirección Errónea", color: "bg-orange-500" },
  { clave: "Otro Motivo", color: "bg-slate-400" },
];
const OTRO = "Otro Motivo";

export const motivoDe = (recaudo) => recaudo?.visita_blanco?.tipo_falla || OTRO;
export const colorMotivo = (motivo) => (MOTIVOS.find((m) => m.clave === motivo) || MOTIVOS.at(-1)).color;
export const ventaDe = (recaudo) => recaudo?.venta?.id || recaudo?.venta || "";
export function nombreCliente(recaudo) {
  const c = recaudo?.venta?.cliente;
  const nombre = `${c?.nombres || ""} ${c?.apellidos || ""}`.trim();
  return nombre || `Venta #${ventaDe(recaudo)}`;
}

/** Resumen de la jornada. Las renovaciones no son visitas: se cuentan aparte. */
export function resumirFallas(recaudos) {
  const lista = Array.isArray(recaudos) ? recaudos : [];
  const renovaciones = lista.filter((r) => r.es_renovacion).length;
  const visitas = lista.filter((r) => !r.es_renovacion);
  const fallidas = visitas.filter((r) => parseMoney(r.valor_recaudo) <= 0);
  const exitosas = visitas.filter((r) => parseMoney(r.valor_recaudo) > 0 && !r.visita_blanco);
  const cobrado = exitosas.reduce((s, r) => s + parseMoney(r.valor_recaudo), 0);
  const conteo = new Map();
  for (const r of fallidas) conteo.set(motivoDe(r), (conteo.get(motivoDe(r)) || 0) + 1);
  const motivos = [...conteo].map(([motivo, cantidad]) => ({
    motivo, cantidad, pct: (cantidad / fallidas.length) * 100, color: colorMotivo(motivo),
  })).sort((a, b) => b.cantidad - a.cantidad || a.motivo.localeCompare(b.motivo));
  return {
    visitas: visitas.length, exitosas: exitosas.length, cobrado, renovaciones, fallidas,
    tasaFallo: visitas.length ? (fallidas.length / visitas.length) * 100 : null,
    promedio: exitosas.length ? Math.round(cobrado / exitosas.length) : 0,
    motivos,
  };
}

export function filtrarFallas(fallidas, motivo, busqueda) {
  const coincide = createTextMatcher(busqueda);
  return fallidas.filter((r) => (motivo === "Todos" || motivoDe(r) === motivo) &&
    coincide([...clientSearchValues(r.venta?.cliente), motivoDe(r), r.visita_blanco?.comentario, ventaDe(r)]));
}

function escaparCsv(valor) {
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

export function crearCsvFallas(fallidas, fecha) {
  const filas = [["Fecha", "Venta", "Cliente", "Motivo", "Comentario"]];
  for (const r of fallidas) {
    filas.push([r.fecha_recaudo || fecha, ventaDe(r), nombreCliente(r), motivoDe(r),
      (r.visita_blanco?.comentario || "").replace(/\r?\n/g, " ")]);
  }
  return "﻿" + filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
