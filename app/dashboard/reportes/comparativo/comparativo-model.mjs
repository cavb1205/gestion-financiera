// Comparativo mensual con el mismo cálculo del reporte de utilidad (v2): interés
// reconocido después de recuperar el capital de cada préstamo, gastos por fecha y
// pérdidas por fecha de declaración. Así un mes muestra la misma cifra aquí y allá.
import { leerRespuestaReporte, porcentaje, resumirReporte } from "../utilidad/report-model.js";

export const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

// clave, etiqueta y cómo leer la variación: "invertir" = subir es malo; "neutro" = sin juicio.
export const METRICAS = [
  { clave: "interesesCobrados", etiqueta: "Intereses cobrados" },
  { clave: "gastos", etiqueta: "Gastos registrados", invertir: true },
  { clave: "resultadoCobrado", etiqueta: "Resultado cobrado", destacado: true },
  { clave: "perdidasDeclaradas", etiqueta: "Capital declarado en pérdida", invertir: true },
  { clave: "resultadoTrasPerdidas", etiqueta: "Resultado después de pérdidas declaradas", destacado: true },
  { clave: "retiros", etiqueta: "Retiros registrados", neutro: true },
  { clave: "capitalColocado", etiqueta: "Capital colocado (incluye renovaciones)", neutro: true },
  { clave: "capitalNuevos", etiqueta: "Capital de créditos nuevos", neutro: true },
  { clave: "capitalRenovado", etiqueta: "Capital renovado (sin desembolso nuevo)", neutro: true },
  { clave: "capitalSinClasificar", etiqueta: "Capital sin clasificación comprobable", neutro: true, opcional: true },
  { clave: "recaudos", etiqueta: "Recaudos registrados" },
  { clave: "capitalRecuperado", etiqueta: "Capital recuperado", neutro: true },
  { clave: "aportes", etiqueta: "Aportes de capital", neutro: true },
  { clave: "cantidadVentas", etiqueta: "Préstamos registrados", neutro: true, dinero: false },
];

const CAMPOS = {
  interesesCobrados: "interesesCobrados", gastos: "gastos", resultadoCobrado: "utilidadCobrada",
  perdidasDeclaradas: "capitalPerdidaDeclarado", retiros: "utilidadesRetiradas",
  capitalColocado: "totalVendido", capitalNuevos: "capitalNuevos", capitalRenovado: "capitalRenovado",
  capitalSinClasificar: "capitalSinClasificar", recaudos: "recaudos", capitalRecuperado: "capitalRecuperado",
  aportes: "aportes", cantidadVentas: "cantidadVentas", declaracionesPorRevisar: "declaracionesPorRevisar",
};

export const etiquetaMes = ({ year, month }) => `${MESES[month]} ${year}`;

/** Rango del mes; si es el mes en curso termina hoy (el reporte no acepta fechas futuras). */
export function rangoMes({ year, month }, hoy) {
  const mm = String(month + 1).padStart(2, "0");
  const ultimo = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const inicio = `${year}-${mm}-01`;
  const finMes = `${year}-${mm}-${String(ultimo).padStart(2, "0")}`;
  return { inicio, fin: finMes > hoy ? hoy : finMes, futuro: inicio > hoy, enCurso: inicio <= hoy && finMes > hoy };
}

/** Totales de un mes a partir de la respuesta v2 del reporte de utilidad. */
export function resumirMes(data, rango, tiendaId) {
  const { filas } = leerRespuestaReporte(data, rango.inicio, rango.fin, tiendaId);
  const totales = resumirReporte(filas);
  const mes = {};
  for (const [clave, campo] of Object.entries(CAMPOS)) {
    const valor = filas.length === 0 ? 0 : totales[campo];
    if (valor === null) throw new Error("Respuesta incompleta del reporte.");
    mes[clave] = valor;
  }
  mes.resultadoTrasPerdidas = mes.resultadoCobrado - mes.perdidasDeclaradas;
  mes.margen = porcentaje(mes.resultadoCobrado, mes.interesesCobrados);
  mes.categorias = filas.length === 0 ? {} : { ...(totales.categoriasGastos || {}) };
  return mes;
}

export function calcVariacion(actual, anterior) {
  if (actual === null || anterior === null) return null;
  if (anterior === 0) return actual === 0 ? 0 : null;
  return ((actual - anterior) / Math.abs(anterior)) * 100;
}

export function diferenciaMargen(actual, anterior) {
  return actual === null || anterior === null ? null : actual - anterior;
}

/** Métricas a mostrar: las opcionales solo si alguno de los dos meses tiene valor. */
export function metricasVisibles(anterior, actual) {
  return METRICAS.filter((m) => !m.opcional || anterior[m.clave] !== 0 || actual[m.clave] !== 0);
}

function escaparCsv(valor) {
  // Los nombres de categoría los escribe el usuario: evitar fórmulas en hojas de cálculo.
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

const variacionCsv = (valor) => (valor === null ? "N/D" : `${valor.toFixed(1)}%`);

export function crearCsvComparativo({ mesA, mesB, anterior, actual }) {
  const filas = [["Métrica", etiquetaMes(mesA), etiquetaMes(mesB), "Diferencia", "Variación"]];
  for (const m of metricasVisibles(anterior, actual)) {
    const ant = anterior[m.clave], act = actual[m.clave];
    filas.push([m.etiqueta, ant, act, act - ant, variacionCsv(calcVariacion(act, ant))]);
  }
  const margen = (v) => (v === null ? "N/D" : `${v.toFixed(1)}%`);
  const dif = diferenciaMargen(actual.margen, anterior.margen);
  filas.push(["Margen (resultado cobrado / intereses cobrados)", margen(anterior.margen), margen(actual.margen),
    dif === null ? "N/D" : `${dif.toFixed(1)} pp`, "N/D"]);
  const categorias = [...new Set([...Object.keys(anterior.categorias), ...Object.keys(actual.categorias)])].sort();
  for (const nombre of categorias) {
    const ant = anterior.categorias[nombre] || 0, act = actual.categorias[nombre] || 0;
    filas.push([`Gasto: ${nombre}`, ant, act, act - ant, variacionCsv(calcVariacion(act, ant))]);
  }
  filas.push(["Nota", "Mismo cálculo que el reporte de utilidad. Las pérdidas se cuentan por fecha de declaración (capital no recuperado, sin netear recuperaciones). El resultado no es caja disponible.", "", "", ""]);
  return "﻿" + filas.map((fila) => fila.map(escaparCsv).join(",")).join("\n");
}
