"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { FiAlertCircle, FiAlertTriangle, FiArrowDown, FiArrowRight, FiArrowUp, FiGrid, FiRefreshCw } from "react-icons/fi";
import { useAuth } from "../../../context/AuthContext";
import { apiFetch, getApiError } from "../../../utils/api";
import { formatDate, formatMoney } from "../../../utils/format";
import LoadingSpinner from "@/app/components/LoadingSpinner";
import { IndicatorHelp } from "../utilidad/_components/ReportMetric";
import { AVISOS, ORDENES, leerMisRutas, ordenarRutas, resumenRutas } from "./rutas-model.mjs";

const pct = (v) => (v === null ? "—" : `${v.toFixed(1)}%`);

function Cambio({ valor, sufijo = "" }) {
  if (valor === null) return <span className="text-slate-400">sin base{sufijo}</span>;
  const sube = valor > 0;
  const color = valor === 0 ? "text-slate-500" : sube ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400";
  return (
    <span className={`inline-flex items-center gap-0.5 whitespace-nowrap font-semibold tabular-nums ${color}`}>
      {valor !== 0 && (sube ? <FiArrowUp aria-hidden="true" /> : <FiArrowDown aria-hidden="true" />)}
      {sube ? "+" : ""}{valor.toFixed(1)}%{sufijo}
    </span>
  );
}

function Dato({ etiqueta, children }) {
  return (
    <div className="py-2">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{etiqueta}</dt>
      <dd className="mt-0.5 min-w-0 text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}

function TarjetaRuta({ ruta, actual, abriendo, onAbrir }) {
  const r = ruta;
  const colorRent = r.rentabilidad === null ? "text-slate-400" : r.rentabilidad < 0 ? "text-rose-600 dark:text-rose-400" : "text-indigo-700 dark:text-indigo-300";
  return (
    <article className="glass flex min-w-0 flex-col rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{r.nombre}</h2>
          {actual && <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">Ruta abierta ahora</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-2xl font-bold tabular-nums ${colorRent}`}>{pct(r.rentabilidad)}</p>
          <p className="text-xs text-slate-500">rentabilidad mensual</p>
        </div>
      </header>

      {r.avisos.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Avisos">
          {r.avisos.map((a) => (
            <li key={a} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${AVISOS[a].grave
              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"}`}>
              <FiAlertTriangle aria-hidden="true" />{AVISOS[a].texto}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">Sin avisos</p>
      )}

      <dl className="mt-3 flex-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">
        <Dato etiqueta="Utilidad (4 semanas)">
          <span className={`font-semibold tabular-nums ${r.utilidad4 < 0 ? "text-rose-600 dark:text-rose-400" : ""}`}>{formatMoney(r.utilidad4)}</span>
          <span className="ml-2 text-xs"><Cambio valor={r.cambioUtilidad} sufijo=" vs 4 anteriores" /></span>
        </Dato>
        <Dato etiqueta="Retirado (8 semanas)">
          <span className="tabular-nums">{formatMoney(r.retiros8)}</span>
          {r.utilidad8 > 0
            ? <span className="text-xs text-slate-500"> de {formatMoney(r.utilidad8)} ganado</span>
            : <span className="text-xs text-slate-500"> · la ruta no ganó en esas 8 semanas (resultado {formatMoney(r.utilidad8)})</span>}
          {r.retirosSobreUtilidad !== null && r.retiros8 > 0 && (
            <span className={`ml-1 text-xs font-semibold ${r.retirosSobreUtilidad > 100 ? "text-rose-600 dark:text-rose-400" : "text-slate-500"}`}>({r.retirosSobreUtilidad.toFixed(0)}%)</span>
          )}
        </Dato>
        <Dato etiqueta="Capital en la calle">
          <span className="font-semibold tabular-nums">{formatMoney(r.capital.hoy)}</span>
          <span className="block text-xs">
            <Cambio valor={r.capital.cambio4} sufijo=" en 4 sem." /> · <Cambio valor={r.capital.cambio12} sufijo=" en 12 sem." />
          </span>
        </Dato>
        <Dato etiqueta="Prestado (4 semanas)">
          <span className="tabular-nums">{formatMoney(r.prestado4)}</span>
          <span className="text-xs text-slate-500"> · antes {formatMoney(r.prestado4Anterior)}</span>
        </Dato>
        <Dato etiqueta="Caja al cierre">
          {r.caja === null ? <span className="text-slate-400">sin registro de caja</span> : (
            <>
              <span className={`tabular-nums ${r.caja < 0 ? "font-semibold text-rose-600 dark:text-rose-400" : ""}`}>{formatMoney(r.caja)}</span>
              {r.caja >= 0 && r.cajaDias !== null && <span className="text-xs text-slate-500"> · {r.cajaDias.toFixed(1)} días de cobro</span>}
            </>
          )}
        </Dato>
        <Dato etiqueta="Cartera con atraso">
          <span className="tabular-nums">{pct(r.conAtraso)}</span>
          <span className="text-xs text-slate-500"> · hace 4 semanas {pct(r.conAtrasoHace4)}</span>
        </Dato>
      </dl>

      <button type="button" onClick={() => onAbrir(r)} disabled={abriendo}
        className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-900 dark:text-indigo-300 dark:hover:bg-indigo-950/40">
        {abriendo ? "Abriendo…" : <>Ver rentabilidad de {r.nombre}<FiArrowRight aria-hidden="true" /></>}
      </button>
    </article>
  );
}

export default function TodasMisRutasPage() {
  const { selectedStore, selectStore, user, isAuthenticated, loading: authLoading } = useAuth();
  const router = useRouter();
  const [rutas, setRutas] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [orden, setOrden] = useState("avisos");
  const [abriendo, setAbriendo] = useState(null);
  const [version, setVersion] = useState(0);

  // La consulta vive en el efecto y solo cambia el estado al responder; «recargar» sube la versión.
  useEffect(() => {
    if (authLoading || !isAuthenticated) return undefined;
    let vigente = true;
    apiFetch("/tiendas/reportes/mis-rutas/")
      .then(async (res) => {
        if (!res.ok) throw new Error(await getApiError(res, "No se pudieron cargar tus rutas."));
        return leerMisRutas(await res.json());
      })
      .then((datos) => { if (vigente) { setRutas(datos); setError(""); } })
      .catch((err) => { if (vigente) setError(err.message || "No se pudieron cargar tus rutas."); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [authLoading, isAuthenticated, version]);

  function recargar() {
    setCargando(true);
    setError("");
    setVersion((v) => v + 1);
  }

  // Abre la ruta (igual que el selector de rutas) y su reporte de rentabilidad con 12 semanas.
  async function abrir(ruta) {
    const destino = "/dashboard/reportes/rentabilidad?semanas=12&generar=1";
    if (String(selectedStore?.tienda?.id) === String(ruta.id)) {
      router.push(destino);
      return;
    }
    setAbriendo(ruta.id);
    try {
      const res = await apiFetch(`/tiendas/detail/admin/${ruta.id}/`, { cache: "no-store" });
      if (!res.ok) throw new Error(await getApiError(res, "No se pudo abrir esta ruta."));
      const fresh = await res.json();
      selectStore(fresh);
      toast.success(`Accediendo a ${ruta.nombre}`, { autoClose: 1500 });
      router.push(fresh.vencida_manualmente && !user?.is_superuser ? "/dashboard/membresias" : destino);
    } catch (err) {
      toast.error(err.message || "No se pudo abrir esta ruta.");
    } finally {
      setAbriendo(null);
    }
  }

  if (authLoading || !isAuthenticated) return <LoadingSpinner />;
  const lista = rutas ? ordenarRutas(rutas, orden) : [];
  const resumen = rutas ? resumenRutas(rutas) : null;
  const fechas = rutas ? [...new Set(rutas.map((r) => r.hasta))] : [];

  return (
    <div className="mx-auto w-full max-w-7xl pb-12">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white md:text-3xl">Todas mis rutas</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Cómo va cada ruta que administras, con los mismos cálculos del reporte de Rentabilidad. Los montos de cada
            ruta están en su propia moneda: compáralas por los porcentajes, no sumes sus montos.
          </p>
        </div>
        <button type="button" onClick={recargar} disabled={cargando} aria-label="Actualizar" className="rounded-xl border border-slate-200 bg-white p-3 text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <FiRefreshCw className={cargando ? "animate-spin" : ""} aria-hidden="true" />
        </button>
      </header>

      {error && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}

      <div aria-live="polite" aria-busy={cargando}>
        {!rutas ? (
          cargando ? <div className="py-16 text-center text-sm text-slate-500">Revisando tus rutas…</div> : null
        ) : rutas.length === 0 ? (
          <div className="glass rounded-2xl border border-slate-200 px-6 py-16 text-center dark:border-slate-800">
            <FiGrid size={32} className="mx-auto mb-4 text-slate-400" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-slate-700 dark:text-slate-200">No administras rutas activas</h2>
            <p className="mt-2 text-sm text-slate-500">Aquí aparecen las rutas donde eres administrador.</p>
          </div>
        ) : (
          <>
            <section className="glass mb-6 flex flex-col gap-4 rounded-2xl border border-slate-200 p-5 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  {resumen.total} {resumen.total === 1 ? "ruta" : "rutas"} · {resumen.conAvisos === 0 ? "ninguna con avisos"
                    : `${resumen.conAvisos} con avisos${resumen.conAvisosGraves ? ` (${resumen.conAvisosGraves} importantes)` : ""}`}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Cifras al cierre {fechas.length === 1 ? `del ${formatDate(fechas[0])}` : "de ayer de cada ruta"}, último día completo.
                </p>
                <IndicatorHelp title="Cómo leer esta vista" formula="rentabilidad mensual = utilidad (4 semanas) ÷ (capital en la calle + caja)">
                  La utilidad es el interés efectivamente cobrado (cada pago recupera primero el capital) menos los gastos.
                  Prestar no es un gasto y retirar no es un gasto, pero si se retira más de lo que se gana la ruta se queda
                  con menos plata prestada y el mes siguiente cobra menos interés. «Cartera con atraso» es el saldo de los
                  créditos que no están al día.
                </IndicatorHelp>
              </div>
              <div className="sm:w-64">
                <label htmlFor="rutas-orden" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Ordenar</label>
                <select id="rutas-orden" value={orden} onChange={(e) => setOrden(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 focus:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  {ORDENES.map((o) => <option key={o.clave} value={o.clave}>{o.etiqueta}</option>)}
                </select>
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {lista.map((r) => (
                <TarjetaRuta key={r.id} ruta={r} actual={String(selectedStore?.tienda?.id) === String(r.id)}
                  abriendo={abriendo === r.id} onAbrir={abrir} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
