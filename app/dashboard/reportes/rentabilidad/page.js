"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FiAlertCircle, FiArrowDown, FiArrowUp, FiCheckCircle, FiDownload, FiInfo, FiMinus, FiRefreshCw, FiTrendingUp } from "react-icons/fi";
import { useAuth } from "../../../context/AuthContext";
import { apiFetch } from "../../../utils/api";
import { formatDate, formatMoney } from "../../../utils/format";
import { getAppDateString, shiftAppDate } from "../../../utils/datetime";
import LoadingSpinner from "@/app/components/LoadingSpinner";
import { IndicatorHelp } from "../utilidad/_components/ReportMetric";
import {
  FILAS, SEMANAS, crearCsvRentabilidad, leerRespuestaRentabilidad, leerSemanas, lineasCuadre, retirosSobreUtilidad,
  tendenciaCapital, variacion,
} from "./rentabilidad-model.mjs";

const fechaCorta = (fecha) => formatDate(fecha, { day: "numeric", month: "short" });
const textoPct = (pct) => (pct === null ? "—" : `${pct.toFixed(1)}%`);

function Variacion({ valor, invertir = false, neutro = false }) {
  if (valor === null) return <span className="text-xs text-slate-400">sin base</span>;
  if (valor === 0) return <span className="inline-flex items-center gap-1 text-xs text-slate-500"><FiMinus aria-hidden="true" />0%</span>;
  const bueno = invertir ? valor < 0 : valor > 0;
  const color = neutro ? "text-slate-500" : bueno ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400";
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${color}`}>
      {valor > 0 ? <FiArrowUp aria-hidden="true" /> : <FiArrowDown aria-hidden="true" />}{Math.abs(valor).toFixed(1)}%
    </span>
  );
}

function Tarjeta({ titulo, valor, descripcion, ayuda, formula, color = "text-slate-900 dark:text-white", children }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
      <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300">{titulo}</h3>
      <p className={`mt-3 break-words text-2xl font-bold tracking-tight tabular-nums ${color}`}>{valor}</p>
      {children}
      <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{descripcion}</p>
      {ayuda && <IndicatorHelp title={titulo} formula={formula}>{ayuda}</IndicatorHelp>}
    </div>
  );
}

function ListaGastos({ titulo, descripcion, gastos }) {
  if (!gastos.length) return null;
  return (
    <section className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
      <h2 className="font-semibold text-slate-900 dark:text-white">{titulo}</h2>
      <p className="mt-1 text-sm text-slate-500">{descripcion}</p>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {gastos.map((g, i) => (
          <li key={`${g.fecha}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <span className="min-w-0 text-slate-700 dark:text-slate-200">
              {formatDate(g.fecha)} · {g.tipo}{g.comentario ? ` · ${g.comentario}` : ""}{g.registradoPor ? <span className="text-slate-400"> · {g.registradoPor}</span> : null}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatMoney(g.valor)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const dias = (n) => `${n.toFixed(1).replace(/\.0$/, "")} ${n === 1 ? "día" : "días"}`;

function CuadreCaja({ caja }) {
  if (caja.sinHistorial) {
    return (
      <section className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <h2 className="font-semibold text-slate-900 dark:text-white">Caja de las últimas 4 semanas</h2>
        <p className="mt-2 text-sm text-slate-500">Esta ruta todavía no tiene movimientos en el registro de caja para este período.</p>
      </section>
    );
  }
  const o = caja.ociosa;
  const negativa = caja.final < 0;
  return (
    <section aria-label="Caja de las últimas 4 semanas" className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="glass min-w-0 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <h2 className="font-semibold text-slate-900 dark:text-white">Caja de las últimas 4 semanas</h2>
        <p className="mt-1 text-sm text-slate-500">De dónde entró y a dónde salió la plata. Cada cobro, préstamo, gasto, retiro y aporte cuenta en su fecha, aunque se haya registrado días después.</p>
        <dl className="mt-4 text-sm">
          <div className="flex justify-between gap-3 border-b border-slate-100 pb-2 dark:border-slate-800">
            <dt className="font-medium text-slate-700 dark:text-slate-200">Caja al inicio del {fechaCorta(caja.parcial && caja.historialDesde ? caja.historialDesde : caja.desde)}</dt>
            <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-slate-900 dark:text-white">{formatMoney(caja.inicial)}</dd>
          </div>
          {lineasCuadre(caja).map((l) => (
            <div key={l.clave} className="flex justify-between gap-3 py-1.5">
              <dt className="text-slate-600 dark:text-slate-300">{l.signo < 0 ? "−" : "+"} {l.etiqueta}</dt>
              <dd className={`shrink-0 whitespace-nowrap tabular-nums ${l.valor === 0 ? "text-slate-400" : l.signo < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                {l.signo < 0 && l.valor ? "−" : ""}{formatMoney(l.valor)}
              </dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-slate-200 pt-2 dark:border-slate-700">
            <dt className="font-semibold text-slate-900 dark:text-white">= Caja al cierre del {fechaCorta(caja.hasta)}</dt>
            <dd className={`shrink-0 whitespace-nowrap font-bold tabular-nums ${negativa ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>{formatMoney(caja.final)}</dd>
          </div>
        </dl>
        <p className={`mt-3 flex items-start gap-2 text-sm ${caja.cuadra ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
          {caja.cuadra ? <FiCheckCircle className="mt-0.5 shrink-0" aria-hidden="true" /> : <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />}
          {caja.cuadra ? "Cuadra: la caja de la ruta coincide con su registro de caja."
            : `No cuadra: la caja de la ruta difiere en ${formatMoney(caja.diferencia)} de su registro de caja. Revisa el historial en Cierre de Caja.`}
        </p>
        {caja.correcciones.movimientos > 0 && (
          <p className="mt-2 text-sm text-slate-500">
            En el período se hicieron {caja.correcciones.movimientos} {caja.correcciones.movimientos === 1 ? "corrección o reversa" : "correcciones o reversas"} de
            registros (efecto neto {formatMoney(caja.correcciones.neto)}); las cifras ya muestran los importes corregidos.
          </p>
        )}
        {caja.parcial && caja.historialDesde && (
          <p className="mt-2 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
            <FiInfo className="mt-0.5 shrink-0" aria-hidden="true" />El registro de caja de esta ruta empieza el {formatDate(caja.historialDesde)}: el cuadre cubre desde esa fecha.
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500">
          La caja al cierre de un día es la caja actual menos lo registrado con fecha posterior, igual que en los cierres de fechas anteriores. Por eso un cobro de ayer registrado hoy ya aparece en la caja de ayer.
        </p>
      </div>
      <Tarjeta titulo="Caja ociosa" valor={negativa ? "Caja en negativo" : o.diasAlFinal === null ? "—" : `${dias(o.diasAlFinal)} de cobro`}
        color={negativa ? "text-rose-600 dark:text-rose-400" : undefined}
        descripcion={o.cobroDiario === null
          ? "Sin cobros en el período para comparar."
          : `Es lo que hay en caja al cierre frente a un cobro promedio de ${formatMoney(o.cobroDiario)} por día de cobro.${o.diasPromedio !== null && o.cajaPromedio !== null ? ` En promedio, la caja cerró cada día con ${formatMoney(o.cajaPromedio)} (${dias(o.diasPromedio)} de cobro).` : ""}`}
        ayuda={`Días de cobro = caja ÷ cobro promedio por día de cobro (${o.diasDeCobro} días en el período, sin domingos). La plata que queda en caja no está prestada y no genera interés; algo de caja sirve para prestar y cubrir gastos.`} />
    </section>
  );
}

export default function ReporteRentabilidadPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <ReporteRentabilidadRuta />
    </Suspense>
  );
}

function ReporteRentabilidadRuta() {
  const { selectedStore, isAuthenticated, loading: authLoading } = useAuth();
  const params = useSearchParams();
  if (authLoading || !isAuthenticated || !selectedStore) return <LoadingSpinner />;
  // La key reinicia el reporte al cambiar de ruta: no quedan datos ni respuestas de la anterior.
  const tienda = selectedStore.tienda;
  // ?semanas=12&generar=1 (desde «Todas mis rutas»): abre el reporte ya generado con ese período.
  return (
    <ReporteRentabilidad key={`${tienda.id}-${tienda.zona_horaria || ""}`} tienda={tienda}
      semanasIniciales={leerSemanas(params.get("semanas"))} generarAlAbrir={params.get("generar") === "1"} />
  );
}

function ReporteRentabilidad({ tienda, semanasIniciales, generarAlAbrir }) {
  const tiendaId = tienda.id;
  const zonaHoraria = tienda.zona_horaria;
  const [hasta, setHasta] = useState(() => getAppDateString(-1, new Date(), zonaHoraria));
  const [semanas, setSemanas] = useState(semanasIniciales);
  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const solicitudRef = useRef(0);

  // Al desmontar, las respuestas pendientes se ignoran.
  useEffect(() => () => { solicitudRef.current += 1; }, []);

  useEffect(() => {
    if (generarAlAbrir) generar();
    // Solo al abrir la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      const res = await apiFetch(`/tiendas/reportes/rentabilidad/${hasta}/t/${tiendaId}/?semanas=${semanas}`);
      if (res.status === 401 || res.status === 403) throw new Error("No tienes acceso al reporte de esta ruta.");
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message || "No se pudo consultar el reporte de rentabilidad.");
      }
      const datos = leerRespuestaRentabilidad(await res.json(), hasta, tiendaId);
      if (solicitud === solicitudRef.current) setReporte(datos);
    } catch (err) {
      if (solicitud === solicitudRef.current) setError(err.message || "No se pudo consultar el reporte de rentabilidad.");
    } finally {
      if (solicitud === solicitudRef.current) setCargando(false);
    }
  }

  function exportar() {
    if (!reporte) return;
    const url = URL.createObjectURL(new Blob([crearCsvRentabilidad(reporte, tienda.nombre)], { type: "text/csv;charset=utf-8;" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `rentabilidad_ruta_${reporte.tiendaId}_${reporte.hasta}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  const hoy = getAppDateString(0, new Date(), zonaHoraria);
  const a = reporte?.actual;
  const p = reporte?.anterior;
  const fechaModificada = reporte && (reporte.hasta !== hasta || reporte.semanas !== semanas);
  const capital = reporte ? tendenciaCapital(reporte.serie) : null;
  const exceso = reporte ? retirosSobreUtilidad(a) : null;
  const maximo = reporte ? Math.max(1, ...reporte.serie.map((s) => Math.abs(s.utilidad))) : 1;
  const colorRent = (v) => (v === null ? "text-slate-400" : v < 0 ? "text-rose-600 dark:text-rose-400" : "text-indigo-700 dark:text-indigo-300");

  return (
    <div className="mx-auto w-full max-w-7xl pb-12">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400">{tienda.nombre}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white md:text-3xl">Reporte de rentabilidad</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Cuánto rinde el capital de la ruta: las últimas 4 semanas frente a las 4 anteriores, semana por semana. Usa el
            mismo cálculo que el reporte de Utilidad. Interpreta las cifras según las necesidades de tu negocio.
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
            <label htmlFor="rentabilidad-hasta" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Hasta (incluido)</label>
            <input id="rentabilidad-hasta" type="date" required max={hoy} value={hasta} onChange={(e) => setHasta(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>
          <div className="sm:w-44">
            <label htmlFor="rentabilidad-semanas" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Semana por semana</label>
            <select id="rentabilidad-semanas" value={semanas} onChange={(e) => setSemanas(leerSemanas(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              {SEMANAS.map((n) => <option key={n} value={n}>{n === 26 ? "26 semanas (6 meses)" : n === 12 ? "12 semanas (3 meses)" : "8 semanas"}</option>)}
            </select>
          </div>
          <button type="submit" disabled={cargando} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{cargando ? "Consultando…" : "Generar reporte"}</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {[["Ayer", -1], ["Hoy", 0]].map(([texto, offset]) => (
            <button key={texto} type="button" onClick={() => setHasta(shiftAppDate(hoy, offset))} className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300">{texto}</button>
          ))}
          <span className="self-center text-slate-400">Las cifras principales comparan las últimas 4 semanas con las 4 anteriores; la lista semanal cubre el período elegido.</span>
        </div>
      </form>

      {error && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}
      {fechaModificada && <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">Cambiaste la fecha o el período. El reporte sigue mostrando el anterior hasta que pulses Generar reporte.</p>}

      <div aria-live="polite" aria-busy={cargando}>
        {cargando ? (
          <div className="py-16 text-center text-sm text-slate-500">Calculando la rentabilidad de la ruta…</div>
        ) : !reporte ? (
          <div className="glass rounded-2xl border border-slate-200 px-6 py-16 text-center dark:border-slate-800">
            <FiTrendingUp size={32} className="mx-auto mb-4 text-slate-400" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-slate-700 dark:text-slate-200">Elige hasta qué fecha quieres revisar</h2>
            <p className="mt-2 text-sm text-slate-500">Genera el reporte para ver cuánto rinde el capital de la ruta.</p>
          </div>
        ) : (
          <>
            {reporte.hasta === reporte.hoy && (
              <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                Incluye el día de hoy, que sigue en curso: las cifras pueden cambiar.
              </p>
            )}

            <section aria-label="Resumen" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tarjeta titulo="Rentabilidad mensual" valor={textoPct(reporte.rentabilidad.mensual)} color={colorRent(reporte.rentabilidad.mensual)}
                descripcion={`Neta (después de extraordinarios y pérdidas): ${textoPct(reporte.rentabilidad.neta)}`}
                ayuda="Utilidad operativa de las últimas 4 semanas sobre el capital invertido (capital en la calle más la caja). Indica cuánto rindió cada peso trabajando en la ruta. No es dinero disponible para retirar."
                formula="utilidad operativa (4 semanas) ÷ capital invertido" />
              <Tarjeta titulo="Utilidad operativa" valor={formatMoney(a.utilidad_operativa)} color={a.utilidad_operativa < 0 ? "text-rose-600 dark:text-rose-400" : undefined}
                descripcion={`4 semanas anteriores: ${formatMoney(p.utilidad_operativa)}`}
                ayuda="Intereses cobrados menos gastos de operación de las últimas 4 semanas. Cada pago recupera primero el capital del préstamo y solo después cuenta como interés, igual que en el reporte de Utilidad. Los retiros no la restan."
                formula="intereses cobrados − gastos de operación">
                <div className="mt-1"><Variacion valor={variacion(a.utilidad_operativa, p.utilidad_operativa)} /></div>
              </Tarjeta>
              <Tarjeta titulo="Utilidad neta" valor={formatMoney(a.utilidad_neta)} color={a.utilidad_neta < 0 ? "text-rose-600 dark:text-rose-400" : undefined}
                descripcion={`Extraordinarios ${formatMoney(a.gastos_extraordinarios)} · pérdidas ${formatMoney(a.perdidas_declaradas)}`}
                ayuda="Utilidad operativa menos los gastos extraordinarios detectados y el capital declarado en pérdida en las últimas 4 semanas."
                formula="utilidad operativa − extraordinarios − capital perdido" />
              <Tarjeta titulo="Capital invertido" valor={formatMoney(reporte.capital.invertido)}
                descripcion={`En la calle ${formatMoney(reporte.capital.enCartera)} · caja ${formatMoney(reporte.capital.caja)}`}
                ayuda="Capital que todavía está prestado (lo prestado menos lo ya recuperado, sin contar intereses) más la caja si es positiva. La variación compara el capital en la calle con el de hace 4 semanas."
                formula="capital en la calle + caja positiva">
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">En la calle vs hace 4 semanas: <Variacion valor={reporte.capital.cambioPct} neutro /></div>
              </Tarjeta>
            </section>

            {exceso !== null && (
              <p className="mb-6 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />
                En las últimas 4 semanas los retiros ({formatMoney(a.retiros)}) superan la utilidad operativa por {formatMoney(exceso)}.
                Revisa si se financiaron con utilidades de antes o con capital de la ruta.
              </p>
            )}

            <section className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-white">Utilidad operativa por semana ({reporte.semanas} semanas)</h2>
              <p className="mt-1 text-sm text-slate-500">Cada semana termina en la fecha indicada. Intereses cobrados menos gastos de operación, y el capital que quedó en la calle al cierre.</p>
              {capital && (
                <p className={`mt-3 rounded-xl border p-3 text-sm ${capital.cambioPct !== null && capital.cambioPct <= -10 ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300" : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300"}`}>
                  Capital en la calle: {formatMoney(capital.inicio)} al {fechaCorta(capital.desde)} → <strong>{formatMoney(capital.fin)}</strong> al {fechaCorta(capital.hasta)}
                  {capital.cambioPct !== null && ` (${capital.cambioPct > 0 ? "+" : ""}${capital.cambioPct.toFixed(1)}%)`}.
                  {capital.cambioPct !== null && capital.cambioPct <= -10 && " La ruta tiene menos plata prestada que antes: con menos capital trabajando, cobra menos interés."}
                </p>
              )}
              <ul className="mt-4 space-y-3">
                {reporte.serie.map((s) => (
                  <li key={s.hasta} className="grid grid-cols-[5.5rem_1fr] items-center gap-3 text-sm sm:grid-cols-[7rem_1fr_16rem]">
                    <span className="text-slate-600 dark:text-slate-300">al {fechaCorta(s.hasta)}</span>
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className={`h-full rounded-full ${s.utilidad < 0 ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${(Math.abs(s.utilidad) / maximo) * 100}%` }} />
                      </div>
                      <span className={`w-24 shrink-0 text-right font-semibold tabular-nums ${s.utilidad < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>{formatMoney(s.utilidad)}</span>
                    </div>
                    <span className="col-span-2 text-xs text-slate-500 sm:col-span-1 sm:text-right">
                      Intereses {formatMoney(s.interes)} · gastos {formatMoney(s.gastos)}{s.extraordinarios ? ` · extraord. ${formatMoney(s.extraordinarios)}` : ""}
                      {s.capital !== null && <span className="block text-slate-400">En la calle {formatMoney(s.capital)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="glass mb-6 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <h2 className="font-semibold text-slate-900 dark:text-white">Últimas 4 semanas frente a las 4 anteriores</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/60">
                    <tr><th className="px-5 py-3">Métrica</th><th className="px-4 py-3 text-right">4 anteriores</th><th className="px-4 py-3 text-right">Últimas 4</th><th className="px-4 py-3 text-right">Variación</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {FILAS.map((f) => (
                      <tr key={f.clave} className={f.destacado ? "bg-indigo-50/50 dark:bg-indigo-950/20" : ""}>
                        <td className={`px-5 py-3 ${f.destacado ? "font-semibold text-indigo-700 dark:text-indigo-300" : "text-slate-700 dark:text-slate-200"}`}>{f.etiqueta}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-500">{f.dinero === false ? p[f.clave] : formatMoney(p[f.clave])}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{f.dinero === false ? a[f.clave] : formatMoney(a[f.clave])}</td>
                        <td className="px-4 py-3 text-right"><Variacion valor={variacion(a[f.clave], p[f.clave])} invertir={f.invertir} neutro={f.neutro} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
                Flujo de caja = cobrado − prestado − gastos − retiros + aportes, por la fecha de cada registro. Las renovaciones no mueven caja.
              </p>
            </section>

            {reporte.caja && <CuadreCaja caja={reporte.caja} />}

            <section aria-label="Riesgo del capital" className="mb-6 grid gap-4 sm:grid-cols-2">
              <Tarjeta titulo="Capital en riesgo" valor={formatMoney(reporte.riesgo.capitalEnRiesgo)}
                descripcion="Capital (sin intereses) de créditos con 30 o más días sin abonar, que abonan poco o que pasaron su fecha final."
                ayuda="Es capital que todavía está prestado en créditos con señales de atraso. No es una pérdida confirmada." />
              <Tarjeta titulo="Capital en posible pérdida" valor={formatMoney(reporte.riesgo.capitalEnPosiblePerdida)}
                descripcion={`${reporte.riesgo.creditosEnPosiblePerdida} créditos: 60 o más días sin abonar, 30 o más días vencidos, o vencidos que dejaron de abonar.`}
                ayuda="Los días sin abonar no cuentan los domingos. Sirve para priorizar la cobranza; declarar la pérdida es decisión del administrador." />
            </section>

            <ListaGastos titulo="Gastos extraordinarios detectados" gastos={reporte.extraordinarios}
              descripcion="Gastos de las últimas 4 semanas que valen la mitad o más del interés semanal promedio y no son habituales en su tipo (por ejemplo, una compra grande). Se restan en la utilidad neta, no en la operativa. Sueldos y arriendo nunca se marcan." />
            <ListaGastos titulo="Cuadres de caja registrados como gasto" gastos={reporte.ajustesCaja}
              descripcion="Gastos cuyo tipo o comentario dice cuadre o ajuste de caja. No se cuentan como gasto de operación ni como extraordinario." />
            {reporte.gastosPorTipo.length > 0 && (
              <section className="glass rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
                <h2 className="font-semibold text-slate-900 dark:text-white">Gastos de operación por tipo (últimas 4 semanas)</h2>
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {reporte.gastosPorTipo.map((g) => (
                    <li key={g.tipo} className="flex justify-between gap-3 py-2 text-sm">
                      <span className="text-slate-700 dark:text-slate-200">{g.tipo}</span>
                      <span className="tabular-nums text-slate-900 dark:text-white">{formatMoney(g.valor)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
