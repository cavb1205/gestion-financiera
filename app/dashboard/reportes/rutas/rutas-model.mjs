// Todas mis rutas: lee /tiendas/reportes/mis-rutas/ (backend Tiendas/vista_rutas.py). Una fila por ruta con
// los mismos cálculos de Reportes → Rentabilidad. Cada ruta va en su propia moneda: nunca se suman entre rutas.
import { parseMoney } from "../../../utils/format.js";
import { variacion } from "../rentabilidad/rentabilidad-model.mjs";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Avisos del backend en palabras simples. "grave" va en rojo; el resto en ámbar.
export const AVISOS = {
  pierde: { texto: "Perdió plata en las últimas 4 semanas", grave: true },
  retira_mas: { texto: "Se retira más de lo que gana", grave: true },
  caja_negativa: { texto: "Caja en negativo: revisa si falta registrar un aporte", grave: true },
  se_achica: { texto: "Tiene menos plata prestada que hace 4 semanas", grave: false },
  presta_poco: { texto: "Está prestando mucho menos que antes", grave: false },
  caja_quieta: { texto: "Mucha plata quieta en caja", grave: false },
  atraso_sube: { texto: "Sube la cartera con atraso", grave: false },
};
const ORDEN_AVISOS = Object.keys(AVISOS);

const numeroONull = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const dineroONull = (v) => (v === null || v === undefined ? null : parseMoney(v));

function leerFila(f) {
  const c = f.capital || {};
  const avisos = (Array.isArray(f.avisos) ? f.avisos : []).filter((a) => AVISOS[a])
    .sort((a, b) => ORDEN_AVISOS.indexOf(a) - ORDEN_AVISOS.indexOf(b));
  const utilidad4 = parseMoney(f.utilidad_4), utilidad4Anterior = parseMoney(f.utilidad_4_anterior);
  return {
    id: Number(f.id), nombre: String(f.nombre || `Ruta ${f.id}`), hasta: f.hasta,
    rentabilidad: numeroONull(f.rentabilidad_mensual_pct), rentabilidadNeta: numeroONull(f.rentabilidad_neta_pct),
    utilidad4, utilidad4Anterior, cambioUtilidad: variacion(utilidad4, utilidad4Anterior),
    interes4: parseMoney(f.interes_4), gastos4: parseMoney(f.gastos_4),
    retiros8: parseMoney(f.retiros_8), utilidad8: parseMoney(f.utilidad_8),
    retirosSobreUtilidad: numeroONull(f.retiros_sobre_utilidad_pct),
    prestado4: parseMoney(f.prestado_4), prestado4Anterior: parseMoney(f.prestado_4_anterior),
    capital: {
      hoy: parseMoney(c.hoy), hace4: parseMoney(c.hace_4), hace12: parseMoney(c.hace_12),
      cambio4: numeroONull(c.cambio_4_pct), cambio12: numeroONull(c.cambio_12_pct),
    },
    caja: dineroONull(f.caja), cajaDias: numeroONull(f.caja_dias_de_cobro),
    conAtraso: numeroONull(f.con_atraso_pct), conAtrasoHace4: numeroONull(f.con_atraso_pct_hace_4),
    avisos, graves: avisos.filter((a) => AVISOS[a].grave).length,
  };
}

export function leerMisRutas(data) {
  if (data?.version !== 1 || !Array.isArray(data.rutas)) throw new Error("Respuesta incompleta de Todas mis rutas.");
  return data.rutas.filter((f) => f && Number.isFinite(Number(f.id)) && FECHA.test(f.hasta || "")).map(leerFila);
}

export const ORDENES = [
  { clave: "avisos", etiqueta: "Las que piden atención primero" },
  { clave: "rentabilidad", etiqueta: "Menor rentabilidad primero" },
  { clave: "nombre", etiqueta: "Por nombre" },
];

const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" });

export function ordenarRutas(rutas, orden) {
  const copia = [...rutas];
  if (orden === "nombre") return copia.sort(porNombre);
  if (orden === "rentabilidad") {
    // Sin dato (ruta sin capital) al final.
    return copia.sort((a, b) => (a.rentabilidad ?? Infinity) - (b.rentabilidad ?? Infinity) || porNombre(a, b));
  }
  return copia.sort((a, b) => b.graves - a.graves || b.avisos.length - a.avisos.length || porNombre(a, b));
}

/** Conteos para el encabezado: sin sumar dinero entre rutas. */
export function resumenRutas(rutas) {
  return {
    total: rutas.length,
    conAvisos: rutas.filter((r) => r.avisos.length).length,
    conAvisosGraves: rutas.filter((r) => r.graves).length,
    perdiendo: rutas.filter((r) => r.utilidad4 < 0).length,
  };
}
