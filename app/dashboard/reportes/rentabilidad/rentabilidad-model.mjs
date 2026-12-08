// Reporte de rentabilidad: lee /tiendas/reportes/rentabilidad/<fecha>/t/<id>/ (backend
// Tiendas/reporte_rentabilidad.py, mismo cálculo que el reporte de utilidad: capital primero).
import { parseMoney } from "../../../utils/format.js";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
/** Largo de la serie semanal que acepta el backend (?semanas=). */
export const SEMANAS = [8, 12, 26];
export const leerSemanas = (valor) => (SEMANAS.includes(Number(valor)) ? Number(valor) : 8);
const DINERO_PERIODO = ["cobrado", "interes_cobrado", "capital_recuperado", "gastos_operacion", "gastos_extraordinarios",
  "ajustes_caja_como_gasto", "perdidas_declaradas", "utilidad_operativa", "utilidad_neta", "retiros", "aportes",
  "prestado_nuevo", "flujo_caja"];

// Filas de la comparación 4 semanas anteriores vs últimas 4. "invertir": subir es malo; "neutro": sin juicio.
export const FILAS = [
  { clave: "interes_cobrado", etiqueta: "Intereses cobrados" },
  { clave: "gastos_operacion", etiqueta: "Gastos de operación", invertir: true },
  { clave: "utilidad_operativa", etiqueta: "Utilidad operativa", destacado: true },
  { clave: "gastos_extraordinarios", etiqueta: "Gastos extraordinarios", invertir: true },
  { clave: "perdidas_declaradas", etiqueta: "Capital declarado en pérdida", invertir: true },
  { clave: "utilidad_neta", etiqueta: "Utilidad neta", destacado: true },
  { clave: "retiros", etiqueta: "Retiros", neutro: true },
  { clave: "aportes", etiqueta: "Aportes", neutro: true },
  { clave: "prestado_nuevo", etiqueta: "Prestado en créditos nuevos", neutro: true },
  { clave: "cobrado", etiqueta: "Cobrado (capital + interés)", neutro: true },
  { clave: "flujo_caja", etiqueta: "Flujo de caja", neutro: true },
  { clave: "creditos_nuevos", etiqueta: "Créditos nuevos", neutro: true, dinero: false },
  { clave: "renovaciones", etiqueta: "Renovaciones", neutro: true, dinero: false },
];

const numeroONull = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

function periodo(p) {
  const r = {};
  for (const campo of DINERO_PERIODO) r[campo] = parseMoney(p?.[campo]);
  r.creditos_nuevos = Number(p?.creditos_nuevos) || 0;
  r.renovaciones = Number(p?.renovaciones) || 0;
  r.margen_pct = numeroONull(p?.margen_pct);
  return r;
}

/** Cuadre de caja de las últimas 4 semanas (bitácora de caja). null si el backend no lo envía. */
function leerCaja(c) {
  if (!c || !FECHA.test(c.desde || "") || !FECHA.test(c.hasta || "")) return null;
  if (c.sin_historial) return { desde: c.desde, hasta: c.hasta, sinHistorial: true };
  const o = c.ociosa || {};
  return {
    desde: c.desde, hasta: c.hasta, sinHistorial: false,
    historialDesde: FECHA.test(c.historial_desde || "") ? c.historial_desde : null, parcial: Boolean(c.parcial),
    inicial: parseMoney(c.inicial), final: parseMoney(c.final), variacion: parseMoney(c.variacion),
    cobrado: parseMoney(c.entradas?.cobrado), aportes: parseMoney(c.entradas?.aportes),
    prestado: parseMoney(c.salidas?.prestado), gastos: parseMoney(c.salidas?.gastos), retiros: parseMoney(c.salidas?.retiros),
    ajustes: parseMoney(c.ajustes),
    correcciones: { movimientos: Number(c.correcciones?.movimientos) || 0, neto: parseMoney(c.correcciones?.neto) },
    cuadra: c.cuadra === true, diferencia: parseMoney(c.diferencia),
    ociosa: {
      diasDeCobro: Number(o.dias_de_cobro) || 0, cobroDiario: numeroONull(o.cobro_diario_promedio),
      cajaPromedio: numeroONull(o.caja_promedio_al_cierre),
      diasAlFinal: numeroONull(o.dias_de_cobro_en_caja_al_final), diasPromedio: numeroONull(o.dias_de_cobro_en_caja_promedio),
    },
  };
}

/** Líneas del cuadre en orden: caja inicial, entradas (+), salidas (−) y caja final. */
export function lineasCuadre(caja) {
  const lineas = [
    { clave: "cobrado", etiqueta: "Abonos cobrados", valor: caja.cobrado, signo: 1 },
    { clave: "aportes", etiqueta: "Aportes de capital", valor: caja.aportes, signo: 1 },
    { clave: "prestado", etiqueta: "Créditos nuevos desembolsados", valor: caja.prestado, signo: -1 },
    { clave: "gastos", etiqueta: "Gastos", valor: caja.gastos, signo: -1 },
    { clave: "retiros", etiqueta: "Retiros de utilidad", valor: caja.retiros, signo: -1 },
  ];
  if (caja.ajustes) lineas.push({ clave: "ajustes", etiqueta: "Ajustes de caja", valor: Math.abs(caja.ajustes), signo: Math.sign(caja.ajustes) });
  return lineas;
}

const gasto = (g) => ({ fecha: g?.fecha || "", tipo: g?.tipo || "Sin categoría", valor: parseMoney(g?.valor),
  comentario: g?.comentario || "", registradoPor: g?.registrado_por || "" });

/** Valida que la respuesta sea de la ruta y la fecha pedidas y la normaliza. */
export function leerRespuestaRentabilidad(data, hasta, tiendaId) {
  const c = data?.contexto;
  if (data?.version !== 1 || !c || c.hasta !== hasta || Number(c.tiendaId) !== Number(tiendaId)
    || !Array.isArray(data.serie) || !data.ultimas_4_semanas || !data.capital) {
    throw new Error("Respuesta incompleta del reporte de rentabilidad.");
  }
  return {
    tiendaId: Number(tiendaId), hasta, desde: c.desde, hoy: c.hoy, semanas: leerSemanas(c.semanas),
    actual: periodo(data.ultimas_4_semanas),
    anterior: periodo(data.cuatro_semanas_anteriores),
    // De la semana más antigua a la más reciente, para dibujarla de izquierda a derecha.
    serie: data.serie.filter((s) => FECHA.test(s?.hasta || "")).map((s) => ({
      hasta: s.hasta, interes: parseMoney(s.interes_cobrado), gastos: parseMoney(s.gastos_operacion),
      extraordinarios: parseMoney(s.gastos_extraordinarios), utilidad: parseMoney(s.utilidad_operativa),
      // Capital en la calle al cierre de la semana (null en respuestas anteriores al campo).
      capital: s.capital_en_cartera === undefined || s.capital_en_cartera === null ? null : parseMoney(s.capital_en_cartera),
    })).sort((a, b) => a.hasta.localeCompare(b.hasta)),
    capital: {
      enCartera: parseMoney(data.capital.en_cartera), caja: parseMoney(data.capital.caja),
      invertido: parseMoney(data.capital.invertido), haceCuatroSemanas: parseMoney(data.capital.en_cartera_hace_4_semanas),
      cambioPct: numeroONull(data.capital.cambio_cartera_pct),
    },
    rentabilidad: { mensual: numeroONull(data.rentabilidad?.mensual_pct), neta: numeroONull(data.rentabilidad?.neta_mensual_pct) },
    riesgo: {
      capitalEnRiesgo: parseMoney(data.riesgo?.capital_en_riesgo),
      capitalEnPosiblePerdida: parseMoney(data.riesgo?.capital_en_posible_perdida),
      creditosEnPosiblePerdida: Number(data.riesgo?.creditos_en_posible_perdida) || 0,
    },
    extraordinarios: (data.gastos_extraordinarios || []).map(gasto),
    ajustesCaja: (data.ajustes_caja_como_gasto || []).map(gasto),
    gastosPorTipo: (data.gastos_operacion_por_tipo || []).map((g) => ({ tipo: g.tipo || "Sin categoría", valor: parseMoney(g.valor) })),
    caja: leerCaja(data.caja),
  };
}

/** Capital en la calle de la primera a la última semana de la serie (null sin datos). */
export function tendenciaCapital(serie) {
  const conCapital = serie.filter((s) => s.capital !== null);
  if (conCapital.length < 2) return null;
  const inicio = conCapital[0], fin = conCapital[conCapital.length - 1];
  return { desde: inicio.hasta, hasta: fin.hasta, inicio: inicio.capital, fin: fin.capital, cambioPct: variacion(fin.capital, inicio.capital) };
}

export function variacion(actual, anterior) {
  if (actual === null || anterior === null) return null;
  if (anterior === 0) return actual === 0 ? 0 : null;
  return ((actual - anterior) / Math.abs(anterior)) * 100;
}

/** Retiros de las últimas 4 semanas por encima de la utilidad operativa (null si no pasa). */
export function retirosSobreUtilidad(actual) {
  return actual.retiros > 0 && actual.retiros > Math.max(actual.utilidad_operativa, 0)
    ? actual.retiros - Math.max(actual.utilidad_operativa, 0) : null;
}

function escaparCsv(valor) {
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

export function crearCsvRentabilidad(reporte, nombreRuta) {
  const filas = [["Ruta", nombreRuta], ["Período", `${reporte.desde} a ${reporte.hasta}`], [],
    ["Métrica", "4 semanas anteriores", "Últimas 4 semanas", "Variación %"]];
  for (const f of FILAS) {
    const v = variacion(reporte.actual[f.clave], reporte.anterior[f.clave]);
    filas.push([f.etiqueta, reporte.anterior[f.clave], reporte.actual[f.clave], v === null ? "" : v.toFixed(1)]);
  }
  filas.push([], ["Rentabilidad mensual % (utilidad operativa / capital invertido)", reporte.rentabilidad.mensual ?? ""],
    ["Rentabilidad neta mensual %", reporte.rentabilidad.neta ?? ""],
    ["Capital en cartera", reporte.capital.enCartera], ["Caja", reporte.capital.caja],
    ["Capital invertido", reporte.capital.invertido], ["Cambio del capital en cartera en 4 semanas %", reporte.capital.cambioPct ?? ""],
    [], ["Semana hasta", "Intereses cobrados", "Gastos de operación", "Gastos extraordinarios", "Utilidad operativa", "Capital en la calle al cierre"]);
  for (const s of reporte.serie) filas.push([s.hasta, s.interes, s.gastos, s.extraordinarios, s.utilidad, s.capital ?? ""]);
  const caja = reporte.caja;
  if (caja && !caja.sinHistorial) {
    filas.push([], ["Cuadre de caja", `${caja.desde} a ${caja.hasta}`], ["Caja al inicio", caja.inicial]);
    for (const l of lineasCuadre(caja)) filas.push([l.etiqueta, l.signo * l.valor]);
    filas.push(["Caja al final", caja.final], ["Cuadra con el registro de caja", caja.cuadra ? "Sí" : `No (diferencia ${caja.diferencia})`],
      ["Correcciones y reversas incluidas", caja.correcciones.movimientos, caja.correcciones.neto],
      ["Cobro promedio por día de cobro", caja.ociosa.cobroDiario ?? ""], ["Caja promedio al cierre del día", caja.ociosa.cajaPromedio ?? ""],
      ["Días de cobro en caja al final", caja.ociosa.diasAlFinal ?? ""], ["Días de cobro en caja en promedio", caja.ociosa.diasPromedio ?? ""]);
  }
  if (reporte.extraordinarios.length) {
    filas.push([], ["Gastos extraordinarios (últimas 4 semanas)", "Tipo", "Valor", "Comentario"]);
    for (const g of reporte.extraordinarios) filas.push([g.fecha, g.tipo, g.valor, g.comentario]);
  }
  return "﻿" + filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
