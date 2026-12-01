// app/components/dashboard/UltimosMovimientos.js
"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FiCalendar, FiCheckCircle, FiCreditCard, FiDollarSign, FiRefreshCw, FiRepeat, FiShoppingCart, FiTrendingDown, FiTrendingUp } from "react-icons/fi";
import { apiFetch } from "../../utils/api";
import { formatDate as formatFechaDisplay, formatMoney } from "../../utils/format";
import { formatAppTime, getAppDateString, shiftAppDate } from "../../utils/datetime";
import { mapearMovimientos } from "./dashboard-model.mjs";

const PERIODOS = {
  semana: { label: "Últimos 7 días", dias: 7 },
  mes: { label: "Últimos 30 días", dias: 30 },
  trimestre: { label: "Últimos 90 días", dias: 90 },
};
const MAXIMO = 10;

// Estilo por tipo de movimiento: ícono, etiqueta y colores.
const TIPOS = {
  abono: { etiqueta: "Cobro", Icono: FiCheckCircle, icono: "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400", chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" },
  venta: { etiqueta: "Crédito", Icono: FiShoppingCart, icono: "bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400", chip: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" },
  renovacion: { etiqueta: "Renovación", Icono: FiRepeat, icono: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300", chip: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
  gasto: { etiqueta: "Gasto", Icono: FiCreditCard, icono: "bg-rose-50 text-rose-600 dark:bg-rose-900/20 dark:text-rose-400", chip: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300" },
  aporte: { etiqueta: "Aporte", Icono: FiTrendingUp, icono: "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400", chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" },
  retiro: { etiqueta: "Retiro", Icono: FiTrendingDown, icono: "bg-purple-50 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400", chip: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300" },
};
const ORDEN_DIA = { abono: 0, venta: 1, renovacion: 2, gasto: 3, retiro: 4, aporte: 5 };

/** Últimos movimientos de caja de la ruta, con la fecha de la ruta (no la del equipo). */
const UltimosMovimientos = ({ tienda, refreshKey = 0 }) => {
  const router = useRouter();
  const [movimientos, setMovimientos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [periodo, setPeriodo] = useState("semana");
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);
  const tiendaId = tienda?.tienda?.id;
  const zona = tienda?.tienda?.zona_horaria;
  const hoy = getAppDateString(0, new Date(), zona);
  const desde = shiftAppDate(hoy, -((PERIODOS[periodo]?.dias || 7) - 1));

  const cargarMovimientos = useCallback(async () => {
    if (!tiendaId) return;
    try {
      setCargando(true);
      setError(null);
      const response = await apiFetch(`/tiendas/dashboard/movimientos/${desde}/${hoy}/t/${tiendaId}/`);
      if (!response.ok) throw new Error("No se pudieron cargar los movimientos.");
      const todos = mapearMovimientos(await response.json())
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || ORDEN_DIA[a.tipo] - ORDEN_DIA[b.tipo]);
      setMovimientos(todos.slice(0, MAXIMO));
      setUltimaActualizacion(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [tiendaId, desde, hoy]);

  useEffect(() => {
    void cargarMovimientos();
  }, [cargarMovimientos, refreshKey]);

  const textoDia = (fecha) => {
    if (fecha === hoy) return "Hoy";
    if (fecha === shiftAppDate(hoy, -1)) return "Ayer";
    return formatFechaDisplay(fecha, { day: "numeric", month: "short" });
  };
  const abrir = (m) => m.ventaId && router.push(`/dashboard/ventas/${m.ventaId}`);
  const rangoTexto = `${formatFechaDisplay(desde, { day: "numeric", month: "short" })} – ${formatFechaDisplay(hoy, { day: "numeric", month: "short" })}`;

  return (
    <div className="glass rounded-[2rem] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-800 dark:text-white">
            <FiCalendar className="shrink-0 text-indigo-500" aria-hidden="true" />Últimos movimientos
          </h2>
          <p className="mt-1 text-xs text-slate-400">{PERIODOS[periodo].label} · {rangoTexto}</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="periodo-movimientos">Período de movimientos</label>
          <select id="periodo-movimientos" value={periodo} onChange={(e) => setPeriodo(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400">
            {Object.entries(PERIODOS).map(([value, option]) => <option key={value} value={value}>{option.label}</option>)}
          </select>
          <button type="button" onClick={() => void cargarMovimientos()} disabled={cargando} aria-label="Actualizar movimientos"
            title={ultimaActualizacion ? `Actualizado ${formatAppTime(ultimaActualizacion, undefined, zona)}` : "Actualizar movimientos"}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400">
            <FiRefreshCw className={cargando ? "animate-spin" : ""} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-800/40 dark:bg-amber-900/20 dark:text-amber-400">
          <p className="flex-1">{error}</p>
          <button type="button" onClick={() => void cargarMovimientos()} className="font-bold hover:underline">Reintentar</button>
        </div>
      )}

      {cargando && !movimientos.length ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/60" />)}
        </div>
      ) : movimientos.length === 0 ? (
        <div className="py-12 text-center">
          <FiDollarSign className="mx-auto mb-3 text-3xl text-slate-300" aria-hidden="true" />
          <p className="text-sm text-slate-400">Sin movimientos en este período</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {movimientos.map((m) => {
            const estilo = TIPOS[m.tipo] || TIPOS.gasto;
            const { Icono } = estilo;
            const contenido = (
              <>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${estilo.icono}`}><Icono aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800 dark:text-white">{m.descripcion}</span>
                  <span className="mt-0.5 flex items-center gap-2 overflow-hidden whitespace-nowrap text-[11px] text-slate-400">
                    <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ${estilo.chip}`}>{estilo.etiqueta}</span>
                    {textoDia(m.fecha)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  {m.tipo === "renovacion" ? (
                    <>
                      <span className="block whitespace-nowrap text-sm font-bold tabular-nums text-slate-500">{formatMoney(m.referencia)}</span>
                      <span className="block whitespace-nowrap text-[9px] font-black uppercase tracking-wide text-slate-400">Sin mover caja</span>
                    </>
                  ) : (
                    <>
                      <span className={`block whitespace-nowrap text-sm font-black tabular-nums ${m.monto < 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"}`}>
                        {m.monto < 0 ? "−" : "+"}{formatMoney(Math.abs(m.monto))}
                      </span>
                      <span className="block whitespace-nowrap text-[9px] font-black uppercase tracking-wide text-slate-400">{m.monto < 0 ? "Sale de caja" : "Entra a caja"}</span>
                    </>
                  )}
                </span>
              </>
            );
            return (
              <li key={m.id}>
                {m.ventaId ? (
                  <button type="button" onClick={() => abrir(m)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40">{contenido}</button>
                ) : (
                  <div className="flex items-center gap-3 py-3">{contenido}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={() => router.push("/dashboard/cierre-caja")}
        className="mt-4 w-full rounded-2xl border border-dashed border-slate-200 py-3 text-xs font-semibold text-slate-500 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-800">
        Ver el historial de caja completo
      </button>
    </div>
  );
};

export default UltimosMovimientos;
