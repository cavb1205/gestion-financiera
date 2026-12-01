"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FiAlertCircle, FiCheckCircle, FiChevronLeft, FiChevronRight, FiDownload, FiInfo, FiRefreshCw, FiSearch } from "react-icons/fi";
import { apiFetch } from "../../../utils/api";
import { formatDate, formatMoney } from "../../../utils/format";
import { getAppDateString, shiftAppDate } from "../../../utils/datetime";
import { crearCsvFallas, filtrarFallas, motivoDe, nombreCliente, resumirFallas, ventaDe } from "./fallas-model.mjs";

const fechaLarga = (fecha) => {
  const texto = formatDate(fecha, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};
const colorTasa = (pct) => (pct === null ? "text-slate-400" : pct > 30 ? "text-rose-600 dark:text-rose-400"
  : pct > 15 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400");

function Dato({ titulo, valor, descripcion, tono = "text-slate-900 dark:text-white" }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
      <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300">{titulo}</h3>
      <p className={`mt-3 break-words text-2xl font-bold tracking-tight tabular-nums ${tono}`}>{valor}</p>
      {descripcion && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{descripcion}</p>}
    </div>
  );
}

/** Visitas de una jornada: tasa de fallas, motivos y detalle. Carga al montarse (ayer por defecto). */
export default function FallasDelDia({ tienda }) {
  const tiendaId = tienda.id;
  const zonaHoraria = tienda.zona_horaria;
  const hoy = getAppDateString(0, new Date(), zonaHoraria);
  const [fecha, setFecha] = useState(() => shiftAppDate(hoy, -1));
  // Cada consulta cambia `pedido`; el efecto la ejecuta y descarta respuestas viejas.
  const [pedido, setPedido] = useState(() => ({ fecha: shiftAppDate(hoy, -1), n: 0 }));
  const [resultado, setResultado] = useState({ cargando: true, error: "", fecha: null, recaudos: null });
  const [motivo, setMotivo] = useState("Todos");
  const [busqueda, setBusqueda] = useState("");

  useEffect(() => {
    let vigente = true;
    apiFetch(`/recaudos/list/${pedido.fecha}/t/${tiendaId}/?vista=lista`)
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) throw new Error("No tienes acceso a las visitas de esta ruta.");
        if (!res.ok) throw new Error("No se pudieron consultar las visitas del día.");
        const data = await res.json();
        return Array.isArray(data) ? data : [];
      })
      .then((recaudos) => { if (vigente) setResultado({ cargando: false, error: "", fecha: pedido.fecha, recaudos }); })
      .catch((err) => { if (vigente) setResultado({ cargando: false, error: err.message, fecha: null, recaudos: null }); });
    return () => { vigente = false; };
  }, [pedido, tiendaId]);

  function consultar(nueva) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nueva)) return;
    setFecha(nueva);
    setMotivo("Todos");
    setBusqueda("");
    setResultado((r) => ({ ...r, cargando: true, error: "" }));
    setPedido((p) => ({ fecha: nueva, n: p.n + 1 }));
  }

  const resumen = useMemo(() => resumirFallas(resultado.recaudos), [resultado.recaudos]);
  const visibles = useMemo(() => filtrarFallas(resumen.fallidas, motivo, busqueda), [resumen, motivo, busqueda]);

  function exportar() {
    const url = URL.createObjectURL(new Blob([crearCsvFallas(visibles, resultado.fecha)], { type: "text/csv;charset=utf-8;" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `fallas_ruta_${tiendaId}_${resultado.fecha}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  const boton = "rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300";

  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); consultar(fecha); }} className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="fallas-fecha" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Jornada</label>
            <input id="fallas-fecha" type="date" required max={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>
          <button type="submit" disabled={resultado.cargando} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{resultado.cargando ? "Consultando…" : "Consultar"}</button>
          <button type="button" onClick={() => consultar(fecha)} disabled={resultado.cargando} aria-label="Actualizar visitas" className="hidden rounded-xl border border-slate-200 bg-white p-3 text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:block">
            <FiRefreshCw className={resultado.cargando ? "animate-spin" : ""} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <button type="button" onClick={() => consultar(shiftAppDate(fecha, -1))} className={`${boton} flex items-center gap-1`}><FiChevronLeft aria-hidden="true" />Anterior</button>
          <button type="button" onClick={() => consultar(shiftAppDate(hoy, -1))} className={boton}>Ayer</button>
          <button type="button" onClick={() => consultar(hoy)} className={boton}>Hoy</button>
          <button type="button" disabled={fecha >= hoy} onClick={() => consultar(shiftAppDate(fecha, 1))} className={`${boton} flex items-center gap-1 disabled:opacity-40`}>Siguiente<FiChevronRight aria-hidden="true" /></button>
        </div>
      </form>

      {resultado.error && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />{resultado.error}
        </p>
      )}

      <div aria-live="polite" aria-busy={resultado.cargando}>
        {resultado.cargando ? (
          <div className="py-16 text-center text-sm text-slate-500">Consultando las visitas del día…</div>
        ) : resultado.recaudos && (
          <>
            <p className="mb-4 text-sm font-medium text-slate-600 dark:text-slate-300">{fechaLarga(resultado.fecha)}</p>
            <section aria-label="Resumen de la jornada" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Dato titulo="Visitas registradas" valor={resumen.visitas} />
              <Dato titulo="Visitas fallidas" valor={resumen.fallidas.length} tono={resumen.fallidas.length ? "text-rose-600 dark:text-rose-400" : undefined} />
              <Dato titulo="Tasa de fallas" valor={resumen.tasaFallo === null ? "—" : `${resumen.tasaFallo.toFixed(1)}%`} tono={colorTasa(resumen.tasaFallo)}
                descripcion="Verde hasta 15 %, ámbar hasta 30 %." />
              <Dato titulo="Cobros con abono" valor={formatMoney(resumen.cobrado)}
                descripcion={`${resumen.exitosas} ${resumen.exitosas === 1 ? "abono" : "abonos"} · promedio ${formatMoney(resumen.promedio)}`} />
            </section>
            {resumen.renovaciones > 0 && (
              <p className="mb-6 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
                <FiInfo className="mt-0.5 shrink-0" aria-hidden="true" />
                {resumen.renovaciones === 1 ? "Se excluyó 1 renovación" : `Se excluyeron ${resumen.renovaciones} renovaciones`}: no son visitas ni cobros del trabajador.
              </p>
            )}

            {resumen.fallidas.length === 0 ? (
              <div className="glass rounded-2xl border border-slate-200 px-6 py-12 text-center dark:border-slate-800">
                <FiCheckCircle size={28} className="mx-auto mb-3 text-emerald-500" aria-hidden="true" />
                <p className="font-semibold text-slate-700 dark:text-slate-200">Sin visitas fallidas en esta jornada</p>
              </div>
            ) : (
              <>
                <section className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
                  <h2 className="font-semibold text-slate-900 dark:text-white">Motivos de falla</h2>
                  <p className="mt-1 text-sm text-slate-500">Toca un motivo para filtrar el detalle.</p>
                  <ul className="mt-4 space-y-2">
                    {resumen.motivos.map((m) => (
                      <li key={m.motivo}>
                        <button type="button" aria-pressed={motivo === m.motivo} onClick={() => setMotivo(motivo === m.motivo ? "Todos" : m.motivo)}
                          className={`grid w-full grid-cols-[minmax(0,10rem)_1fr_4.5rem] items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm sm:grid-cols-[14rem_1fr_5rem] ${motivo === m.motivo ? "bg-indigo-50 ring-2 ring-indigo-200 dark:bg-indigo-950/40 dark:ring-indigo-800" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
                          <span className="truncate text-slate-700 dark:text-slate-200">{m.motivo}</span>
                          <span className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <span className={`block h-full rounded-full ${m.color}`} style={{ width: `${m.pct}%` }} />
                          </span>
                          <span className="text-right tabular-nums text-slate-600 dark:text-slate-300">{m.cantidad} <span className="text-xs text-slate-400">{Math.round(m.pct)}%</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="glass overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                    <div>
                      <h2 className="font-semibold text-slate-900 dark:text-white">Visitas fallidas</h2>
                      <p className="text-sm text-slate-500">{visibles.length} de {resumen.fallidas.length}{motivo !== "Todos" ? ` · ${motivo}` : ""}</p>
                    </div>
                    {visibles.length > 0 && (
                      <button type="button" onClick={exportar} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">
                        <FiDownload aria-hidden="true" />Exportar CSV
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3 dark:border-slate-800 sm:flex-row">
                    <select aria-label="Filtrar por motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <option value="Todos">Todos los motivos</option>
                      {resumen.motivos.map((m) => <option key={m.motivo} value={m.motivo}>{m.motivo}</option>)}
                    </select>
                    <div className="relative min-w-0 flex-1">
                      <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                      <input type="search" aria-label="Buscar visita fallida" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Cliente, crédito o comentario"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
                    </div>
                  </div>
                  {visibles.length === 0 ? (
                    <p className="px-5 py-10 text-center text-sm text-slate-500">Ninguna falla coincide con el filtro.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {visibles.map((r) => (
                        <li key={r.id}>
                          <Link href={`/dashboard/ventas/${ventaDe(r)}`} className="flex flex-col gap-1 px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center sm:gap-4">
                            <span className="min-w-0 sm:w-64">
                              <span className="block truncate font-medium capitalize text-slate-800 dark:text-slate-100">{nombreCliente(r)}</span>
                              <span className="text-xs text-slate-400">Crédito #{ventaDe(r)}</span>
                            </span>
                            <span className="text-sm text-slate-600 dark:text-slate-300 sm:w-56">{motivoDe(r)}</span>
                            <span className="min-w-0 flex-1 text-sm text-slate-500 dark:text-slate-400">{r.visita_blanco?.comentario || <span className="italic text-slate-400">Sin comentario</span>}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
