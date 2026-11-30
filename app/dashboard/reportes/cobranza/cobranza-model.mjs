// Reporte de cobranza: cuotas que había que cobrar contra lo cobrado. Lee la respuesta v2 de
// /tiendas/reportes/cobranza/<inicio>/<fin>/t/<id>/ (backend Tiendas/reporte_cobranza.py):
// el domingo no tiene cuota (un pago ese día queda como adelanto), el cumplimiento es de los
// créditos al día y los vencidos van aparte.
import { parseMoney } from "../../../utils/format.js";

export const MAX_DIAS = 31;
const DINERO = ["esperado", "cobrado_de_cuotas", "pendiente", "recaudo"];
const CONTEOS = ["programados", "con_pago", "adelantados", "sin_pago", "no_visitados"];
const CONTEOS_VENCIDOS = ["programados", "con_pago", "sin_pago", "no_visitados"];
export const ESTADOS = {
  sin_registro: { etiqueta: "No visitado", orden: 0 },
  sin_abono: { etiqueta: "Visitado sin pago", orden: 1 },
  adelantado: { etiqueta: "Cubierto por adelanto", orden: 2 },
  con_abono: { etiqueta: "Pagó", orden: 3 },
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function diasEntre(inicio, fin) {
  const a = Date.parse(`${inicio}T00:00:00Z`), b = Date.parse(`${fin}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.floor((b - a) / 86400000) + 1 : 0;
}

/** Mensaje de error del período, o null si es válido. */
export function validarPeriodo(inicio, fin, hoy) {
  if (!FECHA.test(inicio || "") || !FECHA.test(fin || "")) return "Selecciona las dos fechas.";
  if (inicio > fin) return "La fecha Desde no puede ser posterior a Hasta.";
  if (fin > hoy) return "La fecha Hasta no puede ser posterior a hoy.";
  if (diasEntre(inicio, fin) > MAX_DIAS) return `El período no puede superar ${MAX_DIAS} días.`;
  return null;
}

function numeros(fila) {
  const r = {};
  for (const campo of DINERO) r[campo] = parseMoney(fila?.[campo]);
  for (const campo of CONTEOS) r[campo] = Number(fila?.[campo]) || 0;
  r.cumplimientoPct = fila?.cumplimiento_pct === null || fila?.cumplimiento_pct === undefined
    ? null : Number(fila.cumplimiento_pct);
  r.vencidos = { cobrado: parseMoney(fila?.vencidos?.cobrado) };
  for (const campo of CONTEOS_VENCIDOS) r.vencidos[campo] = Number(fila?.vencidos?.[campo]) || 0;
  return r;
}

/** Valida que la respuesta sea de la ruta y del período pedidos y la normaliza. */
export function leerRespuestaCobranza(data, inicio, fin, tiendaId) {
  const c = data?.contexto;
  if (data?.version !== 2 || !c || c.inicio !== inicio || c.fin !== fin || Number(c.tiendaId) !== Number(tiendaId)
    || !Array.isArray(data.dias) || !data.totales) {
    throw new Error("Respuesta incompleta del reporte de cobranza.");
  }
  return {
    tiendaId: Number(tiendaId), inicio, fin, hoy: c.hoy,
    dias: data.dias.filter((d) => FECHA.test(d?.fecha || ""))
      .map((d) => ({ fecha: d.fecha, enCurso: Boolean(d.en_curso), sinCobro: Boolean(d.sin_cobro), ...numeros(d) })),
    totales: numeros(data.totales),
    creditos: Array.isArray(data.creditos) ? data.creditos.map((x) => ({
      ventaId: x.venta_id, clienteId: x.cliente_id, cliente: x.cliente || "Sin nombre",
      cuota: parseMoney(x.cuota), abonado: parseMoney(x.abonado), pendiente: parseMoney(x.pendiente),
      estado: ESTADOS[x.estado] ? x.estado : "sin_registro", vencido: Boolean(x.vencido),
    })).sort((a, b) => Number(a.vencido) - Number(b.vencido)
      || ESTADOS[a.estado].orden - ESTADOS[b.estado].orden || b.pendiente - a.pendiente) : null,
  };
}

/** Color del cumplimiento: verde ≥ 90, ámbar ≥ 70, rojo por debajo. */
export function nivelCumplimiento(pct) {
  if (pct === null) return "sin_dato";
  return pct >= 90 ? "bueno" : pct >= 70 ? "regular" : "bajo";
}

/** Filtro de la lista de clientes de un día. */
export function filtrarCreditos(creditos, filtro) {
  return (creditos || []).filter((c) => {
    if (filtro === "vencidos") return c.vencido;
    if (c.vencido) return filtro === "todos";
    if (filtro === "pendientes") return c.estado === "sin_registro" || c.estado === "sin_abono";
    return filtro === "todos" || c.estado === filtro;
  });
}

function escaparCsv(valor) {
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

export function crearCsvCobranza(reporte, nombreRuta) {
  const filas = [["Ruta", "Fecha", "Cuotas a cobrar (créditos al día)", "Cobrado de las cuotas", "Cumplimiento %",
    "Pendiente", "Recaudo total", "Clientes programados", "Pagaron", "Cubiertos por adelanto", "Visitados sin pago",
    "No visitados", "Vencidos programados", "Vencidos que pagaron", "Vencidos no visitados", "Cobrado a vencidos"]];
  const fila = (fecha, d) => [nombreRuta, fecha, d.esperado, d.cobrado_de_cuotas,
    d.cumplimientoPct === null ? "" : d.cumplimientoPct, d.pendiente, d.recaudo, d.programados, d.con_pago,
    d.adelantados, d.sin_pago, d.no_visitados, d.vencidos.programados, d.vencidos.con_pago,
    d.vencidos.no_visitados, d.vencidos.cobrado];
  for (const d of [...reporte.dias].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const etiqueta = d.sinCobro ? `${d.fecha} (domingo, sin cobro)` : d.enCurso ? `${d.fecha} (en curso)` : d.fecha;
    filas.push(fila(etiqueta, d));
  }
  filas.push(fila(`Total ${reporte.inicio} a ${reporte.fin}`, reporte.totales));
  return "﻿" + filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
