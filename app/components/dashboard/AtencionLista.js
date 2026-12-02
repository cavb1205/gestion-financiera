"use client";

import { useState } from "react";
import Link from "next/link";
import { FiAlertTriangle, FiCalendar, FiCheckCircle, FiChevronDown, FiChevronRight, FiClock, FiDollarSign, FiRepeat, FiTrendingDown } from "react-icons/fi";
import { formatDate, formatMoney } from "../../utils/format";
import { GRUPOS_ATENCION, detalleGrupo, fraseCredito } from "./dashboard-model.mjs";

const ESTILOS = {
  rose: { icono: FiAlertTriangle, caja: "bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300" },
  orange: { icono: FiTrendingDown, caja: "bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-300" },
  amber: { icono: FiClock, caja: "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300" },
  sky: { icono: FiRepeat, caja: "bg-sky-100 text-sky-600 dark:bg-sky-900/30 dark:text-sky-300" },
};
const DIAS_SIN_REGISTROS = 2;

function Fila({ icono: Icono, caja, titulo, detalle, children, abierta, onToggle, href }) {
  const contenido = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${caja}`}><Icono aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-800 dark:text-white">{titulo}</span>
        {detalle && <span className="block text-xs text-slate-500">{detalle}</span>}
      </span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className="flex items-center gap-3 px-1 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40">
        {contenido}<FiChevronRight className="shrink-0 text-slate-300" aria-hidden="true" />
      </Link>
    );
  }
  return (
    <div>
      <button type="button" onClick={onToggle} aria-expanded={abierta}
        className="flex w-full items-center gap-3 px-1 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40">
        {contenido}
        <FiChevronDown className={`shrink-0 text-slate-400 transition-transform ${abierta ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {abierta && children}
    </div>
  );
}

/**
 * Lista "Atención" del dashboard: grupos que no se cruzan (vencidos, dejaron de pagar, atrasados y
 * por terminar al día). Cada fila se despliega con la lista exacta de créditos, así el número
 * siempre coincide con lo que se ve.
 */
export default function AtencionLista({ grupos, cajaNegativa = false, alertasError = "", children }) {
  const [abierto, setAbierto] = useState(null);
  const filas = grupos ? GRUPOS_ATENCION.filter((g) => grupos[g.clave]?.creditos > 0) : [];
  const sinRegistros = grupos?.diasSinRegistros >= DIAS_SIN_REGISTROS;

  return (
    <section aria-labelledby="titulo-atencion" className="glass rounded-[2rem] px-5 py-4 sm:px-6">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="titulo-atencion" className="text-lg font-black text-slate-800 dark:text-white">Atención</h2>
        {grupos && grupos.creditosActivos > 0 && (
          <p className="text-xs text-slate-500">
            {grupos.conSeguimiento
              ? `${grupos.conSeguimiento} de ${grupos.creditosActivos} créditos necesitan seguimiento`
              : `Los ${grupos.creditosActivos} créditos van al día`}
          </p>
        )}
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {sinRegistros && (
          <Fila icono={FiCalendar} caja="bg-violet-100 text-violet-600 dark:bg-violet-900/30 dark:text-violet-300"
            titulo={`No hay cobros registrados desde el ${formatDate(grupos.ultimoRegistro, { weekday: "long", day: "numeric", month: "short" })}`}
            detalle={`${grupos.diasSinRegistros} días de cobro sin abonos ni visitas. Si se cobró, falta registrarlo: por eso pueden aparecer como «dejaron de pagar».`}
            href="/dashboard/reportes/cobranza" />
        )}
        {!grupos && !alertasError && <p className="px-1 py-3 text-sm text-slate-400">Revisando la cartera…</p>}
        {grupos && filas.length === 0 && (
          <p className="flex items-center gap-3 px-1 py-3 text-sm text-emerald-700 dark:text-emerald-400">
            <FiCheckCircle className="shrink-0" aria-hidden="true" />No hay créditos vencidos, atrasados ni sin pagar.
          </p>
        )}
        {alertasError && !grupos && (
          <p className="px-1 py-3 text-sm text-amber-700 dark:text-amber-400">No se pudo revisar la cartera. Usa el botón de actualizar.</p>
        )}
        {filas.map((g) => {
          const datos = grupos[g.clave];
          const estilo = ESTILOS[g.tono];
          return (
            <Fila key={g.clave} icono={estilo.icono} caja={estilo.caja} titulo={g.titulo(datos.creditos)}
              detalle={detalleGrupo(g.clave, datos, formatMoney)}
              abierta={abierto === g.clave} onToggle={() => setAbierto(abierto === g.clave ? null : g.clave)}>
              <div className="mb-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/50 sm:ml-12">
                <p className="mb-2 text-xs text-slate-500">{g.ayuda}</p>
                <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {datos.items.map((i) => (
                    <li key={i.venta_id}>
                      <Link href={`/dashboard/ventas/${i.venta_id}`} className="flex items-center gap-3 py-2 hover:text-indigo-600">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium capitalize text-slate-800 dark:text-slate-100">{i.cliente}</span>
                          <span className="block text-xs text-slate-500">{fraseCredito(g.clave, i, formatMoney)}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-slate-800 dark:text-white">{formatMoney(i.saldo)}</span>
                          <span className="block text-[10px] text-slate-400">debe</span>
                        </span>
                        <FiChevronRight className="shrink-0 text-slate-300" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </Fila>
          );
        })}
        {cajaNegativa && (
          <Fila icono={FiDollarSign} caja="bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-300"
            titulo="Caja en negativo" detalle="Revisa si falta registrar un aporte o algún movimiento" href="/dashboard/cierre-caja" />
        )}
        {children}
      </div>
    </section>
  );
}
