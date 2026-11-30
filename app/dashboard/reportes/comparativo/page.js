// app/dashboard/reportes/comparativo/page.js
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../../../context/AuthContext";
import { apiFetch } from "../../../utils/api";
import {
   FiTrendingDown,
   FiRefreshCw,
   FiDownload,
   FiAlertCircle,
   FiBarChart2,
   FiDollarSign,
   FiInfo,
   FiPercent,
   FiTarget,
   FiArrowUp,
   FiArrowDown,
   FiMinus,
} from "react-icons/fi";
import LoadingSpinner from "@/app/components/LoadingSpinner";
import { formatMoney } from "../../../utils/format";
import { getAppDateString } from "../../../utils/datetime";
import {
   MESES,
   calcVariacion,
   crearCsvComparativo,
   diferenciaMargen,
   etiquetaMes,
   metricasVisibles,
   rangoMes,
   resumirMes,
} from "./comparativo-model.mjs";

function getPrevMonth(year, month) {
   if (month === 0) return { year: year - 1, month: 11 };
   return { year, month: month - 1 };
}

function VariacionBadge({ valor, invertir = false, neutro = false, unidad = "%" }) {
   if (valor === null) return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-lg text-[10px] font-black">
         — Sin base
      </span>
   );
   if (valor === 0) return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-lg text-[10px] font-black">
         <FiMinus size={10} /> 0{unidad}
      </span>
   );
   const positivo = invertir ? valor < 0 : valor > 0;
   const color = neutro
      ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
      : positivo
         ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600"
         : "bg-rose-50 dark:bg-rose-900/20 text-rose-600";
   return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black ${color}`}>
         {valor > 0 ? <FiArrowUp size={10} /> : <FiArrowDown size={10} />}
         {Math.abs(valor).toFixed(1)}{unidad}
      </span>
   );
}

function formatoValor(metrica, valor) {
   return metrica.dinero === false ? valor : formatMoney(valor);
}

function formatoMargen(valor) {
   return valor === null ? "—" : `${valor.toFixed(1)}%`;
}

const TARJETAS = [
   { clave: "interesesCobrados", etiqueta: "Intereses cobrados", ayuda: "Después de recuperar el capital", icono: FiPercent, color: "bg-amber-50 dark:bg-amber-900/30 text-amber-600" },
   { clave: "gastos", etiqueta: "Gastos registrados", ayuda: "Por fecha del gasto", icono: FiTrendingDown, color: "bg-rose-50 dark:bg-rose-900/30 text-rose-600", invertir: true },
   { clave: "perdidasDeclaradas", etiqueta: "Pérdidas declaradas", ayuda: "Capital no recuperado", icono: FiDollarSign, color: "bg-slate-100 dark:bg-slate-800 text-slate-600", invertir: true },
];

export default function ReporteComparativoPage() {
   const { selectedStore, isAuthenticated, loading: authLoading } = useAuth();
   const tiendaId = selectedStore?.tienda?.id;
   const zonaHoraria = selectedStore?.tienda?.zona_horaria;
   const fechaHoy = getAppDateString(0, new Date(), zonaHoraria);
   const anioActual = Number(fechaHoy.slice(0, 4));
   const mesActual = Number(fechaHoy.slice(5, 7)) - 1;
   const prev = getPrevMonth(anioActual, mesActual);
   const [mesA, setMesA] = useState({ year: prev.year, month: prev.month }); // "base" (left)
   const [mesB, setMesB] = useState({ year: anioActual, month: mesActual }); // "comparar" (right)
   const [datos, setDatos] = useState(null);
   const [cargando, setCargando] = useState(false);
   const [error, setError] = useState("");
   const solicitudRef = useRef(0);

   const generarComparativo = useCallback(async () => {
      if (!tiendaId) return;
      const solicitud = ++solicitudRef.current;
      const hoy = getAppDateString(0, new Date(), zonaHoraria);
      const rangoA = rangoMes(mesA, hoy);
      const rangoB = rangoMes(mesB, hoy);

      setDatos(null);
      if (mesA.year === mesB.year && mesA.month === mesB.month) {
         setCargando(false);
         setError("Seleccione dos meses diferentes para comparar.");
         return;
      }
      const futuro = rangoA.futuro ? mesA : rangoB.futuro ? mesB : null;
      if (futuro) {
         setCargando(false);
         setError(`${etiquetaMes(futuro)} todavía no empieza.`);
         return;
      }

      setCargando(true);
      setError("");

      // Mismo endpoint y mismo cálculo que el reporte de utilidad, una consulta por mes.
      const consultarMes = async (rango) => {
         const res = await apiFetch(`/tiendas/reportes/utilidad/${rango.inicio}/${rango.fin}/t/${tiendaId}/?version=2`);
         if (res.status === 401 || res.status === 403) throw new Error("No tienes acceso al reporte de esta ruta.");
         if (!res.ok) throw new Error("No se pudo consultar el comparativo. Intenta nuevamente.");
         return resumirMes(await res.json(), rango, tiendaId);
      };

      try {
         const [anterior, actual] = await Promise.all([consultarMes(rangoA), consultarMes(rangoB)]);
         if (solicitud === solicitudRef.current) {
            setDatos({ anterior, actual, mesA, mesB, rangoA, rangoB });
         }
      } catch (err) {
         if (solicitud === solicitudRef.current) {
            setError(err.message || "Error al generar el comparativo.");
         }
      } finally {
         if (solicitud === solicitudRef.current) {
            setCargando(false);
         }
      }
   }, [mesA, mesB, tiendaId, zonaHoraria]);

   useEffect(() => {
      if (tiendaId) {
         generarComparativo();
      }
   }, [tiendaId, generarComparativo]);

   const exportarCSV = () => {
      if (!datos) return;
      const blob = new Blob([crearCsvComparativo(datos)], { type: "text/csv;charset=utf-8" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `comparativo_${datos.mesA.year}-${String(datos.mesA.month + 1).padStart(2, "0")}_vs_${datos.mesB.year}-${String(datos.mesB.month + 1).padStart(2, "0")}.csv`;
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
   };

   if (authLoading || !isAuthenticated || !selectedStore) return <LoadingSpinner />;

   const { actual, anterior } = datos || {};
   const mismaComparacion = mesA.year === mesB.year && mesA.month === mesB.month;
   const enCursoA = rangoMes(mesA, fechaHoy).enCurso;
   const enCursoB = rangoMes(mesB, fechaHoy).enCurso;
   const variacionResultado = datos ? calcVariacion(actual.resultadoCobrado, anterior.resultadoCobrado) : null;
   const metricas = datos ? metricasVisibles(anterior, actual) : [];

   // All categories from both months
   const todasCategorias = datos
      ? [...new Set([...Object.keys(actual.categorias), ...Object.keys(anterior.categorias)])]
         .sort((a, b) => (actual.categorias[b] || 0) - (actual.categorias[a] || 0))
      : [];

   const maxCategoria = datos
      ? Math.max(...todasCategorias.map(c => Math.max(actual.categorias[c] || 0, anterior.categorias[c] || 0)), 1)
      : 1;
   const tieneCategoriasReales = todasCategorias.some((categoria) => categoria !== "Sin categoría");

   return (
      <div className="min-h-screen bg-transparent pb-12">
         <div className="w-full">

            {/* Header */}
            <div className="flex items-center justify-between mb-8 gap-4">
               <div className="min-w-0 flex-1">
                  <h1 className="text-xl font-black text-slate-800 dark:text-white tracking-tight uppercase truncate">Comparativo Mensual</h1>
                  <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest leading-none mt-1">
                     {etiquetaMes(mesA)} vs {etiquetaMes(mesB)} • <span className="text-slate-400">{selectedStore.tienda.nombre}</span>
                  </p>
               </div>
               <div className="flex items-center gap-3 shrink-0">
                  <button
                     onClick={generarComparativo}
                     disabled={cargando}
                     aria-label="Actualizar comparativo"
                     className="p-3.5 bg-white dark:bg-slate-900 text-slate-500 rounded-2xl border border-slate-200 dark:border-slate-800 hover:text-indigo-600 transition-all shadow-sm group disabled:cursor-not-allowed disabled:opacity-50"
                  >
                     <FiRefreshCw size={18} className={cargando ? "animate-spin" : "group-hover:rotate-180 transition-transform duration-500"} />
                  </button>
                  {datos && (
                     <button
                        onClick={exportarCSV}
                        className="flex items-center justify-center gap-2 px-5 py-3.5 bg-emerald-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg active:scale-95 transition-all"
                     >
                        <FiDownload size={16} />
                        <span className="hidden md:inline">Exportar</span>
                     </button>
                  )}
               </div>
            </div>

            {/* Month Selector */}
            <div className="glass rounded-[2.5rem] overflow-hidden border-white/60 dark:border-slate-800 mb-8 p-6 md:p-8 shadow-2xl">
               <div className="flex flex-col md:flex-row items-center gap-4 md:gap-6">
                  {/* Mes Base (A) */}
                  <div className="flex-1 w-full space-y-2">
                     <label htmlFor="mes-base" className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Mes Base</label>
                     <div className="flex gap-2">
                        <select
                           id="mes-base"
                           value={mesA.month}
                           onChange={(e) => setMesA(prev => ({ ...prev, month: parseInt(e.target.value) }))}
                           className="flex-1 px-4 py-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 rounded-2xl text-[13px] font-black text-slate-800 dark:text-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none appearance-none cursor-pointer"
                        >
                           {MESES.map((m, i) => <option key={i} value={i}>{m}</option>)}
                        </select>
                        <select
                           value={mesA.year}
                           onChange={(e) => setMesA(prev => ({ ...prev, year: parseInt(e.target.value) }))}
                           className="w-24 px-3 py-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 rounded-2xl text-[13px] font-black text-slate-800 dark:text-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none appearance-none cursor-pointer"
                        >
                           {Array.from({ length: 7 }, (_, i) => anioActual - i).map(y => (
                              <option key={y} value={y}>{y}</option>
                           ))}
                        </select>
                     </div>
                  </div>

                  {/* VS badge */}
                  <div className="px-4 py-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 rounded-xl shrink-0 mt-4 md:mt-6">
                     <span className="text-[10px] font-black uppercase tracking-widest">vs</span>
                  </div>

                  {/* Mes Comparar (B) */}
                  <div className="flex-1 w-full space-y-2">
                     <label htmlFor="mes-comparar" className="text-[10px] font-black text-indigo-500 uppercase tracking-widest ml-2">Comparar Con</label>
                     <div className="flex gap-2">
                        <select
                           id="mes-comparar"
                           value={mesB.month}
                           onChange={(e) => setMesB(prev => ({ ...prev, month: parseInt(e.target.value) }))}
                           className="flex-1 px-4 py-4 bg-slate-50 dark:bg-slate-800/50 border border-indigo-200 dark:border-indigo-800/40 rounded-2xl text-[13px] font-black text-indigo-600 dark:text-indigo-400 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none appearance-none cursor-pointer"
                        >
                           {MESES.map((m, i) => <option key={i} value={i}>{m}</option>)}
                        </select>
                        <select
                           value={mesB.year}
                           onChange={(e) => setMesB(prev => ({ ...prev, year: parseInt(e.target.value) }))}
                           className="w-24 px-3 py-4 bg-slate-50 dark:bg-slate-800/50 border border-indigo-200 dark:border-indigo-800/40 rounded-2xl text-[13px] font-black text-indigo-600 dark:text-indigo-400 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none appearance-none cursor-pointer"
                        >
                           {Array.from({ length: 7 }, (_, i) => anioActual - i).map(y => (
                              <option key={y} value={y}>{y}</option>
                           ))}
                        </select>
                     </div>
                  </div>
               </div>
            </div>

            {(enCursoA || enCursoB) && !mismaComparacion ? (
               <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-700 dark:border-amber-900/40 dark:bg-amber-900/10 dark:text-amber-300">
                  <FiAlertCircle size={16} className="mt-0.5 shrink-0" />
                  <p className="text-[10px] font-bold leading-relaxed">
                     {`${enCursoB ? etiquetaMes(mesB) : etiquetaMes(mesA)} está en curso: se muestra hasta hoy y sus cifras todavía pueden cambiar. No representa un cierre mensual.`}
                  </p>
               </div>
            ) : null}

            <div className="mb-8 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white/60 p-4 text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
               <FiInfo size={16} className="mt-0.5 shrink-0 text-indigo-500" />
               <p className="text-[11px] font-medium leading-relaxed">
                  Usa el mismo cálculo que el reporte de Utilidad: cada pago recupera primero el capital del préstamo y solo
                  después cuenta como interés cobrado. Las pérdidas son el capital no recuperado, en el mes en que se
                  declararon. Las renovaciones se muestran aparte porque no son dinero nuevo entregado. El resultado no es
                  caja disponible.
               </p>
            </div>

            {error && (
               <div role="alert" className="mb-8 p-5 bg-rose-50 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-900/30 rounded-[2rem] flex items-center gap-4 text-rose-600">
                  <FiAlertCircle size={20} className="shrink-0" />
                  <p className="text-[11px] font-black uppercase tracking-widest leading-none">{error}</p>
               </div>
            )}

            {cargando && (
               <div className="flex flex-col items-center justify-center py-24">
                  <LoadingSpinner />
                  <p className="mt-4 text-[10px] font-black text-slate-400 uppercase tracking-widest animate-pulse">Calculando comparativo</p>
               </div>
            )}

            {datos && actual && anterior && !cargando && (
               <>
                  {/* KPI Comparison Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-8">
                     {TARJETAS.map((t) => (
                        <div key={t.clave} className="glass p-5 md:p-7 rounded-[2rem] md:rounded-[2.5rem] border-white/60 dark:border-slate-800 relative overflow-hidden">
                           <div className="flex items-center justify-between mb-3">
                              <div className={`p-2 md:p-2.5 rounded-xl ${t.color}`}>
                                 <t.icono size={18} />
                              </div>
                              <VariacionBadge valor={calcVariacion(actual[t.clave], anterior[t.clave])} invertir={t.invertir} />
                           </div>
                           <p className="text-lg md:text-2xl font-black text-slate-800 dark:text-white tracking-tighter mb-0.5">
                              {formatMoney(actual[t.clave])}
                           </p>
                           <p className="text-[9px] font-bold text-slate-400 mb-2">Base: {formatMoney(anterior[t.clave])}</p>
                           <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">{t.etiqueta}</p>
                           <p className="text-[9px] font-medium text-slate-400 mt-1">{t.ayuda}</p>
                        </div>
                     ))}

                     {/* Resultado cobrado */}
                     <div className={`p-5 md:p-7 rounded-[2rem] md:rounded-[2.5rem] border relative overflow-hidden shadow-2xl ${actual.resultadoCobrado >= 0
                        ? "bg-emerald-600 border-emerald-500 shadow-emerald-200 dark:shadow-none"
                        : "bg-rose-600 border-rose-500 shadow-rose-200 dark:shadow-none"
                        }`}>
                        <div className="relative z-10 text-white">
                           <div className="flex items-center justify-between mb-3">
                              <div className="p-2 md:p-2.5 bg-white/20 rounded-xl">
                                 <FiTarget size={18} />
                              </div>
                              {variacionResultado === null ? (
                                 <span className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2 py-0.5 text-[10px] font-black">
                                    — Sin base
                                 </span>
                              ) : (
                                 <span className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2 py-0.5 text-[10px] font-black">
                                    {variacionResultado > 0 ? <FiArrowUp size={10} /> : variacionResultado < 0 ? <FiArrowDown size={10} /> : <FiMinus size={10} />}
                                    {Math.abs(variacionResultado).toFixed(1)}%
                                 </span>
                              )}
                           </div>
                           <p className="text-lg md:text-2xl font-black tracking-tighter mb-0.5">
                              {formatMoney(actual.resultadoCobrado)}
                           </p>
                           <p className="text-[9px] font-bold text-white/60 mb-2">Base: {formatMoney(anterior.resultadoCobrado)}</p>
                           <p className="text-[9px] md:text-[10px] font-black uppercase tracking-widest leading-none opacity-80">Resultado cobrado</p>
                           <p className="text-[9px] font-medium text-white/70 mt-1">Intereses cobrados − gastos</p>
                        </div>
                        <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-white/10 rounded-full blur-3xl" />
                     </div>
                  </div>

                  {/* Secondary Metrics */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 mb-8">
                     <div className="glass p-5 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border-white/60 dark:border-slate-800">
                        <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Después de pérdidas declaradas</p>
                        <div className="flex items-baseline gap-2">
                           <p className={`text-lg md:text-xl font-black ${actual.resultadoTrasPerdidas >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                              {formatMoney(actual.resultadoTrasPerdidas)}
                           </p>
                           <VariacionBadge valor={calcVariacion(actual.resultadoTrasPerdidas, anterior.resultadoTrasPerdidas)} />
                        </div>
                        <p className="text-[9px] font-bold text-slate-400 mt-1">Base: {formatMoney(anterior.resultadoTrasPerdidas)}</p>
                     </div>

                     <div className="glass p-5 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border-white/60 dark:border-slate-800">
                        <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Retiros registrados</p>
                        <div className="flex items-baseline gap-2">
                           <p className="text-lg md:text-xl font-black text-slate-800 dark:text-white">{formatMoney(actual.retiros)}</p>
                           <VariacionBadge valor={calcVariacion(actual.retiros, anterior.retiros)} neutro />
                        </div>
                        <p className="text-[9px] font-bold text-slate-400 mt-1">Base: {formatMoney(anterior.retiros)}</p>
                     </div>

                     <div className="glass p-5 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border-white/60 dark:border-slate-800">
                        <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Margen sobre intereses cobrados</p>
                        <div className="flex items-baseline gap-2">
                           <p className={`text-lg md:text-xl font-black ${actual.margen === null ? "text-slate-400" : actual.margen >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                              {formatoMargen(actual.margen)}
                           </p>
                           <VariacionBadge valor={diferenciaMargen(actual.margen, anterior.margen)} unidad=" pp" />
                        </div>
                        <p className="text-[9px] font-bold text-slate-400 mt-1">Base: {formatoMargen(anterior.margen)}</p>
                     </div>
                  </div>

                  {(actual.retiros > actual.resultadoCobrado && actual.retiros > 0) && (
                     <div className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-700 dark:border-amber-900/40 dark:bg-amber-900/10 dark:text-amber-300">
                        <FiAlertCircle size={16} className="mt-0.5 shrink-0" />
                        <p className="text-[11px] font-bold leading-relaxed">
                           En {etiquetaMes(datos.mesB)} los retiros superan el resultado cobrado. Revisa si se financiaron con
                           utilidades de meses anteriores o con capital de la ruta.
                        </p>
                     </div>
                  )}

                  {/* Detailed Comparison Table */}
                  <div className="glass rounded-[2.5rem] border-white/60 dark:border-slate-800 overflow-hidden shadow-2xl mb-8">
                     <div className="px-6 md:px-10 py-6 md:py-8 border-b border-slate-100 dark:border-slate-800 flex items-center gap-4">
                        <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 rounded-2xl flex items-center justify-center shrink-0">
                           <FiBarChart2 size={20} />
                        </div>
                        <div>
                           <h3 className="text-base md:text-lg font-black text-slate-800 dark:text-white uppercase tracking-tight leading-none">Detalle Comparativo</h3>
                           <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                              Base: {etiquetaMes(datos.mesA)} · Comparado: {etiquetaMes(datos.mesB)}
                           </p>
                        </div>
                     </div>

                     {/* Desktop */}
                     <div className="hidden md:block overflow-x-auto">
                        <table className="w-full border-collapse">
                           <thead>
                              <tr className="bg-slate-50/50 dark:bg-slate-800/20">
                                 <th className="px-8 py-5 text-left text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">Métrica</th>
                                 <th className="px-6 py-5 text-right text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">{etiquetaMes(datos.mesA)}</th>
                                 <th className="px-6 py-5 text-right text-[10px] font-black text-indigo-500 uppercase tracking-[0.15em]">{etiquetaMes(datos.mesB)}</th>
                                 <th className="px-6 py-5 text-right text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">Diferencia</th>
                                 <th className="px-6 py-5 text-center text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">Variación</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {metricas.map((m) => {
                                 const ant = anterior[m.clave], act = actual[m.clave], dif = act - ant;
                                 const colorDif = m.neutro || dif === 0 ? "text-slate-500"
                                    : (dif > 0) !== Boolean(m.invertir) ? "text-emerald-600" : "text-rose-500";
                                 return (
                                    <tr key={m.clave} className={`group transition-all ${m.destacado ? "bg-slate-50/50 dark:bg-indigo-500/5" : "hover:bg-slate-50/30 dark:hover:bg-slate-800/20"}`}>
                                       <td className="px-8 py-5">
                                          <p className={`text-xs font-black uppercase tracking-tight ${m.destacado ? "text-indigo-600 dark:text-indigo-400" : "text-slate-800 dark:text-white"}`}>
                                             {m.etiqueta}
                                          </p>
                                       </td>
                                       <td className="px-6 py-5 text-right">
                                          <p className="text-xs font-bold text-slate-500">{formatoValor(m, ant)}</p>
                                       </td>
                                       <td className="px-6 py-5 text-right">
                                          <p className={`text-sm font-black tracking-tight ${m.destacado
                                             ? (act >= 0 ? "text-emerald-600" : "text-rose-600")
                                             : "text-slate-800 dark:text-white"
                                             }`}>
                                             {formatoValor(m, act)}
                                          </p>
                                       </td>
                                       <td className="px-6 py-5 text-right">
                                          <p className={`text-xs font-black ${colorDif}`}>
                                             {dif > 0 ? "+" : ""}{formatoValor(m, dif)}
                                          </p>
                                       </td>
                                       <td className="px-6 py-5 text-center">
                                          <VariacionBadge valor={calcVariacion(act, ant)} invertir={m.invertir} neutro={m.neutro} />
                                       </td>
                                    </tr>
                                 );
                              })}
                           </tbody>
                        </table>
                     </div>

                     {/* Mobile */}
                     <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                        {metricas.map((m) => (
                           <div key={m.clave} className={`px-5 py-4 ${m.destacado ? "bg-slate-50/50 dark:bg-indigo-500/5" : ""}`}>
                              <div className="flex items-center justify-between gap-3 mb-2">
                                 <p className={`text-[10px] font-black uppercase tracking-widest ${m.destacado ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"}`}>
                                    {m.etiqueta}
                                 </p>
                                 <VariacionBadge valor={calcVariacion(actual[m.clave], anterior[m.clave])} invertir={m.invertir} neutro={m.neutro} />
                              </div>
                              <div className="flex items-end justify-between gap-4">
                                 <div>
                                    <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">Base</p>
                                    <p className="text-[10px] font-bold text-slate-400">{formatoValor(m, anterior[m.clave])}</p>
                                 </div>
                                 <div className="text-right">
                                    <p className="text-[8px] font-black uppercase tracking-widest text-indigo-400">Comparado</p>
                                    <p className={`text-base font-black tracking-tight ${m.destacado
                                       ? (actual[m.clave] >= 0 ? "text-emerald-600" : "text-rose-600")
                                       : "text-slate-800 dark:text-white"
                                       }`}>
                                       {formatoValor(m, actual[m.clave])}
                                    </p>
                                 </div>
                              </div>
                           </div>
                        ))}
                     </div>
                  </div>

                  {/* Category Comparison */}
                  {todasCategorias.length > 0 && (
                     <div className="glass rounded-[2.5rem] border-white/60 dark:border-slate-800 overflow-hidden shadow-2xl">
                        <div className="px-6 md:px-10 py-6 md:py-8 border-b border-slate-100 dark:border-slate-800 flex items-center gap-4">
                           <div className="w-10 h-10 bg-rose-50 dark:bg-rose-900/30 text-rose-600 rounded-2xl flex items-center justify-center shrink-0">
                              <FiTrendingDown size={20} />
                           </div>
                           <div>
                              <h3 className="text-base md:text-lg font-black text-slate-800 dark:text-white uppercase tracking-tight leading-none">
                                 {tieneCategoriasReales ? "Gastos por Categoría" : "Gastos Operativos"}
                              </h3>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                                 {tieneCategoriasReales ? "Distribución comparativa" : "Total comparado por período"}
                              </p>
                           </div>
                        </div>

                        <div className="p-6 md:p-8 space-y-5">
                           {/* Legend */}
                           <div className="flex items-center gap-6 mb-2">
                              <div className="flex items-center gap-2">
                                 <div className="w-3 h-3 bg-slate-300 dark:bg-slate-600 rounded-sm" />
                                 <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{etiquetaMes(datos.mesA)}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                 <div className="w-3 h-3 bg-indigo-500 rounded-sm" />
                                 <span className="text-[10px] font-black text-indigo-500 uppercase tracking-widest">{etiquetaMes(datos.mesB)}</span>
                              </div>
                           </div>

                           {todasCategorias.map((cat) => {
                              const valAnt = anterior.categorias[cat] || 0;
                              const valAct = actual.categorias[cat] || 0;
                              const pctAnt = (valAnt / maxCategoria) * 100;
                              const pctAct = (valAct / maxCategoria) * 100;
                              return (
                                 <div key={cat}>
                                    <div className="flex items-center justify-between mb-2">
                                       <p className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-tight">
                                          {cat === "Sin categoría" && !tieneCategoriasReales ? "Total gastos operativos" : cat}
                                       </p>
                                       <VariacionBadge valor={calcVariacion(valAct, valAnt)} invertir />
                                    </div>
                                    <div className="space-y-1.5">
                                       <div className="flex items-center gap-3">
                                          <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full flex-1 overflow-hidden">
                                             <div className="h-full bg-slate-300 dark:bg-slate-600 rounded-full transition-all duration-700" style={{ width: `${pctAnt}%` }} />
                                          </div>
                                          <span className="text-[10px] font-bold text-slate-400 w-20 text-right shrink-0">{formatMoney(valAnt)}</span>
                                       </div>
                                       <div className="flex items-center gap-3">
                                          <div className="h-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-full flex-1 overflow-hidden">
                                             <div className="h-full bg-indigo-500 rounded-full transition-all duration-700" style={{ width: `${pctAct}%` }} />
                                          </div>
                                          <span className="text-[10px] font-bold text-indigo-500 w-20 text-right shrink-0">{formatMoney(valAct)}</span>
                                       </div>
                                    </div>
                                 </div>
                              );
                           })}

                           {todasCategorias.length === 0 && (
                              <div className="py-10 text-center">
                                 <p className="text-xs font-bold text-slate-400">Sin gastos registrados en ambos períodos.</p>
                              </div>
                           )}
                        </div>
                     </div>
                  )}
               </>
            )}

            {!datos && !cargando && !error && (
               <div className="glass p-16 md:p-20 rounded-[3rem] text-center border-white/60 dark:border-slate-800">
                  <div className="w-20 md:w-24 h-20 md:h-24 bg-slate-100 dark:bg-slate-800 text-slate-300 rounded-[2rem] flex items-center justify-center mx-auto mb-6 md:mb-8 shadow-inner">
                     <FiBarChart2 size={40} />
                  </div>
                  <h2 className="text-xl md:text-2xl font-black text-slate-400 uppercase tracking-widest mb-2">Esperando Datos</h2>
                  <p className="text-sm font-bold text-slate-400">Seleccione un período para generar el análisis comparativo.</p>
               </div>
            )}

         </div>
      </div>
   );
}
