"use client";

import { FiCalendar } from "react-icons/fi";
import { formatDate, formatMoney } from "../../utils/format";
import { cuandoToca, diasEntre } from "../../utils/cronograma.mjs";

const CON_DIA = { weekday: "short", day: "numeric", month: "short", year: "numeric" };

const ESTADO = {
  pagada: ["Pagada", "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"],
  vencida: ["Vencida", "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"],
  hoy: ["Toca hoy", "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"],
  parcial: ["Abono parcial", "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300"],
  pendiente: ["Pendiente", "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"],
};

function Resumen({ cronograma }) {
  const { proxima, siguiente, vencidas, importeVencido } = cronograma;
  if (!proxima) {
    return <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">Todas las cuotas están pagadas.</p>;
  }
  const fecha = formatDate(proxima.fecha, CON_DIA);
  if (proxima.estado === "vencida") {
    return (
      <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
        <p className="font-bold">
          {vencidas === 1 ? "1 cuota vencida" : `${vencidas} cuotas vencidas`} sin pagar: {formatMoney(importeVencido)}
        </p>
        <p className="mt-1">La más antigua es la cuota {proxima.numero}, del {fecha} ({cuandoToca(proxima.dias)}).</p>
        {siguiente && <p className="mt-1">La siguiente cuota es la {siguiente.numero}, el {formatDate(siguiente.fecha, CON_DIA)} ({cuandoToca(diasEntre(cronograma.hoy, siguiente.fecha))}), por {formatMoney(siguiente.pendiente)}.</p>}
      </div>
    );
  }
  if (proxima.estado === "hoy") {
    return (
      <p className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        Hoy le toca la cuota {proxima.numero}: {formatMoney(proxima.pendiente)}{proxima.abonado > 0 ? ` (ya abonó ${formatMoney(proxima.abonado)})` : ""}.
      </p>
    );
  }
  return (
    <p className="rounded-2xl bg-indigo-50 p-4 text-sm text-indigo-900 dark:bg-indigo-950/30 dark:text-indigo-200">
      <span className="font-bold">Próxima cuota: la {proxima.numero}, el {fecha}</span> ({cuandoToca(proxima.dias)}), por {formatMoney(proxima.pendiente)}
      {proxima.abonado > 0 ? `; ya tiene abonados ${formatMoney(proxima.abonado)}` : ""}.
    </p>
  );
}

/** Calendario de un crédito semanal o mensual: cuándo toca cada cuota y cómo va. */
export default function CronogramaCuotas({ cronograma }) {
  if (!cronograma) return null;
  const { cuotas, proxima, pagadas, plazo } = cronograma;
  return (
    <section aria-labelledby="cronograma-titulo" className="glass p-6 md:p-10 rounded-[2rem] md:rounded-[2.5rem] border-white/60 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 md:mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2.5 md:p-3 bg-indigo-500 text-white rounded-xl md:rounded-2xl shadow-lg"><FiCalendar size={20} aria-hidden="true" /></div>
          <h2 id="cronograma-titulo" className="text-base md:text-xl font-black text-slate-800 dark:text-white tracking-tight uppercase">Calendario de cuotas</h2>
        </div>
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{plazo} · {pagadas} de {cuotas.length} pagadas</p>
      </div>

      <Resumen cronograma={cronograma} />

      <ol className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
        {cuotas.map((c) => {
          const [etiqueta, clases] = ESTADO[c.estado];
          const actual = proxima?.numero === c.numero;
          const tarde = c.pagadaEl ? diasEntre(c.fecha, c.pagadaEl) : 0;
          return (
            <li key={c.numero} aria-current={actual ? "step" : undefined}
              className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm ${actual ? "-mx-3 rounded-xl bg-slate-50 px-3 dark:bg-slate-800/60" : ""}`}>
              <span className="w-14 shrink-0 font-black text-slate-400">N° {c.numero}</span>
              <span className="min-w-[9.5rem] flex-1 font-semibold text-slate-800 dark:text-slate-100">{formatDate(c.fecha, CON_DIA)}</span>
              <span className="shrink-0 font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatMoney(c.valor)}</span>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${clases}`}>{etiqueta}</span>
              {c.estado === "pagada" && c.pagadaEl && (
                <span className="basis-full pl-[4.5rem] text-xs text-slate-500 dark:text-slate-400">
                  Completada el {formatDate(c.pagadaEl)}{tarde > 0 ? ` · ${tarde === 1 ? "1 día" : `${tarde} días`} tarde` : ""}
                </span>
              )}
              {c.estado !== "pagada" && c.abonado > 0 && (
                <span className="basis-full pl-[4.5rem] text-xs text-slate-500 dark:text-slate-400">
                  Abonado {formatMoney(c.abonado)} · falta {formatMoney(c.pendiente)}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
