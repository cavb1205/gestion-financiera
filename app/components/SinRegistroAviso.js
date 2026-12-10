"use client";

import { FiAlertTriangle, FiCheckCircle } from "react-icons/fi";
import { formatDate, formatMoney } from "../utils/format";
import { textoCreditos } from "../utils/sin-registro.mjs";

/**
 * Créditos que tenían cuota el día y no tienen pago ni falla registrados.
 * ``titulo`` y ``descripcion`` cambian según la pantalla; ``children`` va debajo (acciones).
 */
export default function SinRegistroAviso({ resumen, titulo, descripcion, mostrarCompleto = false, children }) {
  if (!resumen || resumen.diaSinCobro) return null;
  if (resumen.cantidad === 0) {
    if (!mostrarCompleto) return null;
    return (
      <p role="status" className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
        <FiCheckCircle className="mt-0.5 shrink-0" aria-hidden="true" />
        Todos los clientes con cuota del {formatDate(resumen.fecha)} tienen su pago o su falla registrados.
      </p>
    );
  }
  return (
    <section role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
      <p className="flex items-start gap-2 font-semibold">
        <FiAlertTriangle className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{titulo || `${textoCreditos(resumen.cantidad)} del ${formatDate(resumen.fecha)} sin pago ni falla registrados`}</span>
      </p>
      <p className="mt-1 pl-6 text-amber-800 dark:text-amber-300">
        {descripcion || "Tenían cuota ese día y no tienen ningún registro."} Cuotas sin registrar: <strong>{formatMoney(resumen.pendiente)}</strong>.
      </p>
      <details className="mt-2 pl-6">
        <summary className="cursor-pointer font-medium text-amber-900 underline-offset-2 hover:underline dark:text-amber-200">
          Ver {resumen.cantidad === 1 ? "el cliente" : `los ${resumen.cantidad} clientes`}
        </summary>
        <ul className="mt-2 divide-y divide-amber-200/70 dark:divide-amber-900/60">
          {resumen.creditos.map((c) => (
            <li key={c.ventaId} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span className="min-w-0">{c.cliente} <span className="text-xs text-amber-700 dark:text-amber-400">· crédito #{c.ventaId}{c.vencido ? " · vencido" : ""}</span></span>
              <span className="shrink-0 font-semibold tabular-nums">{formatMoney(c.cuota)}</span>
            </li>
          ))}
        </ul>
      </details>
      {children && <div className="mt-3 pl-6">{children}</div>}
    </section>
  );
}
