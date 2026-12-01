"use client";

import { useEffect, useRef, useState } from "react";
import { FiActivity, FiAlertCircle, FiDownload, FiRefreshCw } from "react-icons/fi";
import { useAuth } from "../../../context/AuthContext";
import { apiFetch } from "../../../utils/api";
import { formatDate, formatMoney } from "../../../utils/format";
import { getAppDateString, shiftAppDate } from "../../../utils/datetime";
import LoadingSpinner from "@/app/components/LoadingSpinner";
import { IndicatorHelp } from "../utilidad/_components/ReportMetric";
import {
  OPCIONES_SEMANAS, TRAMOS, crearCsvMora, diferenciaPp, leerRespuestaMora, resumenMora,
} from "./mora-model.mjs";

const fechaCorta = (fecha) => formatDate(fecha, { day: "numeric", month: "short" });
const textoPct = (pct) => (pct === null ? "—" : `${pct.toFixed(1)}%`);

function CambioPp({ valor, base }) {
  if (valor === null) return <span className="text-xs text-slate-400">sin comparación</span>;
  const color = valor > 0 ? "text-rose-600 dark:text-rose-400" : valor < 0 ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500";
  const texto = valor === 0 ? "sin cambio" : `${valor > 0 ? "subió" : "bajó"} ${Math.abs(valor).toFixed(1)} puntos`;
  return <span className={`text-xs font-semibold ${color}`}>{texto} desde el {fechaCorta(base)}</span>;
}

function Tarjeta({ titulo, valor, descripcion, ayuda, children }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
      <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300">{titulo}</h3>
      <p className="mt-3 break-words text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">{valor}</p>
      {children}
      <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{descripcion}</p>
      {ayuda && <IndicatorHelp title={titulo}>{ayuda}</IndicatorHelp>}
    </div>
  );
}

export default function ReporteMoraPage() {
  const { selectedStore, isAuthenticated, loading: authLoading } = useAuth();
  if (authLoading || !isAuthenticated || !selectedStore) return <LoadingSpinner />;
  // La key reinicia el reporte al cambiar de ruta: no quedan datos ni respuestas de la anterior.
  const tienda = selectedStore.tienda;
  return <ReporteMora key={`${tienda.id}-${tienda.zona_horaria || ""}`} tienda={tienda} />;
}

function ReporteMora({ tienda }) {
  const tiendaId = tienda.id;
  const zonaHoraria = tienda.zona_horaria;
  const [hasta, setHasta] = useState(() => getAppDateString(-1, new Date(), zonaHoraria));
  const [semanas, setSemanas] = useState(12);
  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const solicitudRef = useRef(0);

  // Al desmontar, las respuestas pendientes se ignoran.
  useEffect(() => () => { solicitudRef.current += 1; }, []);

  async function generar(event) {
    event?.preventDefault();
    if (cargando) return;
    const hoy = getAppDateString(0, new Date(), zonaHoraria);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hasta) || hasta > hoy) {
      setError("Elige una fecha que no sea posterior a hoy.");
      return;
    }
    const solicitud = ++solicitudRef.current;
    setCargando(true);
    setError("");
    setReporte(null);
    try {
      const res = await apiFetch(`/tiendas/reportes/mora/${hasta}/t/${tiendaId}/?semanas=${semanas}`);
      if (res.status === 401 || res.status === 403) throw new Error("No tienes acceso al reporte de esta ruta.");
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message || "No se pudo consultar el reporte de mora.");
      }
      const datos = leerRespuestaMora(await res.json(), hasta, tiendaId);
      if (solicitud === solicitudRef.current) setReporte({ ...datos, semanasPedidas: semanas });
    } catch (err) {
      if (solicitud === solicitudRef.current) setError(err.message || "No se pudo consultar el reporte de mora.");
    } finally {
      if (solicitud === solicitudRef.current) setCargando(false);
    }
  }

  function exportar() {
    if (!reporte) return;
    const url = URL.createObjectURL(new Blob([crearCsvMora(reporte, tienda.nombre)], { type: "text/csv;charset=utf-8;" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `mora_ruta_${reporte.tiendaId}_${reporte.hasta}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  const hoy = getAppDateString(0, new Date(), zonaHoraria);
  const modificado = reporte && (reporte.hasta !== hasta || reporte.semanasPedidas !== semanas);
  const { ultima, base } = reporte ? resumenMora(reporte) : {};
  const fotosRecientes = reporte ? [...reporte.fotos].reverse() : [];

  return (
    <div className="mx-auto w-full max-w-7xl pb-12">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400">{tienda.nombre}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white md:text-3xl">Evolución de la mora</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Qué parte de la cartera está atrasada y hace cuánto, semana a semana. Sirve para ver si la ruta mejora o empeora,
            no solo cómo está hoy.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={generar} disabled={cargando} aria-label="Actualizar reporte" className="rounded-xl border border-slate-200 bg-white p-3 text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <FiRefreshCw className={cargando ? "animate-spin" : ""} aria-hidden="true" />
          </button>
          {reporte && (
            <button type="button" onClick={exportar} className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
              <FiDownload aria-hidden="true" />Exportar CSV
            </button>
          )}
        </div>
      </header>

      <form onSubmit={generar} className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="mora-hasta" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Hasta (incluido)</label>
            <input id="mora-hasta" type="date" required max={hoy} value={hasta} onChange={(e) => setHasta(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>
          <div className="min-w-0 sm:w-44">
            <label htmlFor="mora-semanas" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Semanas</label>
            <select id="mora-semanas" value={semanas} onChange={(e) => setSemanas(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              {OPCIONES_SEMANAS.map((n) => <option key={n} value={n}>{n} semanas</option>)}
            </select>
          </div>
          <button type="submit" disabled={cargando} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{cargando ? "Consultando…" : "Generar reporte"}</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {[["Ayer", -1], ["Hoy", 0]].map(([texto, offset]) => (
            <button key={texto} type="button" onClick={() => setHasta(shiftAppDate(hoy, offset))} className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300">{texto}</button>
          ))}
          <span className="self-center text-slate-400">Una foto de la cartera por semana, terminando en esa fecha.</span>
        </div>
      </form>

      {error && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}
      {modificado && <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">Cambiaste la fecha o las semanas. El reporte sigue mostrando lo anterior hasta que pulses Generar reporte.</p>}

      <div aria-live="polite" aria-busy={cargando}>
        {cargando ? (
          <div className="py-16 text-center text-sm text-slate-500">Reconstruyendo la cartera de cada semana…</div>
        ) : !reporte ? (
          <div className="glass rounded-2xl border border-slate-200 px-6 py-16 text-center dark:border-slate-800">
            <FiActivity size={32} className="mx-auto mb-4 text-slate-400" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-slate-700 dark:text-slate-200">Elige hasta qué fecha quieres revisar</h2>
            <p className="mt-2 text-sm text-slate-500">Genera el reporte para ver cómo evolucionó la mora de la ruta.</p>
          </div>
        ) : (
          <>
            <section aria-label="Resumen" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tarjeta titulo="Cartera en mora" valor={textoPct(ultima.enMora.pct)}
                descripcion={`${formatMoney(ultima.enMora.saldo)} de ${formatMoney(ultima.cartera.saldo)} · ${ultima.enMora.creditos} créditos`}
                ayuda="Saldo de los créditos atrasados sobre el saldo total de la cartera, al cierre de la fecha. Un crédito entra en mora desde el primer tramo de la app para su plazo: 3 días sin abonar en diario, 9 en semanal y 35 en mensual. Los domingos no cuentan como día sin abonar.">
                {base && <div className="mt-1"><CambioPp valor={diferenciaPp(ultima.enMora.pct, base.enMora.pct)} base={base.fecha} /></div>}
              </Tarjeta>
              <Tarjeta titulo="Más de 30 días" valor={textoPct(ultima.mas30.pct)}
                descripcion={`${formatMoney(ultima.mas30.saldo)} · ${ultima.mas30.creditos} créditos`}
                ayuda="La parte más difícil de recuperar: créditos con más de 30 días sin abonar (o de mora, en semanal y mensual). Si sube mientras la mora total baja, la mora se está envejeciendo.">
                {base && <div className="mt-1"><CambioPp valor={diferenciaPp(ultima.mas30.pct, base.mas30.pct)} base={base.fecha} /></div>}
              </Tarjeta>
              <Tarjeta titulo="Al día" valor={textoPct(ultima.cartera.saldo ? 100 - (ultima.enMora.pct ?? 0) : null)}
                descripcion={`${formatMoney(ultima.alDia.saldo)} · ${ultima.alDia.creditos} créditos`}
                ayuda="Créditos que no han llegado al primer tramo de atraso de su plazo." />
              <Tarjeta titulo="Vencidos con saldo" valor={String(ultima.vencidos.creditos)}
                descripcion={`${formatMoney(ultima.vencidos.saldo)} · ${textoPct(ultima.vencidos.pct)} de la cartera`}
                ayuda="Créditos que pasaron su fecha final y todavía deben. Pueden estar también en un tramo de mora si dejaron de abonar." />
            </section>

            <section className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-white">Composición de la cartera por semana</h2>
              <p className="mt-1 text-sm text-slate-500">Cada barra es el 100 % del saldo de la cartera en esa fecha.</p>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300" aria-label="Leyenda">
                <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-emerald-500" />Al día</li>
                {TRAMOS.map((t) => <li key={t.clave} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-sm ${t.color}`} />{t.etiqueta}</li>)}
              </ul>
              <ul className="mt-4 space-y-2.5">
                {fotosRecientes.map((f) => (
                  <li key={f.fecha} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-3 text-sm">
                    <span className="text-slate-600 dark:text-slate-300">{fechaCorta(f.fecha)}</span>
                    {f.cartera.saldo > 0 ? (
                      <div className="flex h-4 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img"
                        aria-label={`${fechaCorta(f.fecha)}: ${textoPct(f.enMora.pct)} en mora`}>
                        <div className="h-full bg-emerald-500" style={{ width: `${100 - (f.enMora.pct ?? 0)}%` }} />
                        {f.tramos.map((t) => <div key={t.clave} className={`h-full ${t.color}`} style={{ width: `${t.pct ?? 0}%` }} />)}
                      </div>
                    ) : <span className="text-xs text-slate-400">Sin cartera</span>}
                    <span className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">{textoPct(f.enMora.pct)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="glass overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <h2 className="font-semibold text-slate-900 dark:text-white">Detalle por semana</h2>
                <p className="text-sm text-slate-500">Saldos al cierre de cada fecha.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/60">
                    <tr>
                      <th className="px-4 py-3">Fecha</th><th className="px-3 py-3 text-right">Cartera</th><th className="px-3 py-3 text-right">En mora</th>
                      {TRAMOS.map((t) => <th key={t.clave} className="px-3 py-3 text-right">{t.etiqueta}</th>)}
                      <th className="px-3 py-3 text-right">Vencidos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {fotosRecientes.map((f) => (
                      <tr key={f.fecha}>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800 dark:text-slate-200">{fechaCorta(f.fecha)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatMoney(f.cartera.saldo)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums font-semibold">{textoPct(f.enMora.pct)}</td>
                        {f.tramos.map((t) => (
                          <td key={t.clave} className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {t.creditos ? <>{formatMoney(t.saldo)} <span className="text-xs text-slate-400">({t.creditos})</span></> : "—"}
                          </td>
                        ))}
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{f.vencidos.creditos ? `${formatMoney(f.vencidos.saldo)} (${f.vencidos.creditos})` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
                Importes en saldo (capital más interés pendiente), igual que el reporte de Cartera. Entre paréntesis, número de créditos.
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
