"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { FiArrowUpRight, FiChevronRight, FiDownload, FiRefreshCw, FiSearch } from "react-icons/fi";
import { useAuth } from "../../../context/AuthContext";
import { apiFetch } from "../../../utils/api";
import { formatMoney } from "../../../utils/format";
import { formatAppTime, getAppDateString } from "../../../utils/datetime";
import LoadingSpinner from "@/app/components/LoadingSpinner";
import { fraseCredito, leerGruposAtencion } from "../../../components/dashboard/dashboard-model.mjs";
import { validateAudit } from "./report-model.mjs";
import { GRUPOS_CARTERA, crearCsvCartera, filtrarCreditos, resumenCartera } from "./grupos-model.mjs";

const panel = "glass rounded-2xl border border-slate-200 dark:border-slate-800 p-5";
const button =
  "rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-semibold disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800";

function Help({ children }) {
  return (
    <details className="text-xs text-slate-500 dark:text-slate-400 mt-2">
      <summary className="cursor-pointer w-fit text-indigo-600 dark:text-indigo-400">Cómo interpretarlo</summary>
      <p className="mt-2 leading-relaxed max-w-2xl">{children}</p>
    </details>
  );
}

function Dato({ titulo, valor, detalle, tono = "", children }) {
  return (
    <article className={panel}>
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</h2>
      <p className={`mt-2 whitespace-nowrap text-2xl font-bold tabular-nums tracking-tight ${tono}`}>{valor}</p>
      {detalle && <p className="mt-1 text-xs text-slate-500">{detalle}</p>}
      {children}
    </article>
  );
}

// Filtros de la lista: los cuatro grupos (mismos del dashboard) y "terminan pronto" dentro de al día.
const FILTROS = [...GRUPOS_CARTERA.map((g) => ({ clave: g.clave, etiqueta: g.etiqueta, ayuda: g.ayuda })),
  { clave: "por_terminar", etiqueta: "Terminan pronto", ayuda: "Van al día y les quedan 3 cuotas o menos: buen momento para ofrecer renovación." }];
const CLAVE_FRASE = { por_terminar: "por_terminar" };

/**
 * Reporte de Cartera: la foto de hoy con la clasificación única de la app (la misma del dashboard,
 * Evolución de la mora y Cosechas). Cada número coincide con la lista que muestra.
 */
export default function CarteraReportPage() {
  const { selectedStore, isAuthenticated, loading: authLoading, user } = useAuth();
  const routeId = selectedStore?.tienda?.id;
  const zona = selectedStore?.tienda?.zona_horaria;
  const isAdmin = Boolean(user?.is_staff || user?.is_superuser);
  const [estado, setEstado] = useState({ cargando: true, error: "", grupos: null, routeId: null, hora: null });
  const [auditState, setAuditState] = useState(null);
  const [filtro, setFiltro] = useState("vencidos");
  const [busqueda, setBusqueda] = useState("");
  const requestId = useRef(0);

  const cargar = useCallback(async () => {
    if (!isAuthenticated || !routeId) return;
    const sequence = ++requestId.current;
    const current = () => sequence === requestId.current;
    setEstado((e) => ({ ...e, cargando: true, error: "" }));
    setAuditState(null);
    // Este control opcional no bloquea la cartera ni transforma errores en "sin casos".
    const audit = isAdmin
      ? (async () => {
          try {
            const res = await apiFetch(`/tiendas/controles/inconsistencias/t/${routeId}/`);
            if (!res.ok) throw new Error("El control de datos no está disponible.");
            const data = validateAudit(await res.json(), routeId);
            if (current()) setAuditState({ routeId, data });
          } catch (e) {
            if (current()) setAuditState({ routeId, error: e.message || "No se pudo consultar el control de datos." });
          }
        })()
      : Promise.resolve();
    try {
      const res = await apiFetch(`/tiendas/dashboard/alertas/t/${routeId}/`);
      if (!res.ok) throw new Error("No se pudo cargar la cartera. Actualiza para intentar de nuevo.");
      const grupos = leerGruposAtencion(await res.json());
      if (!grupos) throw new Error("No se pudo clasificar la cartera. Actualiza para intentar de nuevo.");
      if (current()) setEstado({ cargando: false, error: "", grupos, routeId, hora: new Date() });
    } catch (e) {
      if (current()) setEstado({ cargando: false, error: e.message || "No se pudo cargar la cartera.", grupos: null, routeId, hora: null });
    }
    await audit;
  }, [isAuthenticated, routeId, isAdmin]);

  useEffect(() => {
    const requests = requestId;
    void cargar();
    return () => { requests.current++; };
  }, [cargar]);

  const grupos = estado.routeId === routeId ? estado.grupos : null;
  const cargado = Boolean(grupos) && !estado.cargando;
  const resumen = useMemo(() => (grupos ? resumenCartera(grupos) : null), [grupos]);
  const lista = useMemo(() => (grupos ? filtrarCreditos(grupos, filtro, busqueda) : []), [grupos, filtro, busqueda]);
  const filtroActual = FILTROS.find((f) => f.clave === filtro);
  const audit = auditState?.routeId === routeId ? auditState : null;

  const exportar = () => {
    if (!grupos) return;
    const url = URL.createObjectURL(new Blob([crearCsvCartera(grupos, selectedStore.tienda.nombre)], { type: "text/csv;charset=utf-8;" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `cartera_ruta_${routeId}_${getAppDateString(0, new Date(), zona)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading || !isAuthenticated || !selectedStore) return <LoadingSpinner />;

  return (
    <div className="pb-10 space-y-5 text-slate-800 dark:text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Cartera</h1>
          <p className="mt-1 text-sm text-slate-500">
            {selectedStore.tienda.nombre} ·{" "}
            {cargado ? `${grupos.creditosActivos} créditos activos · actualizado ${formatAppTime(estado.hora, undefined, zona)}` : "Consulta de créditos activos"}
          </p>
        </div>
        <div className="flex gap-2">
          <button className={button} onClick={() => void cargar()} disabled={estado.cargando} aria-label="Actualizar cartera">
            <FiRefreshCw className={estado.cargando ? "inline animate-spin" : "inline"} />
          </button>
          <button className={button} onClick={exportar} disabled={!cargado}>
            <FiDownload className="mr-2 inline" />Exportar CSV
          </button>
        </div>
      </header>

      {estado.cargando && !grupos ? (
        <div role="status" className={panel}>Consultando la cartera de esta ruta…</div>
      ) : estado.error ? (
        <div role="alert" className={`${panel} text-rose-600`}>{estado.error}</div>
      ) : grupos && grupos.creditosActivos === 0 ? (
        <div className={panel}><h2 className="font-semibold">Sin cartera activa</h2><p className="mt-1 text-sm text-slate-500">Esta ruta no tiene créditos con saldo.</p></div>
      ) : grupos && (
        <>
          <section aria-label="Resumen de cartera" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Dato titulo="Por cobrar" valor={formatMoney(resumen.saldo)} detalle={`${resumen.creditos} créditos · capital + interés pendiente`} />
            <Dato titulo="Capital por recuperar" valor={formatMoney(resumen.capital)} detalle="Lo prestado que todavía no vuelve (sin intereses)">
              <Help>Cada abono paga primero el capital y después el interés, igual que el reporte de Utilidad.</Help>
            </Dato>
            <Dato titulo="Con atraso" valor={`${resumen.conAtraso.creditos} de ${resumen.creditos}`} tono={resumen.conAtraso.creditos ? "text-amber-600 dark:text-amber-400" : ""}
              detalle={`Deben ${formatMoney(resumen.conAtraso.saldo)} · fecha final pasada, dejaron de pagar o van atrasados`} />
            <Dato titulo="Terminan pronto" valor={grupos.por_terminar.creditos} tono="text-sky-600 dark:text-sky-400"
              detalle="Van al día y les quedan 3 cuotas o menos: buen momento para ofrecer renovación" />
          </section>

          <section className={panel} aria-label="Composición de la cartera">
            <h2 className="font-bold">Cómo está la cartera</h2>
            <p className="mt-1 text-sm text-slate-500">Porcentaje del saldo por cobrar. Mismos grupos que el dashboard y Evolución de la mora.</p>
            <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img"
              aria-label={GRUPOS_CARTERA.map((g) => `${g.etiqueta} ${resumen.pct[g.clave].toFixed(0)}%`).join(", ")}>
              {[...GRUPOS_CARTERA].reverse().map((g) => <div key={g.clave} className={`h-full ${g.color}`} style={{ width: `${resumen.pct[g.clave]}%` }} />)}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
              {GRUPOS_CARTERA.map((g) => (
                <li key={g.clave}>
                  <button type="button" onClick={() => setFiltro(g.clave)} className="w-full rounded-xl p-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <span className="flex items-center gap-1.5 text-slate-500"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${g.color}`} />{g.etiqueta}</span>
                    <span className="block font-bold tabular-nums">{resumen.pct[g.clave].toFixed(0)}% · {grupos[g.clave].creditos} {grupos[g.clave].creditos === 1 ? "crédito" : "créditos"}</span>
                    <span className="block text-xs tabular-nums text-slate-500">{formatMoney(grupos[g.clave].saldo)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className={panel} aria-label="Créditos por grupo">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Grupo">
              {FILTROS.map((f) => {
                const n = f.clave === "por_terminar" ? grupos.por_terminar.creditos : grupos[f.clave].creditos;
                return (
                  <button key={f.clave} type="button" role="tab" aria-selected={filtro === f.clave} onClick={() => setFiltro(f.clave)}
                    className={`rounded-xl px-3 py-1.5 text-sm font-medium ${filtro === f.clave ? "bg-indigo-600 text-white" : "border border-slate-200 text-slate-600 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"}`}>
                    {f.etiqueta} <span className="tabular-nums opacity-80">{n}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-sm text-slate-500">{filtroActual?.ayuda}</p>
            <div className="relative mt-3 max-w-md">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar cliente o número de crédito"
                aria-label="Buscar en la cartera" className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
            </div>
            {lista.length === 0 ? (
              <p className="mt-6 text-sm text-slate-400">{busqueda ? "Ningún crédito coincide con la búsqueda." : "No hay créditos en este grupo."}</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {lista.map((i) => (
                  <li key={i.venta_id}>
                    <Link href={`/dashboard/ventas/${i.venta_id}`} className="flex items-center gap-3 py-3 hover:text-indigo-600">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium capitalize">{i.cliente}</span>
                        <span className="block text-xs text-slate-500">{fraseCredito(CLAVE_FRASE[filtro] || filtro, i, formatMoney)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block whitespace-nowrap font-semibold tabular-nums">{formatMoney(i.saldo)}</span>
                        <span className="block whitespace-nowrap text-[11px] text-slate-500">capital {formatMoney(i.capital_pendiente)}</span>
                      </span>
                      <FiChevronRight className="shrink-0 text-slate-300" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-400">Primer número: lo que debe (capital + interés). Debajo: el capital que falta recuperar.</p>
          </section>
        </>
      )}
      {isAdmin && cargado && (
        <section className={panel} aria-label="Control de datos de la ruta">
          <h2 className="font-bold">Control de datos de la ruta</h2>
          <Help>
            Detecta diferencias entre saldos, recaudos y otros registros. Son
            casos para revisar, no evidencia de fraude ni pérdidas confirmadas.
            Consultar este reporte no modifica créditos ni envía notificaciones.
          </Help>
          {!audit ? (
            <p className="text-sm mt-3" role="status">
              Consultando control de datos…
            </p>
          ) : audit.error ? (
            <p
              role="alert"
              className="text-amber-700 dark:text-amber-400 text-sm mt-3"
            >
              {audit.error} La cartera permanece disponible; actualiza para
              reintentar este control.
            </p>
          ) : (
            <>
              <p className="text-sm mt-3">
                {audit.data.resumen.casos === 0
                  ? "Sin inconsistencias detectadas en esta consulta."
                  : `${audit.data.resumen.casos} casos por revisar · ${formatMoney(audit.data.resumen.monto_a_revisar)} de importe a revisar (no pérdida).`}
              </p>
              {audit.data.casos.length > 0 && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-indigo-600 dark:text-indigo-400">
                    Ver casos de esta ruta
                  </summary>
                  <p className="text-xs text-slate-500 my-3">
                    Mostrando {audit.data.casos.length} de{" "}
                    {audit.data.resumen.casos} casos
                    {audit.data.resumen.casos > audit.data.casos.length
                      ? " · el control devuelve los primeros 100, ordenados por gravedad."
                      : "."}
                  </p>
                  <ul className="space-y-3">
                    {audit.data.casos.map((c) => (
                      <li
                        key={c.venta_id}
                        className="border-t border-slate-200 dark:border-slate-700 pt-3 text-sm"
                      >
                        <Link
                          className="font-semibold text-indigo-600 dark:text-indigo-400"
                          href={`/dashboard/ventas/${c.venta_id}`}
                        >
                          Crédito #{c.venta_id} ·{" "}
                          {c.cliente?.nombre || "Cliente"}{" "}
                          <FiArrowUpRight className="inline" />
                        </Link>
                        <p className="mt-1">{c.titulo}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          {c.detalle}
                        </p>
                        <p className="mt-1 tabular-nums">
                          {formatMoney(c.monto_a_revisar)} a revisar
                        </p>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
