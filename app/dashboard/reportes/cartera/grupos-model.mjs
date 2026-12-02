// Reporte de Cartera con la clasificación única de la app (backend Tiendas/clasificacion_cartera.py,
// vía GET /tiendas/dashboard/alertas/t/<id>/ → `grupos`): los mismos grupos y frases del dashboard.
import { createTextMatcher } from "../../../utils/text.js";
import { fraseCredito } from "../../../components/dashboard/dashboard-model.mjs";

// Orden y nombres: igual que "Atención" del dashboard; "Al día" completa la cartera.
export const GRUPOS_CARTERA = [
  { clave: "vencidos", etiqueta: "Fecha final pasada", color: "bg-rose-600", ayuda: "Terminó el plazo del crédito y todavía debe." },
  { clave: "dejaron_de_pagar", etiqueta: "Dejaron de pagar", color: "bg-orange-500",
    ayuda: "Varios días de cobro seguidos sin abonar: 3 o más en diarios, 9 en semanales y 35 en mensuales. Los domingos no cuentan." },
  { clave: "atrasados", etiqueta: "Van atrasados", color: "bg-amber-400", ayuda: "Deben 1 cuota o más de lo que les tocaba, pero siguen abonando." },
  { clave: "al_dia", etiqueta: "Al día", color: "bg-emerald-500", ayuda: "No deben cuotas atrasadas." },
];

/** Totales de la cartera y del grupo "con atraso" (todo lo que no va al día). */
export function resumenCartera(grupos) {
  const claves = GRUPOS_CARTERA.map((g) => g.clave);
  const saldo = claves.reduce((s, k) => s + grupos[k].saldo, 0);
  const capital = claves.reduce((s, k) => s + grupos[k].items.reduce((t, i) => t + i.capital_pendiente, 0), 0);
  const conAtraso = ["vencidos", "dejaron_de_pagar", "atrasados"];
  return {
    saldo, capital, creditos: grupos.creditosActivos,
    conAtraso: { creditos: grupos.conSeguimiento, saldo: conAtraso.reduce((s, k) => s + grupos[k].saldo, 0) },
    pct: Object.fromEntries(claves.map((k) => [k, saldo ? (grupos[k].saldo / saldo) * 100 : 0])),
  };
}

/** Créditos de un grupo filtrados por texto (cliente o número de crédito). */
export function filtrarCreditos(grupos, clave, busqueda = "") {
  const coincide = createTextMatcher(busqueda);
  const items = clave === "por_terminar" ? grupos.por_terminar.items : grupos[clave]?.items || [];
  return items.filter((i) => coincide([i.cliente, i.venta_id]));
}

function escaparCsv(valor) {
  const texto = typeof valor === "string" && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor ?? "");
  return `"${texto.replaceAll('"', '""')}"`;
}

/** CSV de toda la cartera: un crédito por fila con su grupo y la misma frase de la pantalla. */
export function crearCsvCartera(grupos, nombreRuta) {
  const filas = [["Ruta", "Grupo", "Crédito", "Cliente", "Saldo", "Capital por recuperar", "Cuotas atrasadas", "Detalle"]];
  for (const g of GRUPOS_CARTERA) {
    for (const i of grupos[g.clave].items) {
      filas.push([nombreRuta, g.etiqueta, i.venta_id, i.cliente, i.saldo, i.capital_pendiente,
        i.cuotas_atrasadas ?? "", fraseCredito(g.clave, i, (v) => String(v))]);
    }
  }
  return "﻿" + filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
