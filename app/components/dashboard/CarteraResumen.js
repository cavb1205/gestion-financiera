"use client";

import Link from "next/link";
import { FiArrowRight, FiPieChart } from "react-icons/fi";
import { formatMoney } from "../../utils/format";
import { composicionCartera, plataEnCaja } from "./dashboard-model.mjs";

const PARTES = [
  { clave: "alDia", etiqueta: "Al día", color: "bg-emerald-500" },
  { clave: "mora", etiqueta: "En mora", color: "bg-amber-500" },
  { clave: "vencido", etiqueta: "Vencido", color: "bg-rose-600" },
];

/** Saldo por cobrar y su composición (mismas reglas que Evolución de la mora). */
export default function CarteraResumen({ tienda, cartera }) {
  const t = tienda?.tienda || {};
  const partes = composicionCartera(cartera);
  const enCaja = plataEnCaja(t);
  const creditos = cartera?.cartera?.creditos;

  return (
    <section aria-labelledby="titulo-cartera" className="glass h-full rounded-[2rem] p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 id="titulo-cartera" className="flex items-center gap-2 text-lg font-black text-slate-800 dark:text-white">
          <FiPieChart className="text-blue-500" aria-hidden="true" />Cartera
        </h2>
        <Link href="/dashboard/reportes/mora" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          Evolución <FiArrowRight aria-hidden="true" />
        </Link>
      </div>
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Por cobrar</p>
      <p className="whitespace-nowrap text-2xl font-black tabular-nums text-slate-800 dark:text-white">{formatMoney(t.dinero_x_cobrar)}</p>
      <p className="text-xs text-slate-500">{creditos !== undefined ? `${creditos} créditos activos · ` : ""}saldo con interés</p>

      {partes ? (
        <div className="mt-4">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img"
            aria-label={PARTES.map((p) => `${p.etiqueta} ${partes[p.clave].toFixed(0)}%`).join(", ")}>
            {PARTES.map((p) => <div key={p.clave} className={`h-full ${p.color}`} style={{ width: `${partes[p.clave]}%` }} />)}
          </div>
          <ul className="mt-2 grid grid-cols-3 gap-2 text-xs">
            {PARTES.map((p) => (
              <li key={p.clave} className="min-w-0">
                <span className="flex items-center gap-1 text-slate-500"><span className={`h-2 w-2 shrink-0 rounded-full ${p.color}`} />{p.etiqueta}</span>
                <span className="font-bold tabular-nums text-slate-800 dark:text-white">{partes[p.clave].toFixed(0)}%</span>
              </li>
            ))}
          </ul>
        </div>
      ) : cartera ? (
        <p className="mt-4 text-sm text-slate-400">Sin créditos activos.</p>
      ) : null}

      {enCaja !== null && (
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
          Plata en caja sin prestar: <strong className="text-slate-700 dark:text-slate-200">{enCaja.toFixed(1)}%</strong> de lo que tiene la ruta (caja + por cobrar).
        </p>
      )}
    </section>
  );
}
