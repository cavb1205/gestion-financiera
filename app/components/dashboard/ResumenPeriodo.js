"use client";

import { FiBarChart2, FiCalendar } from "react-icons/fi";
import { formatMoney } from "../../utils/format";
import { etiquetaFechaRuta, resumenPeriodo } from "./dashboard-model.mjs";

const TEMAS = {
  mes: { titulo: "Este mes", Icono: FiBarChart2, acento: "text-blue-500", chip: "bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400",
    caja: "bg-blue-50/50 dark:bg-blue-950/20 border-blue-100 dark:border-blue-800/50", etiqueta: "text-blue-700 dark:text-blue-400",
    fecha: { month: "long" } },
  ano: { titulo: "Este año", Icono: FiCalendar, acento: "text-purple-500", chip: "bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400",
    caja: "bg-purple-50/50 dark:bg-purple-950/20 border-purple-100 dark:border-purple-800/50", etiqueta: "text-purple-700 dark:text-purple-400",
    fecha: { year: "numeric" } },
};

/** Resultado del mes o del año: interés cobrado (capital primero) − gastos − capital perdido. */
export default function ResumenPeriodo({ tienda, periodo = "mes" }) {
  const t = tienda?.tienda || {};
  const tema = TEMAS[periodo] || TEMAS.mes;
  const r = resumenPeriodo(t, periodo);
  const etiqueta = etiquetaFechaRuta(t.fecha_operativa, tema.fecha);
  const { Icono } = tema;

  return (
    <div className="glass h-full rounded-[2rem] p-5 sm:p-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-black text-slate-800 dark:text-white">
          <Icono className={tema.acento} aria-hidden="true" />{tema.titulo}
        </h2>
        {etiqueta && <span className={`rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-wide ${tema.chip}`}>{etiqueta}</span>}
      </div>

      <div className="space-y-4">
        <div className={`rounded-2xl border p-4 ${tema.caja}`}>
          <h3 className={`text-xs font-bold uppercase tracking-wider ${tema.etiqueta}`}>Prestado en créditos nuevos</h3>
          <p className="mt-1 whitespace-nowrap text-2xl font-black tabular-nums text-slate-800 dark:text-white md:text-xl xl:text-2xl">{formatMoney(r.prestado)}</p>
          {r.renovado > 0 && <p className="mt-1 text-xs text-slate-500">Además, {formatMoney(r.renovado)} en renovaciones (no sacan plata de la caja).</p>}
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-1 2xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800/50 dark:bg-slate-900/40">
            <dt className="text-[10px] font-bold uppercase text-slate-400">{r.estimado ? "Interés estimado" : "Interés cobrado"}</dt>
            <dd className="mt-1 whitespace-nowrap text-lg md:text-base xl:text-lg font-black tabular-nums text-emerald-600 dark:text-emerald-400">{formatMoney(r.interes)}</dd>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800/50 dark:bg-slate-900/40">
            <dt className="text-[10px] font-bold uppercase text-slate-400">Gastos</dt>
            <dd className="mt-1 whitespace-nowrap text-lg md:text-base xl:text-lg font-black tabular-nums text-rose-600 dark:text-rose-400">{formatMoney(r.gastos)}</dd>
          </div>
          {r.perdidas > 0 && (
            <div className="rounded-2xl sm:col-span-2 md:col-span-1 2xl:col-span-2 border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800/50 dark:bg-slate-900/40">
              <dt className="text-[10px] font-bold uppercase text-slate-400">Capital perdido (declarado)</dt>
              <dd className="mt-1 text-lg font-black tabular-nums text-orange-600 dark:text-orange-400">{formatMoney(r.perdidas)}</dd>
            </div>
          )}
        </dl>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-br from-indigo-50 to-emerald-50 p-4 dark:border-emerald-800/40 dark:from-indigo-950/20 dark:to-emerald-950/20">
          <div className="min-w-0">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-indigo-500">Resultado</span>
            <p className={`whitespace-nowrap text-2xl md:text-xl xl:text-2xl font-black tabular-nums ${r.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"}`}>{formatMoney(r.resultado)}</p>
          </div>
          {r.margen !== null && (
            <div className="shrink-0 text-right">
              <span className="mb-1 block text-[10px] font-bold uppercase text-slate-400">Del interés</span>
              <span className={`rounded-lg px-2 py-1 text-sm font-black ${r.resultado >= 0 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40" : "bg-rose-100 text-rose-700"}`}>{r.margen.toFixed(0)}%</span>
            </div>
          )}
        </div>

        {r.reparto ? (
          <div>
            <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-400">En qué se fue el interés cobrado</p>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img"
              aria-label={`Gastos ${r.reparto.gastos.toFixed(0)}%, pérdidas ${r.reparto.perdidas.toFixed(0)}%, resultado ${r.reparto.resultado.toFixed(0)}%`}>
              <div className="h-full bg-rose-500" style={{ width: `${r.reparto.gastos}%` }} />
              <div className="h-full bg-orange-400" style={{ width: `${r.reparto.perdidas}%` }} />
              <div className="h-full bg-emerald-500" style={{ width: `${r.reparto.resultado}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-rose-500" />Gastos {r.reparto.gastos.toFixed(0)}%</span>
              {r.perdidas > 0 && <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-orange-400" />Pérdidas {r.reparto.perdidas.toFixed(0)}%</span>}
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />Resultado {r.reparto.resultado.toFixed(0)}%</span>
            </div>
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
            {periodo === "mes" ? "Todavía no hay cobros ni gastos este mes." : "Todavía no hay cobros ni gastos este año."}
          </p>
        )}
        {r.retiros > 0 && <p className="text-xs text-slate-500">Retiros de utilidad en el período: {formatMoney(r.retiros)}.</p>}
      </div>
    </div>
  );
}
