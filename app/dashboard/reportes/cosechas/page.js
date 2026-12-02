"use client";

import { useEffect, useRef, useState } from "react";
import { FiAlertCircle, FiDownload, FiLayers, FiRefreshCw } from "react-icons/fi";
import { useAuth } from "../../../context/AuthContext";
import { apiFetch } from "../../../utils/api";
import { formatMoney } from "../../../utils/format";
import LoadingSpinner from "@/app/components/LoadingSpinner";
import { IndicatorHelp } from "../utilidad/_components/ReportMetric";
import {
  GRUPOS, OPCIONES_MESES, PARTES, crearCsvCosechas, etiquetaMes, leerRespuestaCosechas, resumirPeriodo,
} from "./cosechas-model.mjs";

const textoPct = (pct) => (pct === null ? "—" : `${pct.toFixed(1)}%`);

function Tarjeta({ titulo, valor, descripcion, ayuda, tono = "text-slate-900 dark:text-white" }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/70">
      <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300">{titulo}</h3>
      <p className={`mt-3 break-words text-2xl font-bold tracking-tight tabular-nums ${tono}`}>{valor}</p>
      <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{descripcion}</p>
      {ayuda && <IndicatorHelp title={titulo}>{ayuda}</IndicatorHelp>}
    </div>
  );
}

export default function ReporteCosechasPage() {
  const { selectedStore, isAuthenticated, loading: authLoading } = useAuth();
  if (authLoading || !isAuthenticated || !selectedStore) return <LoadingSpinner />;
  // La key reinicia el reporte al cambiar de ruta: no quedan datos ni respuestas de la anterior.
  const tienda = selectedStore.tienda;
  return <ReporteCosechas key={`${tienda.id}-${tienda.zona_horaria || ""}`} tienda={tienda} />;
}

function ReporteCosechas({ tienda }) {
  const tiendaId = tienda.id;
  const [meses, setMeses] = useState(12);
  const [grupo, setGrupo] = useState("total");
  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const solicitudRef = useRef(0);

  // Al desmontar, las respuestas pendientes se ignoran.
  useEffect(() => () => { solicitudRef.current += 1; }, []);

  async function generar(event) {
    event?.preventDefault();
    if (cargando) return;
    const solicitud = ++solicitudRef.current;
    setCargando(true);
    setError("");
    setReporte(null);
    try {
      const res = await apiFetch(`/tiendas/reportes/cosechas/t/${tiendaId}/?meses=${meses}`);
      if (res.status === 401 || res.status === 403) throw new Error("No tienes acceso al reporte de esta ruta.");
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message || "No se pudo consultar el reporte de cosechas.");
      }
      const datos = leerRespuestaCosechas(await res.json(), tiendaId);
      if (solicitud === solicitudRef.current) setReporte({ ...datos, mesesPedidos: meses });
    } catch (err) {
      if (solicitud === solicitudRef.current) setError(err.message || "No se pudo consultar el reporte de cosechas.");
    } finally {
      if (solicitud === solicitudRef.current) setCargando(false);
    }
  }

  function exportar() {
    if (!reporte) return;
    const csv = crearCsvCosechas(reporte, grupo, tienda.nombre);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `cosechas_ruta_${reporte.tiendaId}_${reporte.hoy}_${grupo}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  const modificado = reporte && reporte.mesesPedidos !== meses;
  const periodo = reporte ? resumirPeriodo(reporte, grupo) : null;
  const resultadoTono = periodo && periodo.resultado < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400";

  return (
    <div className="mx-auto w-full max-w-7xl pb-12">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400">{tienda.nombre}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white md:text-3xl">Cosechas por mes de origen</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Qué pasó con lo que se prestó cada mes: cuánto se recuperó, cuánto se renovó, cuánto sigue pendiente y cuánto se
            perdió. Sirve para saber qué meses prestaron bien y cuáles no.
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
          <div className="min-w-0 sm:w-56">
            <label htmlFor="cosechas-meses" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Meses de origen</label>
            <select id="cosechas-meses" value={meses} onChange={(e) => setMeses(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              {OPCIONES_MESES.map((n) => <option key={n} value={n}>Últimos {n} meses</option>)}
            </select>
          </div>
          <button type="submit" disabled={cargando} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{cargando ? "Consultando…" : "Generar reporte"}</button>
        </div>
        <p className="mt-3 text-sm text-slate-400">Incluye el mes actual. Todo se mide con lo cobrado hasta hoy.</p>
      </form>

      {error && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          <FiAlertCircle className="mt-0.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}
      {modificado && <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">Cambiaste los meses. El reporte sigue mostrando lo anterior hasta que pulses Generar reporte.</p>}

      <div aria-live="polite" aria-busy={cargando}>
        {cargando ? (
          <div className="py-16 text-center text-sm text-slate-500">Revisando los créditos de cada mes…</div>
        ) : !reporte ? (
          <div className="glass rounded-2xl border border-slate-200 px-6 py-16 text-center dark:border-slate-800">
            <FiLayers size={32} className="mx-auto mb-4 text-slate-400" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-slate-700 dark:text-slate-200">Elige cuántos meses quieres revisar</h2>
            <p className="mt-2 text-sm text-slate-500">Genera el reporte para ver el resultado de los créditos de cada mes.</p>
          </div>
        ) : (
          <>
            <div role="radiogroup" aria-label="Créditos a mostrar" className="mb-4 inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm dark:border-slate-700 dark:bg-slate-900">
              {GRUPOS.map((g) => (
                <button key={g.clave} type="button" role="radio" aria-checked={grupo === g.clave} onClick={() => setGrupo(g.clave)}
                  className={`rounded-lg px-3 py-1.5 font-medium ${grupo === g.clave ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-indigo-600 dark:text-slate-300"}`}>
                  {g.etiqueta}
                </button>
              ))}
            </div>
            {grupo === "renovaciones" && (
              <p className="mb-4 text-sm text-slate-500">Una renovación no saca dinero de la caja: su capital es el saldo del crédito anterior (incluye el interés que no se cobró).</p>
            )}

            <section aria-label="Resumen del período" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
              <Tarjeta titulo="Capital prestado" valor={formatMoney(periodo.capital)}
                descripcion={`${periodo.creditos} créditos en ${reporte.meses} meses`}
                ayuda="Suma del valor prestado de los créditos desembolsados en los meses elegidos. En Renovaciones es el saldo refinanciado, no dinero que salió de la caja." />
              <Tarjeta titulo="Recuperado" valor={textoPct(periodo.pct.recuperado)}
                descripcion={`${formatMoney(periodo.recuperado)} de capital ya cobrado`}
                ayuda="Cobros reales aplicados primero al capital, igual que el reporte de Utilidad. El recaudo de renovación no cuenta como cobro." />
              <Tarjeta titulo="Con atraso hoy" valor={textoPct(periodo.pct.conAtraso)} tono="text-amber-600 dark:text-amber-400"
                descripcion={`${formatMoney(periodo.conAtraso)} de capital que no va al día`}
                ayuda="Capital aún no recuperado de créditos activos que van atrasados, dejaron de pagar o pasaron su fecha final: los mismos grupos del dashboard y de Cartera." />
              <Tarjeta titulo="Perdido" valor={textoPct(periodo.pct.perdido)} tono="text-rose-600 dark:text-rose-400"
                descripcion={`${formatMoney(periodo.perdido)} · ${periodo.perdidos} créditos en pérdida`}
                ayuda="Capital que no se recuperó de créditos declarados en pérdida, más el de créditos cerrados como pagados sin renovar ni cobrar completo (descuentos)." />
              <Tarjeta titulo="Resultado" valor={formatMoney(periodo.resultado)} tono={resultadoTono}
                descripcion={`${textoPct(periodo.pct.resultado)} del capital · interés cobrado ${formatMoney(periodo.interesCobrado)}`}
                ayuda="Interés efectivamente cobrado menos el capital perdido. No incluye gastos de la ruta. Las cosechas recientes todavía tienen interés por cobrar, así que su resultado sigue creciendo." />
            </section>

            <section className="glass mb-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-white">Qué pasó con el capital de cada mes</h2>
              <p className="mt-1 text-sm text-slate-500">Cada barra es el 100 % de lo prestado ese mes. A la derecha, el resultado sobre el capital.</p>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300" aria-label="Leyenda">
                {PARTES.map((p) => <li key={p.clave} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded-sm ${p.color}`} />{p.etiqueta}</li>)}
              </ul>
              <ul className="mt-4 space-y-2.5">
                {reporte.cosechas.map((c) => {
                  const g = c.grupos[grupo];
                  return (
                    <li key={c.mes} className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-3 text-sm sm:grid-cols-[8rem_1fr_4rem]">
                      <span className="text-slate-600 dark:text-slate-300">{etiquetaMes(c.mes)}{c.enCurso && <span className="block text-xs text-slate-400">en curso</span>}</span>
                      {g.capital > 0 ? (
                        <div className="flex h-4 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img"
                          aria-label={`${etiquetaMes(c.mes)}: ${textoPct(g.pct.recuperado)} recuperado, ${textoPct(g.pct.conAtraso)} con atraso, ${textoPct(g.pct.perdido)} perdido`}>
                          {PARTES.map((p) => <div key={p.clave} className={`h-full ${p.color}`} style={{ width: `${g.pct[p.clave] ?? 0}%` }} />)}
                        </div>
                      ) : <span className="text-xs text-slate-400">Sin créditos</span>}
                      <span className={`text-right font-semibold tabular-nums ${g.resultado < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>{textoPct(g.pct.resultado)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="glass overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <h2 className="font-semibold text-slate-900 dark:text-white">Detalle por mes de origen</h2>
                <p className="text-sm text-slate-500">Capital de los créditos de cada mes, a hoy.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/60">
                    <tr>
                      <th className="px-4 py-3">Mes</th><th className="px-3 py-3 text-right">Prestado</th><th className="px-3 py-3 text-right">Recuperado</th>
                      <th className="px-3 py-3 text-right">Renovado</th><th className="px-3 py-3 text-right">Por cobrar al día</th>
                      <th className="px-3 py-3 text-right">Con atraso</th><th className="px-3 py-3 text-right">Perdido</th>
                      <th className="px-3 py-3 text-right">Interés cobrado</th><th className="px-3 py-3 text-right">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reporte.cosechas.map((c) => {
                      const g = c.grupos[grupo];
                      const celda = (valor, pct) => (valor ? <>{formatMoney(valor)} <span className="text-xs text-slate-400">{textoPct(pct)}</span></> : "—");
                      return (
                        <tr key={c.mes}>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800 dark:text-slate-200">{etiquetaMes(c.mes)} <span className="text-xs font-normal text-slate-400">({g.creditos})</span></td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{g.capital ? formatMoney(g.capital) : "—"}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{celda(g.recuperado, g.pct.recuperado)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{celda(g.renovado, g.pct.renovado)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{celda(g.alDia, g.pct.alDia)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-amber-700 dark:text-amber-400">{celda(g.conAtraso, g.pct.conAtraso)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-rose-700 dark:text-rose-400">{celda(g.perdido, g.pct.perdido)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{g.interesCobrado ? formatMoney(g.interesCobrado) : "—"}</td>
                          <td className={`whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums ${g.resultado < 0 ? "text-rose-600 dark:text-rose-400" : ""}`}>{g.capital ? formatMoney(g.resultado) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
                Lo renovado sigue vivo en un crédito nuevo, que aparece en el mes en que se renovó. Entre paréntesis, número de créditos.
                Resultado = interés cobrado − capital perdido (sin gastos).
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
