"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiArrowDown, FiArrowRight, FiArrowUp, FiTrendingUp } from "react-icons/fi";
import { apiFetch } from "../../utils/api";
import { formatMoney } from "../../utils/format";
import { getAppDateString, shiftAppDate } from "../../utils/datetime";
import { leerRespuestaReporte, resumirReporte } from "../../dashboard/reportes/utilidad/report-model.js";
import { leerRespuestaRentabilidad } from "../../dashboard/reportes/rentabilidad/rentabilidad-model.mjs";
import { resumenUltimosDias, variacionPct } from "./dashboard-model.mjs";

const DIAS = 30;

function Cambio({ actual, anterior }) {
  const v = variacionPct(actual, anterior);
  if (v === null) return null;
  const sube = v >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${sube ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
      {sube ? <FiArrowUp aria-hidden="true" /> : <FiArrowDown aria-hidden="true" />}{Math.abs(v).toFixed(0)}%
      <span className="sr-only"> frente a los 30 días anteriores</span>
    </span>
  );
}

/**
 * Resultado de los últimos 30 días (ventana móvil: nunca queda en cero el día 1 del mes) con las
 * cifras del reporte de Utilidad v2, frente a los 30 días anteriores.
 */
export default function UltimosDias({ tiendaId, zonaHoraria, refreshKey = 0 }) {
  const [estado, setEstado] = useState({ cargando: true, error: "", actual: null, anterior: null });
  const [rentabilidad, setRentabilidad] = useState(null); // del reporte de Rentabilidad (opcional)
  const fin = getAppDateString(0, new Date(), zonaHoraria);
  const inicio = shiftAppDate(fin, -(DIAS - 1));
  const finAnterior = shiftAppDate(inicio, -1);
  const inicioAnterior = shiftAppDate(finAnterior, -(DIAS - 1));

  useEffect(() => {
    if (!tiendaId) return undefined;
    let vigente = true;
    const pedir = async (desde, hasta) => {
      const res = await apiFetch(`/tiendas/reportes/utilidad/${desde}/${hasta}/t/${tiendaId}/?version=2`);
      if (!res.ok) throw new Error("No se pudo calcular el resultado de los últimos 30 días.");
      return resumenUltimosDias(resumirReporte(leerRespuestaReporte(await res.json(), desde, hasta, tiendaId).filas));
    };
    Promise.all([pedir(inicio, fin), pedir(inicioAnterior, finAnterior)])
      .then(([actual, anterior]) => { if (vigente) setEstado({ cargando: false, error: "", actual, anterior }); })
      .catch((err) => { if (vigente) setEstado((e) => ({ ...e, cargando: false, error: err.message })); });
    // Misma cifra que Reportes → Rentabilidad; si falla, la sección se muestra sin ella.
    apiFetch(`/tiendas/reportes/rentabilidad/${fin}/t/${tiendaId}/`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!vigente || !data) return;
        try {
          const r = leerRespuestaRentabilidad(data, fin, tiendaId);
          setRentabilidad({ mensual: r.rentabilidad.mensual, invertido: r.capital.invertido });
        } catch { setRentabilidad(null); }
      })
      .catch(() => {});
    return () => { vigente = false; };
  }, [tiendaId, inicio, fin, inicioAnterior, finAnterior, refreshKey]);

  const { actual: a, anterior: p } = estado;

  return (
    <section aria-labelledby="titulo-30-dias" className="glass rounded-[2rem] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="titulo-30-dias" className="flex items-center gap-2 text-lg font-black text-slate-800 dark:text-white">
            <FiTrendingUp className="text-indigo-500" aria-hidden="true" />Últimos 30 días
          </h2>
          <p className="text-xs text-slate-400">Con el mismo cálculo del reporte de Utilidad · flechas frente a los 30 días anteriores</p>
        </div>
        <Link href="/dashboard/reportes/rentabilidad" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          Ver rentabilidad <FiArrowRight aria-hidden="true" />
        </Link>
      </div>

      {estado.error && !a ? (
        <p role="alert" className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-700 dark:bg-amber-900/20 dark:text-amber-300">{estado.error}</p>
      ) : !a ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-busy="true">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/60" />)}
        </div>
      ) : (
        <>
          {rentabilidad?.mensual !== null && rentabilidad?.mensual !== undefined && (
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-2xl bg-indigo-50/70 px-4 py-3 dark:bg-indigo-950/30">
              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Rentabilidad mensual</span>
              <span className={`text-xl font-black tabular-nums ${rentabilidad.mensual < 0 ? "text-rose-600 dark:text-rose-400" : "text-indigo-700 dark:text-indigo-300"}`}>
                {rentabilidad.mensual.toFixed(1).replace(".", ",")}%
              </span>
              <span className="w-full text-[11px] text-slate-500">
                Utilidad de las últimas 4 semanas sobre {formatMoney(rentabilidad.invertido)} invertidos (cartera + caja), igual que el reporte de Rentabilidad.
              </span>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
            {[
              { clave: "cobrado", etiqueta: "Cobrado", tono: "text-slate-800 dark:text-white" },
              { clave: "interes", etiqueta: "Interés cobrado", tono: "text-emerald-600 dark:text-emerald-400" },
              { clave: "gastos", etiqueta: "Gastos", tono: "text-rose-600 dark:text-rose-400" },
              { clave: "resultado", etiqueta: "Resultado", tono: a.resultado < 0 ? "text-rose-600 dark:text-rose-400" : "text-indigo-600 dark:text-indigo-400" },
            ].map((m) => (
              <div key={m.clave} className="min-w-0 rounded-2xl border border-slate-100 bg-white/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{m.etiqueta}</dt>
                <dd className={`mt-1 whitespace-nowrap text-lg font-black tabular-nums sm:text-xl ${m.tono}`}>{formatMoney(a[m.clave])}</dd>
                {m.clave !== "gastos" && <dd><Cambio actual={a[m.clave]} anterior={p?.[m.clave]} /></dd>}
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Resultado = interés cobrado − gastos{a.perdidas ? ` − capital perdido (${formatMoney(a.perdidas)})` : ""}.
            {" "}Prestado en créditos nuevos: {formatMoney(a.prestado)}{a.renovado ? ` · renovado ${formatMoney(a.renovado)}` : ""}
            {a.retiros ? ` · retiros ${formatMoney(a.retiros)}` : ""}.
          </p>
        </>
      )}
    </section>
  );
}
