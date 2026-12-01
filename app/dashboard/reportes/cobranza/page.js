"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FiAlertCircle, FiCheckCircle, FiDownload, FiRefreshCw, FiUsers, FiX } from "react-icons/fi";
import { useAuth } from "../../../context/AuthContext";
import { apiFetch } from "../../../utils/api";
import { formatDate, formatMoney } from "../../../utils/format";
import { getAppDateString, shiftAppDate } from "../../../utils/datetime";
import LoadingSpinner from "@/app/components/LoadingSpinner";
import FallasDelDia from "./FallasDelDia";
import { IndicatorHelp } from "../utilidad/_components/ReportMetric";
import {
  ESTADOS, crearCsvCobranza, filtrarCreditos, leerRespuestaCobranza, nivelCumplimiento, validarPeriodo,
} from "./cobranza-model.mjs";

const COLORES = {
  bueno: { texto: "text-emerald-600 dark:text-emerald-400", barra: "bg-emerald-500" },
  regular: { texto: "text-amber-600 dark:text-amber-400", barra: "bg-amber-500" },
  bajo: { texto: "text-rose-600 dark:text-rose-400", barra: "bg-rose-500" },
  sin_dato: { texto: "text-slate-400", barra: "bg-slate-300 dark:bg-slate-700" },
};
const COLOR_ESTADO = {
  sin_registro: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
  sin_abono: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  adelantado: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
  con_abono: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
};

const fechaCorta = (fecha) => formatDate(fecha, { weekday: "short", day: "numeric", month: "short" });
const textoPct = (pct) => (pct === null ? "—" : `${pct.toFixed(1)}%`);

function Cumplimiento({ pct, grande = false }) {
  const color = COLORES[nivelCumplimiento(pct)];
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className={`h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${grande ? "min-w-24" : "min-w-12"}`}>
        <div className={`h-full rounded-full ${color.barra}`} style={{ width: `${Math.min(pct ?? 0, 100)}%` }} />
      </div>
      <span className={`shrink-0 text-sm font-semibold tabular-nums ${color.texto}`}>{textoPct(pct)}</span>
    </div>
  );
}

function Tarjeta({ titulo, valor, descripcion, ayuda, formula, children }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
      <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300">{titulo}</h3>
      {valor !== undefined && <p className="mt-3 break-words text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">{valor}</p>}
      {children}
      <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{descripcion}</p>
      {ayuda && <IndicatorHelp title={titulo} formula={formula}>{ayuda}</IndicatorHelp>}
    </div>
  );
}

export default function ReporteCobranzaPage() {
  const { selectedStore, isAuthenticated, loading: authLoading } = useAuth();
  if (authLoading || !isAuthenticated || !selectedStore) return <LoadingSpinner />;
  // La key reinicia el reporte al cambiar de ruta: no quedan datos ni respuestas de la anterior.
  const tienda = selectedStore.tienda;
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <VistasCobranza key={`${tienda.id}-${tienda.zona_horaria || ""}`} tienda={tienda} />
    </Suspense>
  );
}

const VISTAS = [
  { clave: "cumplimiento", etiqueta: "Cumplimiento" },
  { clave: "fallas", etiqueta: "Fallas del día" },
];

// Dos pestañas: el cumplimiento del período y las visitas fallidas de una jornada (antes Reportes → Visitas,
// que ahora redirige aquí con ?vista=fallas). Cada pestaña conserva su estado al cambiar de una a otra.
function VistasCobranza({ tienda }) {
  const params = useSearchParams();
  const [vista, setVista] = useState(() => (params.get("vista") === "fallas" ? "fallas" : "cumplimiento"));
  const [fallasAbierta, setFallasAbierta] = useState(vista === "fallas");

  function elegir(clave) {
    setVista(clave);
    if (clave === "fallas") setFallasAbierta(true);
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-12">
      <div className="mb-6">
        <p className="mb-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400">{tienda.nombre}</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white md:text-3xl">Cobranza</h1>
        <div role="tablist" aria-label="Vistas de cobranza" className="mt-4 inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm dark:border-slate-700 dark:bg-slate-900">
          {VISTAS.map((v) => (
            <button key={v.clave} id={`tab-${v.clave}`} type="button" role="tab" aria-selected={vista === v.clave} aria-controls={`panel-${v.clave}`}
              onClick={() => elegir(v.clave)}
              className={`rounded-lg px-4 py-2 font-medium ${vista === v.clave ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-indigo-600 dark:text-slate-300"}`}>
              {v.etiqueta}
            </button>
          ))}
        </div>
      </div>
      <div id="panel-cumplimiento" role="tabpanel" aria-labelledby="tab-cumplimiento" hidden={vista !== "cumplimiento"}>
        <ReporteCobranza tienda={tienda} />
      </div>
      {fallasAbierta && (
        <div id="panel-fallas" role="tabpanel" aria-labelledby="tab-fallas" hidden={vista !== "fallas"}>
          <FallasDelDia tienda={tienda} />
        </div>
      )}
    </div>
  );
}

function ReporteCobranza({ tienda }) {
  const tiendaId = tienda.id;
  const zonaHoraria = tienda.zona_horaria;
  const [desde, setDesde] = useState(() => shiftAppDate(getAppDateString(0, new Date(), zonaHoraria), -6));
  const [hasta, setHasta] = useState(() => getAppDateString(0, new Date(), zonaHoraria));
  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [diaAbierto, setDiaAbierto] = useState(null);   // { fecha, creditos, cargando, error }
  const [filtroEstado, setFiltroEstado] = useState("pendientes");
  const solicitudRef = useRef(0);
  const detalleRef = useRef(0);

  // Al desmontar, las respuestas pendientes se ignoran.
  useEffect(() => () => { solicitudRef.current += 1; detalleRef.current += 1; }, []);

  const consultar = async (inicio, fin) => {
    const res = await apiFetch(`/tiendas/reportes/cobranza/${inicio}/${fin}/t/${tiendaId}/`);
    if (res.status === 401 || res.status === 403) throw new Error("No tienes acceso al reporte de esta ruta.");
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.message || "No se pudo consultar el reporte de cobranza.");
    }
    return leerRespuestaCobranza(await res.json(), inicio, fin, tiendaId);
  };

  async function generar(event) {
    event?.preventDefault();
    if (!tiendaId || cargando) return;
    const hoy = getAppDateString(0, new Date(), zonaHoraria);
    const invalido = validarPeriodo(desde, hasta, hoy);
    if (invalido) { setError(invalido); return; }
    const solicitud = ++solicitudRef.current;
    detalleRef.current += 1;
    setCargando(true);
    setError("");
    setReporte(null);
    setDiaAbierto(null);
    try {
      const datos = await consultar(desde, hasta);
      if (solicitud === solicitudRef.current) setReporte(datos);
    } catch (err) {
      if (solicitud === solicitudRef.current) setError(err.message || "No se pudo consultar el reporte de cobranza.");
    } finally {
      if (solicitud === solicitudRef.current) setCargando(false);
    }
  }

  async function verClientes(fecha) {
    const solicitud = ++detalleRef.current;
    setFiltroEstado("pendientes");
    setDiaAbierto({ fecha, creditos: null, cargando: true, error: "" });
    try {
      const datos = await consultar(fecha, fecha);
      if (solicitud === detalleRef.current) setDiaAbierto({ fecha, creditos: datos.creditos || [], cargando: false, error: "" });
    } catch (err) {
      if (solicitud === detalleRef.current) setDiaAbierto({ fecha, creditos: null, cargando: false, error: err.message });
    }
  }

  function aplicarRango(dias) {
    const hoy = getAppDateString(0, new Date(), zonaHoraria);
    setDesde(dias === "mes" ? `${hoy.slice(0, 8)}01` : shiftAppDate(hoy, -(dias - 1)));
    setHasta(hoy);
  }

  function exportar() {
    if (!reporte) return;
    const url = URL.createObjectURL(new Blob([crearCsvCobranza(reporte, tienda.nombre)], { type: "text/csv;charset=utf-8;" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `cobranza_ruta_${reporte.tiendaId}_${reporte.inicio}_${reporte.fin}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  const hoy = getAppDateString(0, new Date(), zonaHoraria);
  const visible = reporte;
  const t = visible?.totales;
  const filtrosModificados = visible && (visible.inicio !== desde || visible.fin !== hasta);
  const diasConCobro = visible ? visible.dias.filter((d) => !d.sinCobro) : [];
  const creditosVisibles = filtrarCreditos(diaAbierto?.creditos, filtroEstado);
  const tieneClientes = (d) => d.programados > 0 || d.vencidos.programados > 0;

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Compara las cuotas que había que cobrar cada día con lo que realmente se cobró, y muestra a qué clientes no se visitó.
            El domingo no tiene cuota: si un cliente paga ese día, cuenta como adelanto.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={generar} disabled={cargando} aria-label="Actualizar reporte" className="rounded-xl border border-slate-200 bg-white p-3 text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <FiRefreshCw className={cargando ? "animate-spin" : ""} aria-hidden="true" />
          </button>
          {visible && (
            <button type="button" onClick={exportar} className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
              <FiDownload aria-hidden="true" />Exportar CSV
            </button>
          )}
        </div>
      </header>

      <form onSubmit={generar} className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="cobranza-desde" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Desde</label>
            <input id="cobranza-desde" type="date" required max={hoy} value={desde} onChange={(e) => setDesde(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="cobranza-hasta" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Hasta</label>
            <input id="cobranza-hasta" type="date" required max={hoy} value={hasta} onChange={(e) => setHasta(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>
          <button type="submit" disabled={cargando} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{cargando ? "Consultando…" : "Generar reporte"}</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {[["Hoy", 1], ["Últimos 7 días", 7], ["Últimos 14 días", 14], ["Este mes", "mes"]].map(([texto, dias]) => (
            <button key={texto} type="button" onClick={() => aplicarRango(dias)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300">{texto}</button>
          ))}
          <span className="self-center text-slate-400">Máximo 31 días.</span>
        </div>
      </form>

      {error && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}
      {filtrosModificados && <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">Cambiaste las fechas. El reporte sigue mostrando el período anterior hasta que pulses Generar reporte.</p>}

      <div aria-live="polite" aria-busy={cargando}>
        {cargando ? (
          <div className="py-16 text-center text-sm text-slate-500">Calculando la cobranza de cada día…</div>
        ) : !visible ? (
          <div className="glass rounded-2xl border border-slate-200 px-6 py-16 text-center dark:border-slate-800">
            <FiCheckCircle size={32} className="mx-auto mb-4 text-slate-400" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-slate-700 dark:text-slate-200">Selecciona el período que quieres revisar</h2>
            <p className="mt-2 text-sm text-slate-500">Genera el reporte para ver el cumplimiento de cobro de la ruta.</p>
          </div>
        ) : (
          <>
            {visible.dias.some((d) => d.enCurso) && (
              <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                El día de hoy sigue en curso: su cumplimiento puede subir a medida que se registren los cobros.
              </p>
            )}

            <section aria-label="Resumen del período" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tarjeta titulo="Cumplimiento de cobro" descripcion={`${formatMoney(t.cobrado_de_cuotas)} de ${formatMoney(t.esperado)} en cuotas de créditos al día`}
                ayuda="Compara lo que pagó cada cliente en el período (incluidos adelantos, pagos del domingo y lo que se puso al día) con sus cuotas del período, sin pasar de lo que debía. Solo créditos que no han pasado su fecha final; los vencidos van aparte."
                formula="cobrado de las cuotas ÷ cuotas a cobrar">
                <div className="mt-3"><p className={`text-3xl font-bold tabular-nums ${COLORES[nivelCumplimiento(t.cumplimientoPct)].texto}`}>{textoPct(t.cumplimientoPct)}</p></div>
              </Tarjeta>
              <Tarjeta titulo="Pendiente de las cuotas" valor={formatMoney(t.pendiente)} descripcion="Lo que faltó cobrar de las cuotas del período a créditos al día."
                ayuda="No es el saldo de la cartera: solo lo que faltó de las cuotas de estas fechas." formula="cuotas a cobrar − cobrado de las cuotas" />
              <Tarjeta titulo="Clientes no visitados" valor={t.no_visitados} descripcion={`${t.sin_pago} visitados sin pago · ${t.con_pago} pagaron · ${t.adelantados} cubiertos por adelanto`}
                ayuda="Suma de todos los días: un cliente cuenta una vez por cada día en que tenía cuota y no se registró ni pago ni visita. Si ya había pagado por adelantado, cuenta como cubierto por adelanto." />
              <Tarjeta titulo="Recaudo total" valor={formatMoney(t.recaudo)} descripcion="Todo lo registrado en el período, incluidos domingos y créditos vencidos."
                ayuda="Suma de los pagos registrados en la ruta en estas fechas, sin renovaciones. Puede ser mayor que lo cobrado de las cuotas por adelantos y abonos a créditos vencidos." />
            </section>

            {(t.vencidos.programados > 0 || t.vencidos.cobrado > 0) && (
              <section aria-label="Créditos vencidos" className="mb-6 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <h2 className="font-semibold text-slate-900 dark:text-white">Créditos vencidos (aparte)</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Pasaron su fecha final y siguen con saldo. No entran en el cumplimiento para no esconder cómo va la cartera al día.
                </p>
                <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div><dt className="text-slate-500">Cobrado a vencidos</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{formatMoney(t.vencidos.cobrado)}</dd></div>
                  <div><dt className="text-slate-500">Visitas que pagaron</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{t.vencidos.con_pago}</dd></div>
                  <div><dt className="text-slate-500">Visitados sin pago</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{t.vencidos.sin_pago}</dd></div>
                  <div><dt className="text-slate-500">No visitados</dt><dd className={`mt-1 text-lg font-semibold tabular-nums ${t.vencidos.no_visitados ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>{t.vencidos.no_visitados}</dd></div>
                </dl>
              </section>
            )}

            <section className="glass mb-6 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <h2 className="font-semibold text-slate-900 dark:text-white">Día por día</h2>
                <p className="text-sm text-slate-500">{diasConCobro.length} de {visible.dias.length} días de cobro (el domingo no tiene cuota). Cada día usa primero lo que el cliente tenía a favor. Toca un día para ver sus clientes.</p>
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/60">
                    <tr>
                      <th className="px-5 py-3">Fecha</th><th className="px-3 py-3 text-right">A cobrar</th><th className="px-3 py-3 text-right">Cobrado</th>
                      <th className="px-3 py-3">Cumplimiento</th>
                      <th className="px-3 py-3 text-right">Pagaron</th><th className="px-3 py-3 text-right">Adelanto</th><th className="px-3 py-3 text-right">Sin pago</th><th className="px-3 py-3 text-right">No visitados</th><th className="px-3 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visible.dias.map((d) => (
                      <tr key={d.fecha} className={diaAbierto?.fecha === d.fecha ? "bg-indigo-50/60 dark:bg-indigo-950/30" : ""}>
                        <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-800 dark:text-slate-200">{fechaCorta(d.fecha)}{d.enCurso && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">en curso</span>}{d.sinCobro && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500 dark:bg-slate-800">sin cobro</span>}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatMoney(d.esperado)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatMoney(d.cobrado_de_cuotas)}</td>
                        <td className="w-44 px-4 py-3">
                          {d.sinCobro
                            ? <span className="text-xs text-slate-500">{d.recaudo > 0 ? `Pagos ${formatMoney(d.recaudo)} (adelanto)` : "Sin cuotas"}</span>
                            : <Cumplimiento pct={d.cumplimientoPct} />}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{d.con_pago}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{d.adelantados}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{d.sin_pago}</td>
                        <td className={`px-4 py-3 text-right tabular-nums ${d.no_visitados ? "font-semibold text-rose-600 dark:text-rose-400" : ""}`}>{d.no_visitados}</td>
                        <td className="px-3 py-3 text-right">
                          {tieneClientes(d) && <button type="button" onClick={() => verClientes(d.fecha)} className="whitespace-nowrap font-medium text-indigo-600 hover:underline dark:text-indigo-400">Ver clientes</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                {visible.dias.map((d) => (
                  <li key={d.fecha} className="px-4 py-4">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="font-medium text-slate-800 dark:text-slate-200">{fechaCorta(d.fecha)}{d.enCurso && <span className="ml-2 text-xs text-amber-600">en curso</span>}{d.sinCobro && <span className="ml-2 text-xs text-slate-500">sin cobro</span>}</p>
                      {tieneClientes(d) && <button type="button" onClick={() => verClientes(d.fecha)} className="text-sm font-medium text-indigo-600 dark:text-indigo-400">Ver clientes</button>}
                    </div>
                    {d.sinCobro ? (
                      <p className="text-sm text-slate-500">Sin cuotas. Pagos registrados: {formatMoney(d.recaudo)} (cuentan como adelanto).</p>
                    ) : (
                      <>
                        <Cumplimiento pct={d.cumplimientoPct} grande />
                        <p className="mt-2 text-sm text-slate-500">{formatMoney(d.cobrado_de_cuotas)} de {formatMoney(d.esperado)} · {d.con_pago} pagaron · {d.adelantados} por adelanto · {d.sin_pago} sin pago · <span className={d.no_visitados ? "font-semibold text-rose-600" : ""}>{d.no_visitados} no visitados</span></p>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            {diaAbierto && (
              <section className="glass rounded-2xl border border-slate-200 dark:border-slate-800" aria-label={`Clientes del ${fechaCorta(diaAbierto.fecha)}`}>
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                  <div>
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white"><FiUsers aria-hidden="true" />Clientes del {fechaCorta(diaAbierto.fecha)}</h2>
                    <p className="text-sm text-slate-500">Los créditos que tenían cuota ese día. Los vencidos aparecen en su propio filtro.</p>
                  </div>
                  <button type="button" onClick={() => { detalleRef.current += 1; setDiaAbierto(null); }} aria-label="Cerrar lista de clientes" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><FiX aria-hidden="true" /></button>
                </div>
                {diaAbierto.cargando ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-500">Consultando los clientes…</p>
                ) : diaAbierto.error ? (
                  <p role="alert" className="px-5 py-6 text-sm text-rose-600">{diaAbierto.error}</p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2 px-5 pt-4 text-sm">
                      {[["pendientes", "Sin pago o sin visita"], ["sin_registro", "No visitados"], ["sin_abono", "Visitados sin pago"], ["adelantado", "Por adelanto"], ["con_abono", "Pagaron"], ["vencidos", "Vencidos"], ["todos", "Todos"]].map(([clave, texto]) => (
                        <button key={clave} type="button" onClick={() => setFiltroEstado(clave)} aria-pressed={filtroEstado === clave}
                          className={`rounded-lg border px-3 py-1.5 ${filtroEstado === clave ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300" : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"}`}>
                          {texto}
                        </button>
                      ))}
                    </div>
                    {creditosVisibles.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">No hay clientes en este filtro.</p>
                    ) : (
                      <ul className="divide-y divide-slate-100 px-5 py-2 dark:divide-slate-800">
                        {creditosVisibles.map((c) => (
                          <li key={c.ventaId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <div className="min-w-0">
                              <Link href={`/dashboard/ventas/${c.ventaId}`} className="font-medium text-slate-800 hover:text-indigo-600 dark:text-slate-200">{c.cliente}</Link>
                              <p className="text-sm text-slate-500">Cuota {formatMoney(c.cuota)} · abonó {formatMoney(c.abonado)}{c.pendiente > 0 ? ` · faltó ${formatMoney(c.pendiente)}` : ""}</p>
                            </div>
                            <span className="flex shrink-0 gap-1.5">
                              {c.vencido && <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">Vencido</span>}
                              <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${COLOR_ESTADO[c.estado]}`}>{ESTADOS[c.estado].etiqueta}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
