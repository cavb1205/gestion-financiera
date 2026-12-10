"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FiAlertTriangle, FiArrowRight, FiClock, FiCreditCard, FiX } from "react-icons/fi";
import { formatAppDate } from "@/app/utils/datetime";
import { textoAvisoMembresia } from "@/app/utils/membresia.mjs";

const ESTILOS = {
  aviso: {
    caja: "bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/50 dark:border-amber-700 dark:text-amber-100",
    boton: "bg-amber-600 hover:bg-amber-700",
    icono: FiAlertTriangle,
  },
  urgente: {
    caja: "bg-rose-50 border-rose-300 text-rose-900 dark:bg-rose-950/50 dark:border-rose-700 dark:text-rose-100",
    boton: "bg-rose-600 hover:bg-rose-700",
    icono: FiAlertTriangle,
  },
  temporal: {
    caja: "bg-indigo-50 border-indigo-200 text-indigo-900 dark:bg-indigo-950/50 dark:border-indigo-800 dark:text-indigo-100",
    boton: "bg-indigo-600 hover:bg-indigo-700",
    icono: FiClock,
  },
};

function fechaConDia(zona) {
  return (fecha) => formatAppDate(fecha, { weekday: "long", day: "numeric", month: "short" }, zona);
}

// Franja ancha arriba de todas las pantallas, para administradores y cobradores.
export function MembresiaFranja({ aviso, ruta, zona }) {
  if (!aviso || !ESTILOS[aviso.nivel]) return null;
  const texto = textoAvisoMembresia(aviso, ruta, fechaConDia(zona));
  const estilo = ESTILOS[aviso.nivel];
  const Icono = estilo.icono;
  return (
    <div role={aviso.nivel === "temporal" ? "status" : "alert"} className={`mt-4 mb-2 rounded-2xl border-2 p-4 md:flex md:items-center md:gap-4 ${estilo.caja}`}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icono className="mt-0.5 shrink-0" size={22} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-base font-bold leading-snug">{texto.titulo}</p>
          <p className="mt-1 text-sm leading-relaxed opacity-90">{texto.detalle}</p>
        </div>
      </div>
      <Link
        href="/dashboard/membresias"
        className={`mt-3 inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white md:mt-0 md:w-auto ${estilo.boton}`}
      >
        {aviso.nivel === "temporal" ? <FiClock aria-hidden="true" /> : <FiCreditCard aria-hidden="true" />}
        {texto.accion}
      </Link>
    </div>
  );
}

const claveVentana = (tiendaId, hoy) => `cartera_aviso_membresia:${tiendaId}:${hoy}`;

// Ventana emergente una vez al día cuando vence mañana, hoy o está en gracia.
export function MembresiaVentana({ aviso, ruta, zona, tiendaId, hoy, onPagar }) {
  // Clave cerrada en esta sesión; además se recuerda en localStorage por día.
  // El layout solo monta esta ventana en el cliente (tras cargar la sesión),
  // así que leer localStorage al renderizar no genera diferencias de hidratación.
  const [cerradaEn, setCerradaEn] = useState(null);
  const botonPagar = useRef(null);
  const clave = tiendaId && hoy ? claveVentana(tiendaId, hoy) : null;
  let vistaHoy = false;
  if (clave) {
    try { vistaHoy = localStorage.getItem(clave) === "1"; } catch { vistaHoy = false; }
  }
  const abierta = !!aviso?.ventana && !!clave && !vistaHoy && cerradaEn !== clave;

  const cerrar = () => {
    try { localStorage.setItem(clave, "1"); } catch { /* sin almacenamiento: queda cerrada en esta sesión */ }
    setCerradaEn(clave);
  };

  useEffect(() => {
    if (!abierta) return;
    botonPagar.current?.focus();
    const cerrarConEscape = (e) => { if (e.key === "Escape") cerrar(); };
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  });

  if (!abierta) return null;
  const texto = textoAvisoMembresia(aviso, ruta, fechaConDia(zona));

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="aviso-membresia-titulo" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300">
            <FiAlertTriangle size={24} aria-hidden="true" />
          </div>
          <button type="button" onClick={cerrar} aria-label="Cerrar aviso" className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <FiX size={20} />
          </button>
        </div>
        <h2 id="aviso-membresia-titulo" className="text-xl font-black text-slate-900 dark:text-white">{texto.titulo}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{texto.detalle}</p>
        <button
          ref={botonPagar}
          type="button"
          onClick={() => { cerrar(); onPagar?.(); }}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700"
        >
          <FiCreditCard aria-hidden="true" /> Pagar ahora <FiArrowRight aria-hidden="true" />
        </button>
        <button type="button" onClick={cerrar} className="mt-3 min-h-11 w-full text-sm font-semibold text-slate-500 dark:text-slate-400">
          Recordármelo después
        </button>
      </div>
    </div>
  );
}
