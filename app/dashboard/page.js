"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiDollarSign,
  FiRefreshCw,
  FiAlertTriangle,
  FiCheckCircle,
  FiClock,
  FiShield,
  FiAlertCircle,
  FiChevronRight,
  FiBarChart2,
  FiShoppingCart,
} from "react-icons/fi";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { apiFetch, getApiError } from "../utils/api";
import Link from "next/link";
import PrimerosPasos from "../components/dashboard/PrimerosPasos";
import ResumenAnual from "../components/dashboard/ResumenAnual";
import UltimosDias from "../components/dashboard/UltimosDias";
import CarteraResumen from "../components/dashboard/CarteraResumen";
import UltimosMovimientos from "../components/dashboard/UltimosMovimientos";
import { leerRespuestaCobranza } from "./reportes/cobranza/cobranza-model.mjs";
import LoadingSpinner from "../components/LoadingSpinner";
import PendientesRevision from "../components/dashboard/PendientesRevision";
import { puedeVerAlertas } from "../utils/alertas.mjs";
import { SkeletonCard } from "../components/Skeleton";
import { formatMoney, parseLocalDate } from "../utils/format";
import { formatAppDate, formatAppTime, getAppDateString } from "../utils/datetime";
import { leerAlertasCartera } from "../components/dashboard/dashboard-model.mjs";

// Todas las fechas del dashboard usan la zona horaria de la ruta (no la del equipo ni la de Chile).
const hoyDeRuta = (zona) => parseLocalDate(getAppDateString(0, new Date(), zona));

const formatDate = (s) => {
  const date = parseLocalDate(s);
  return date
    ? date.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" })
    : "—";
};

const calcDiasRestantes = (s, hoy) => {
  const vence = parseLocalDate(s);
  if (!vence || !hoy) return null;
  const venceUtc = Date.UTC(vence.getFullYear(), vence.getMonth(), vence.getDate());
  const hoyUtc = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((venceUtc - hoyUtc) / 86400000);
};

// Espejo del backend: Activa → Pendiente Pago (gracia 1d) → Vencida (bloqueo V+2)
const calcEstadoMembresia = (s, estado, preActivadaHasta, vencidaManualmente, hoy) => {
  if (vencidaManualmente) return "expired";
  const vence = parseLocalDate(s);
  if (!vence || !hoy) return "unknown";
  const preHasta = preActivadaHasta
    ? parseLocalDate(preActivadaHasta)
    : null;
  if (estado === "Pre-activada" && preHasta && preHasta >= hoy) return "preactive";
  const pendientePago = new Date(vence); pendientePago.setDate(pendientePago.getDate() + 1);
  const vencida = new Date(vence); vencida.setDate(vencida.getDate() + 2);
  if (hoy >= vencida) return "expired";
  if (hoy >= pendientePago) return "grace";
  if (Math.ceil((vence - hoy) / 86400000) <= 3) return "warn";
  return "ok";
};

export default function DashboardPage() {
  const { selectedStore, token, updateStoreData, loading: authLoading, user } = useAuth();
  const router = useRouter();
  const [tienda, setTienda] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [movimientosRefreshKey, setMovimientosRefreshKey] = useState(0);
  const [dashboardError, setDashboardError] = useState("");
  const [alertasError, setAlertasError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  // Vencidos y en mora vienen del backend con las reglas de Evolución de la mora y no se cruzan.
  const [alertas, setAlertas] = useState({ vencidos: 0, montoVencidos: 0, enMora: 0, montoMora: 0, mas30: 0, fallasHoy: 0, proximosVencer: 0, montoProximosVencer: 0 });
  const [ventasActivas, setVentasActivas] = useState([]);
  const [cartera, setCartera] = useState(null);          // alertas de cartera (vencidos / en mora)
  const [cobranzaHoy, setCobranzaHoy] = useState(null);  // esperado vs cobrado hoy (reporte de Cobranza)
  const tiendaId = selectedStore?.tienda?.id;
  const zonaRuta = selectedStore?.tienda?.zona_horaria;
  const activeStoreIdRef = useRef(tiendaId);
  const selectedStoreRef = useRef(selectedStore);
  selectedStoreRef.current = selectedStore;

  const fetchTienda = useCallback(async (id = tiendaId) => {
    if (!id) return null;
    try {
      const res = await apiFetch(
        `/tiendas/detail/admin/${id}/`
      );
      if (!res.ok) {
        throw new Error(await getApiError(res, "No se pudo actualizar la ruta."));
      }
      const data = await res.json();
      if (activeStoreIdRef.current !== id) return null;
      setTienda(data);
      updateStoreData?.(data);
      setDashboardError("");
      setLastUpdated(new Date());
      return data;
    } catch (error) {
      if (activeStoreIdRef.current === id) {
        setDashboardError(error.message || "No se pudo actualizar la ruta.");
      }
      return null;
    }
  }, [tiendaId, updateStoreData]);

  const actualizarDashboard = async () => {
    if (!tiendaId) return;
    setRefreshing(true);
    try {
      await Promise.all([fetchTienda(tiendaId), fetchAlertas(tiendaId)]);
      setMovimientosRefreshKey((key) => key + 1);
    } finally {
      setRefreshing(false);
    }
  };

  const fetchAlertas = useCallback(async (id = tiendaId) => {
    if (!id) return null;
    try {
      const fechaHoy = getAppDateString(0, new Date(), zonaRuta);
      const [activosResponse, recaudosResponse, carteraResponse] = await Promise.all([
        apiFetch(`/ventas/activas/t/${id}/`),
        apiFetch(`/recaudos/list/${fechaHoy}/t/${id}/?vista=lista`),
        apiFetch(`/tiendas/dashboard/alertas/t/${id}/`),
      ]);
      for (const [res, mensaje] of [[activosResponse, "No se pudieron actualizar las ventas activas."],
        [recaudosResponse, "No se pudieron actualizar los recaudos de hoy."],
        [carteraResponse, "No se pudieron actualizar las alertas de cartera."]]) {
        if (!res.ok) throw new Error(await getApiError(res, mensaje));
      }
      const [activosData, recaudosData, carteraData] = await Promise.all([
        activosResponse.json(), recaudosResponse.json(), carteraResponse.json(),
      ]);
      if (activeStoreIdRef.current !== id) return null;
      const activos = Array.isArray(activosData) ? activosData : [];
      setVentasActivas(activos);
      const recaudosHoy = Array.isArray(recaudosData) ? recaudosData : [];
      const cartera = leerAlertasCartera(carteraData);
      setCartera(cartera);
      // Lo que tocaba cobrar hoy (opcional: si falla, la tarjeta solo muestra lo cobrado).
      apiFetch(`/tiendas/reportes/cobranza/${fechaHoy}/${fechaHoy}/t/${id}/`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (activeStoreIdRef.current !== id) return;
          try { setCobranzaHoy(d ? leerRespuestaCobranza(d, fechaHoy, fechaHoy, id).totales : null); } catch { setCobranzaHoy(null); }
        })
        .catch(() => {});
      const fallasHoy = recaudosHoy.filter(r => r.visita_blanco && !r.es_renovacion).length;
      const proximosVencer = activos.filter(c => {
        if (c.estado_venta !== "Vigente" && c.estado_venta !== "Atrasado") return false;
        const cuotas = parseFloat(c.cuotas);
        const pagos = parseFloat(c.pagos_realizados);
        const atraso = parseFloat(c.dias_atrasados);
        if (isNaN(cuotas) || isNaN(pagos) || isNaN(atraso)) return false;
        const visitasRestantes = Math.round(cuotas - pagos - atraso);
        return visitasRestantes >= 0 && visitasRestantes <= 3;
      });
      const montoProximosVencer = proximosVencer.reduce((acc, c) => acc + Math.round(parseFloat(c.saldo_actual) || 0), 0);
      setAlertas({
        vencidos: cartera.vencidos.creditos,
        montoVencidos: cartera.vencidos.saldo,
        enMora: cartera.enMora.creditos,
        montoMora: cartera.enMora.saldo,
        mas30: cartera.enMora.mas30.creditos,
        fallasHoy,
        proximosVencer: proximosVencer.length,
        montoProximosVencer,
      });
      setAlertasError("");
      setLastUpdated(new Date());
      return true;
    } catch (error) {
      if (activeStoreIdRef.current === id) {
        setAlertasError(error.message || "No se pudieron actualizar todas las alertas.");
      }
      return null;
    }
  }, [tiendaId, zonaRuta]);

  useEffect(() => {
    activeStoreIdRef.current = tiendaId;
    const currentStore = selectedStoreRef.current;
    if (!tiendaId || !currentStore?.tienda) {
      setTienda(null);
      return undefined;
    }
    setDashboardError("");
    setAlertasError("");
    setTienda({
      tienda: currentStore.tienda,
      membresia: currentStore.membresia,
      fecha_vencimiento: currentStore.fecha_vencimiento,
      estado: currentStore.estado,
      pre_activada_hasta: currentStore.pre_activada_hasta,
      vencida_manualmente: currentStore.vencida_manualmente,
    });
    void fetchTienda(tiendaId);
    void fetchAlertas(tiendaId);
    return undefined;
  }, [tiendaId, fetchTienda, fetchAlertas]);

  if (authLoading || !tienda) {
    return (
      <div className="space-y-6 pb-12">
        <div className="h-10 w-64 animate-pulse bg-slate-200 dark:bg-slate-700 rounded-2xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      </div>
    );
  }

  const t = tienda.tienda;
  const hoyRuta = hoyDeRuta(t.zona_horaria || zonaRuta);
  const dias = calcDiasRestantes(tienda.fecha_vencimiento, hoyRuta);
  const memStatus = calcEstadoMembresia(
    tienda.fecha_vencimiento,
    tienda.estado,
    tienda.pre_activada_hasta,
    selectedStore?.vencida_manualmente || tienda.vencida_manualmente,
    hoyRuta
  );
  const cajaNegativa = Number(t.caja ?? 0) < 0;
  const cajaPositiva = !cajaNegativa;
  const requiereAtencion = cajaNegativa || alertas.vencidos > 0 || alertas.enMora > 0 || alertas.fallasHoy > 0 || alertas.proximosVencer > 0;
  const estadoOperativo = dashboardError || alertasError
    ? "Datos desactualizados"
    : requiereAtencion
      ? "Requiere atención"
      : "Al día";
  const estadoOperativoClasses = dashboardError || alertasError
    ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
    : cajaNegativa
      ? "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400"
      : requiereAtencion
        ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
        : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400";

  // Ruta nueva: aún sin ventas (históricas ni activas) — se atenúa la "pared de ceros".
  // t.cantidad_ventas === undefined significa que el detalle completo aún no cargó.
  const esRutaNueva =
    t.cantidad_ventas !== undefined &&
    (Number(t.cantidad_ventas) || 0) === 0 &&
    (parseFloat(t.dinero_x_cobrar) || 0) === 0 &&
    ventasActivas.length === 0;

  // ── Membresía vencida ───────────────────────────────────────────
  // Root está exento — puede entrar a revisar rutas vencidas.
  if (memStatus === "expired" && user?.username !== "root") {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-rose-600/10 blur-[130px] rounded-full animate-pulse" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[130px] rounded-full animate-pulse" style={{ animationDelay: "3s" }} />
        </div>
        <div className="max-w-md w-full relative z-10">
          <div className="text-center mb-10">
            <div className="inline-flex p-5 bg-white/5 border border-rose-500/20 rounded-[2.5rem] mb-6 shadow-2xl">
              <FiAlertTriangle className="text-rose-500 text-5xl animate-bounce" />
            </div>
            <h1 className="text-4xl font-black text-white tracking-tighter mb-2 uppercase">
              Acceso <span className="text-rose-500">Restringido</span>
            </h1>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.4em]">Membresía Caducada</p>
          </div>
          <div className="glass p-6 md:p-10 rounded-[2rem] md:rounded-[3rem] border-rose-500/10 shadow-2xl text-center">
            <p className="text-sm font-bold text-slate-300 mb-8 leading-relaxed">
              La cuenta de <span className="text-rose-400">&quot;{t.nombre}&quot;</span> está en suspensión.
            </p>
            <div className="bg-white/5 border border-white/5 rounded-2xl p-6 mb-8 space-y-4 text-left">
              <div className="flex justify-between text-[11px] font-black uppercase tracking-widest">
                <span className="text-slate-500">Plan</span>
                <span className="text-white">{tienda.membresia?.nombre}</span>
              </div>
              <div className="flex justify-between text-[11px] font-black uppercase tracking-widest">
                <span className="text-slate-500">Venció</span>
                <span className="text-rose-400">{formatDate(tienda.fecha_vencimiento)}</span>
              </div>
            </div>
            <div className="space-y-3">
              <button
                onClick={() => router.push("/dashboard/membresias")}
                className="w-full py-5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-3"
              >
                <FiShield size={18} /> Gestionar Membresía
              </button>
              <button
                onClick={() => window.open(`https://wa.me/${process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '56963511337'}?text=Hola,%20quisiera%20renovar%20para%20${t.nombre}`, "_blank")}
                className="w-full py-4 bg-emerald-600/20 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-600/30 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-3"
              >
                <FiCheckCircle size={16} /> Contactar por WhatsApp
              </button>
              <button
                onClick={actualizarDashboard}
                disabled={refreshing}
                className="w-full py-4 bg-white/5 border border-white/5 text-slate-400 hover:text-white rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-white/10 transition-all flex items-center justify-center gap-3"
              >
                <FiRefreshCw className={refreshing ? "animate-spin text-indigo-400" : "text-indigo-400"} />
                {refreshing ? "Verificando..." : "Comprobar"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const today = formatAppDate(new Date(), { weekday: "long", day: "numeric", month: "long" }, t.zona_horaria || zonaRuta);
  const prestadoHoy = Number(t.ventas_nuevas_dia ?? t.ventas_netas_dia) || 0;
  const renovadoHoy = Number(t.renovaciones_dia) || 0;
  const esperadoHoy = cobranzaHoy?.esperado || 0;
  const avisosCartera = [
    alertas.vencidos > 0 && {
      clave: "vencidos", href: "/dashboard/reportes/cartera", icono: FiAlertTriangle, tono: "bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300",
      titulo: `${alertas.vencidos} crédito${alertas.vencidos !== 1 ? "s" : ""} vencido${alertas.vencidos !== 1 ? "s" : ""}`,
      detalle: `${formatMoney(alertas.montoVencidos)} · pasaron su fecha final y siguen debiendo`,
    },
    alertas.enMora > 0 && {
      clave: "mora", href: "/dashboard/reportes/mora", icono: FiAlertTriangle, tono: "bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-300",
      titulo: `${alertas.enMora} crédito${alertas.enMora !== 1 ? "s" : ""} en mora`,
      detalle: `${formatMoney(alertas.montoMora)}${alertas.mas30 > 0 ? ` · ${alertas.mas30} con más de 30 días sin abonar` : " · sin abonar a tiempo"}`,
    },
    alertas.proximosVencer > 0 && {
      clave: "por-vencer", href: "/dashboard/ventas", icono: FiClock, tono: "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300",
      titulo: `${alertas.proximosVencer} crédito${alertas.proximosVencer !== 1 ? "s" : ""} a 3 cuotas o menos de terminar`,
      detalle: `${formatMoney(alertas.montoProximosVencer)} por cobrar · buen momento para ofrecer renovación`,
    },
    cajaNegativa && {
      clave: "caja", href: "/dashboard/cierre-caja", icono: FiDollarSign, tono: "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-300",
      titulo: "Caja en negativo",
      detalle: "Revisa si falta registrar un aporte o algún movimiento",
    },
  ].filter(Boolean);

  return (
    <div className="pb-16 space-y-6">

      {/* ── Cabecera ─────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 pt-1">
        <div className="min-w-0">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">{today}</p>
          <h1 className="truncate text-2xl md:text-3xl font-black text-slate-800 dark:text-white tracking-tight leading-none">{t.nombre}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-2.5">
            <span className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${estadoOperativoClasses}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${dashboardError || alertasError ? "bg-slate-500" : cajaNegativa ? "bg-rose-500" : requiereAtencion ? "bg-amber-500" : "bg-emerald-500"}`} />
              {estadoOperativo}
            </span>
            <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${
              memStatus === "ok"
                ? "bg-slate-100 dark:bg-slate-800 text-slate-500"
                : memStatus === "grace"
                  ? "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400"
                  : "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
            }`}>
              {memStatus === "ok"
                ? `Plan ${tienda.membresia?.nombre}`
                : memStatus === "preactive"
                  ? "Pago en validación"
                  : memStatus === "grace"
                    ? "Período de gracia"
                    : memStatus === "unknown" || dias === null
                      ? "Fecha de membresía pendiente"
                      : dias <= 0 ? "Vence hoy" : `${dias}d para vencer`}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 mt-1">
          {lastUpdated && (
            <span className="hidden sm:block text-[10px] font-semibold text-slate-400">
              Actualizado {formatAppTime(lastUpdated, undefined, t.zona_horaria || zonaRuta)}
            </span>
          )}
          <button
            onClick={actualizarDashboard}
            disabled={refreshing}
            aria-label="Actualizar datos"
            title="Actualizar datos"
            className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 rounded-2xl hover:text-indigo-600 transition-all shadow-sm active:scale-95 disabled:opacity-50"
          >
            <FiRefreshCw size={18} className={refreshing ? "animate-spin text-indigo-500" : ""} />
          </button>
        </div>
      </div>

      {(dashboardError || alertasError) && (
        <div className="flex items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 rounded-2xl">
          <FiAlertCircle className="text-amber-500 shrink-0" size={18} />
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex-1">
            {dashboardError || alertasError} Los datos anteriores siguen visibles hasta lograr una nueva sincronización.
          </p>
          <button
            onClick={actualizarDashboard}
            disabled={refreshing}
            className="shrink-0 px-4 py-2 bg-amber-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all disabled:opacity-50"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* ── Membresía ────────────────────────────────────────────── */}
      {(memStatus === "warn" || memStatus === "grace") && (
        <div className={`flex items-center gap-3 p-4 rounded-2xl border ${memStatus === "grace" ? "bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800/40" : "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/40"}`}>
          <FiAlertTriangle className={memStatus === "grace" ? "text-rose-500 shrink-0" : "text-amber-500 shrink-0"} size={18} />
          <p className={`text-xs font-bold flex-1 ${memStatus === "grace" ? "text-rose-700 dark:text-rose-400" : "text-amber-700 dark:text-amber-400"}`}>
            {memStatus === "grace"
              ? "Membresía vencida · período de gracia activo. Renueva para no perder el acceso."
              : <>{dias <= 0 ? "Tu membresía vence hoy" : `Tu membresía vence en ${dias} día${dias !== 1 ? "s" : ""}`} — {formatDate(tienda.fecha_vencimiento)}</>}
          </p>
          <button
            onClick={() => router.push("/dashboard/membresias")}
            className={`shrink-0 px-4 py-2 text-white rounded-xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all ${memStatus === "grace" ? "bg-rose-500" : "bg-amber-500"}`}
          >
            Renovar
          </button>
        </div>
      )}

      {/* ── Primeros pasos (rutas nuevas) ────────────────────────── */}
      <PrimerosPasos detail={tienda} activos={ventasActivas} />

      {esRutaNueva ? (
        <div className="glass rounded-[1.75rem] p-10 md:p-14 text-center border-white/60 dark:border-slate-800 relative overflow-hidden">
          <FiBarChart2 className="mx-auto text-slate-200 dark:text-slate-700 mb-5" size={56} />
          <h3 className="text-lg font-black text-slate-700 dark:text-white tracking-tight mb-2">
            Tus estadísticas aparecerán aquí
          </h3>
          <p className="text-sm text-slate-400 max-w-sm mx-auto mb-3">
            Cuando registres tu primera venta a crédito verás lo cobrado, la cartera,
            el resultado de los últimos 30 días y los movimientos de caja.
          </p>
          {(t.caja ?? 0) > 0 && (
            <p className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest mb-3">
              Caja disponible: {formatMoney(t.caja)}
            </p>
          )}
          <button
            onClick={() => router.push("/dashboard/ventas/nueva")}
            className="inline-flex items-center gap-2 px-6 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-lg shadow-indigo-200 dark:shadow-none active:scale-95 transition-all mt-1"
          >
            <FiShoppingCart size={14} />
            Registrar primera venta
          </button>
        </div>
      ) : (
      <>
      {/* ── Hoy ──────────────────────────────────────────────────── */}
      <section aria-label="Hoy" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`rounded-[1.5rem] p-4 sm:p-5 ${cajaNegativa ? "bg-rose-600" : "bg-emerald-600"} text-white`}>
          <p className="text-[10px] font-black uppercase tracking-widest text-white/70">Caja</p>
          <p className="mt-2 whitespace-nowrap text-xl sm:text-2xl lg:text-xl xl:text-2xl font-black tabular-nums tracking-tight">{formatMoney(t.caja)}</p>
          <p className="mt-1 text-[11px] text-white/80">{cajaNegativa ? "En negativo: revisar" : "Disponible para prestar"}</p>
        </div>
        <div className="glass rounded-[1.5rem] p-4 sm:p-5">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Cobrado hoy</p>
          <p className="mt-2 whitespace-nowrap text-xl sm:text-2xl lg:text-xl xl:text-2xl font-black tabular-nums tracking-tight text-slate-800 dark:text-white">{formatMoney(t.recaudos_dia)}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {cobranzaHoy
              ? esperadoHoy > 0
                ? <>{cobranzaHoy.cumplimientoPct !== null ? `${cobranzaHoy.cumplimientoPct.toFixed(0)}% ` : ""}de {formatMoney(esperadoHoy)} que tocaba</>
                : "Hoy no hay cuotas programadas"
              : "Abonos registrados hoy"}
          </p>
        </div>
        <div className="glass rounded-[1.5rem] p-4 sm:p-5">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Prestado hoy</p>
          <p className="mt-2 whitespace-nowrap text-xl sm:text-2xl lg:text-xl xl:text-2xl font-black tabular-nums tracking-tight text-slate-800 dark:text-white">{formatMoney(prestadoHoy)}</p>
          <p className="mt-1 text-[11px] text-slate-500">{renovadoHoy > 0 ? `+ ${formatMoney(renovadoHoy)} renovado` : prestadoHoy > 0 ? "Créditos nuevos" : "Sin créditos nuevos"}</p>
        </div>
        <Link href="/dashboard/reportes/cobranza?vista=fallas" className="glass rounded-[1.5rem] p-4 sm:p-5 hover:ring-2 hover:ring-amber-200 dark:hover:ring-amber-800">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Visitas fallidas hoy</p>
          <p className={`mt-2 text-xl sm:text-2xl lg:text-xl xl:text-2xl font-black tabular-nums tracking-tight ${alertas.fallasHoy > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-800 dark:text-white"}`}>{alertas.fallasHoy}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">{alertas.fallasHoy > 0 ? "Ver motivos" : "Sin fallas registradas"}<FiChevronRight aria-hidden="true" /></p>
        </Link>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* ── Atención ───────────────────────────────────────────── */}
          <section aria-labelledby="titulo-atencion" className="glass rounded-[2rem] px-5 py-4 sm:px-6">
            <h2 id="titulo-atencion" className="mb-1 text-lg font-black text-slate-800 dark:text-white">Atención</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {avisosCartera.length === 0 && (
                <p className="flex items-center gap-3 px-1 py-3 text-sm text-emerald-700 dark:text-emerald-400">
                  <FiCheckCircle className="shrink-0" aria-hidden="true" />
                  {alertasError ? "No se pudieron confirmar las alertas de la cartera." : "Cartera sin créditos vencidos ni en mora."}
                </p>
              )}
              {avisosCartera.map((a) => {
                const Icono = a.icono;
                return (
                  <Link key={a.clave} href={a.href} className="flex items-center gap-3 px-1 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${a.tono}`}><Icono aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-800 dark:text-white">{a.titulo}</span>
                      <span className="block text-xs text-slate-500">{a.detalle}</span>
                    </span>
                    <FiChevronRight className="shrink-0 text-slate-300" aria-hidden="true" />
                  </Link>
                );
              })}
              {puedeVerAlertas(user) && <PendientesRevision refreshKey={movimientosRefreshKey} compacto />}
            </div>
          </section>

          <UltimosDias tiendaId={t.id} zonaHoraria={t.zona_horaria || zonaRuta} refreshKey={movimientosRefreshKey} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <CarteraResumen tienda={tienda} cartera={cartera} />
            <ResumenAnual tienda={tienda} />
          </div>
        </div>

        <aside className="lg:col-span-4">
          <UltimosMovimientos tienda={tienda} refreshKey={movimientosRefreshKey} />
        </aside>
      </div>
      </>
      )}

    </div>
  );

}
