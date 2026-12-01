"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiDollarSign,
  FiTrendingUp,
  FiTrendingDown,
  FiRefreshCw,
  FiActivity,
  FiAlertTriangle,
  FiCheckCircle,
  FiClock,
  FiShield,
  FiAlertCircle,
  FiPackage,
  FiChevronRight,
  FiBarChart2,
  FiShoppingCart,
} from "react-icons/fi";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { apiFetch, getApiError } from "../utils/api";
import ResumenDia from "../components/dashboard/ResumenDia";
import PrimerosPasos from "../components/dashboard/PrimerosPasos";
import ResumenMes from "../components/dashboard/ResumenMes";
import ResumenAnual from "../components/dashboard/ResumenAnual";
import ResumenGeneral from "../components/dashboard/ResumenGeneral";
import Grafico from "../components/dashboard/Grafico";
import UltimosMovimientos from "../components/dashboard/UltimosMovimientos";
import LoadingSpinner from "../components/LoadingSpinner";
import PendientesRevision from "../components/dashboard/PendientesRevision";
import { puedeVerAlertas } from "../utils/alertas.mjs";
import { SkeletonCard } from "../components/Skeleton";
import { formatMoney, parseLocalDate } from "../utils/format";
import { getRiesgoCartera } from "../utils/cartera";

const CHILE_TIME_ZONE = "America/Santiago";

const getChileDateParts = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CHILE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return parts.reduce((values, part) => {
    if (part.type !== "literal") values[part.type] = Number(part.value);
    return values;
  }, {});
};

const getChileToday = () => {
  const { year, month, day } = getChileDateParts();
  return new Date(year, month - 1, day);
};

const getChileDateString = () => {
  const { year, month, day } = getChileDateParts();
  return [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
};

const formatDate = (s) => {
  const date = parseLocalDate(s);
  return date
    ? date.toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" })
    : "—";
};

const calcDiasRestantes = (s) => {
  const vence = parseLocalDate(s);
  if (!vence) return null;
  const hoy = getChileToday();
  const venceUtc = Date.UTC(vence.getFullYear(), vence.getMonth(), vence.getDate());
  const hoyUtc = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((venceUtc - hoyUtc) / 86400000);
};

// Espejo del backend: Activa → Pendiente Pago (gracia 1d) → Vencida (bloqueo V+2)
const calcEstadoMembresia = (s, estado, preActivadaHasta, vencidaManualmente) => {
  if (vencidaManualmente) return "expired";
  const vence = parseLocalDate(s);
  if (!vence) return "unknown";
  const hoy = getChileToday();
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
  const [alertas, setAlertas] = useState({ vencidos: 0, moraGrave: 0, montoMora: 0, montoMoraGrave: 0, fallasHoy: 0, proximosVencer: 0, montoProximosVencer: 0, riesgoCritico: 0, montoRiesgoCritico: 0 });
  const [ventasActivas, setVentasActivas] = useState([]);
  const tiendaId = selectedStore?.tienda?.id;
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
      const fechaHoy = getChileDateString();
      const [activosResponse, recaudosResponse] = await Promise.all([
        apiFetch(`/ventas/activas/t/${id}/`),
        apiFetch(`/recaudos/list/${fechaHoy}/t/${id}/?vista=lista`),
      ]);
      if (!activosResponse.ok) {
        throw new Error(await getApiError(activosResponse, "No se pudieron actualizar las ventas activas."));
      }
      if (!recaudosResponse.ok) {
        throw new Error(await getApiError(recaudosResponse, "No se pudieron actualizar los recaudos de hoy."));
      }
      const [activosData, recaudosData] = await Promise.all([
        activosResponse.json(),
        recaudosResponse.json(),
      ]);
      if (activeStoreIdRef.current !== id) return null;
      const activos = Array.isArray(activosData) ? activosData : [];
      setVentasActivas(activos);
      const recaudosHoy = Array.isArray(recaudosData) ? recaudosData : [];
      const vencidos = activos.filter(c => c.estado_venta === "Vencido");
      const perfilesRiesgo = activos.map((credito) => ({ credito, riesgo: getRiesgoCartera(credito) }));
      const enMora = perfilesRiesgo.filter(({ riesgo }) => riesgo.enMora);
      const moraGrave = perfilesRiesgo.filter(({ riesgo }) => riesgo.prioridad.rank >= 2);
      const montoMora = enMora.reduce((acc, { credito }) => acc + Math.round(parseFloat(credito.saldo_actual) || 0), 0);
      const montoMoraGrave = moraGrave.reduce((acc, { credito }) => acc + Math.round(parseFloat(credito.saldo_actual) || 0), 0);
      const riesgoCritico = perfilesRiesgo.filter(({ riesgo }) => riesgo.nivelDeterioro === 3);
      const montoRiesgoCritico = riesgoCritico.reduce((acc, { credito }) => acc + Math.round(parseFloat(credito.saldo_actual) || 0), 0);
      const fallasHoy = recaudosHoy.filter(r => r.visita_blanco).length;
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
        vencidos: vencidos.length,
        moraGrave: moraGrave.length,
        montoMora,
        montoMoraGrave,
        fallasHoy,
        proximosVencer: proximosVencer.length,
        montoProximosVencer,
        riesgoCritico: riesgoCritico.length,
        montoRiesgoCritico,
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
  }, [tiendaId]);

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
  const dias = calcDiasRestantes(tienda.fecha_vencimiento);
  const memStatus = calcEstadoMembresia(
    tienda.fecha_vencimiento,
    tienda.estado,
    tienda.pre_activada_hasta,
    selectedStore?.vencida_manualmente || tienda.vencida_manualmente
  );
  const cajaNegativa = Number(t.caja ?? 0) < 0;
  const cajaPositiva = !cajaNegativa;
  const requiereAtencion = cajaNegativa || alertas.vencidos > 0 || alertas.moraGrave > 0 || alertas.fallasHoy > 0 || alertas.proximosVencer > 0 || alertas.riesgoCritico > 0;
  const estadoOperativo = dashboardError || alertasError
    ? "Datos desactualizados"
    : alertas.riesgoCritico > 0
      ? "Riesgo crítico"
      : requiereAtencion
        ? "Requiere atención"
        : "Operativo";
  const estadoOperativoClasses = dashboardError || alertasError
    ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
    : alertas.riesgoCritico > 0 || cajaNegativa
      ? "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400"
      : requiereAtencion
        ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
        : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400";

  // Ruta nueva: aún sin ventas (históricas ni activas) — se atenúa la "pared de ceros".
  // t.ventas_netas === undefined significa que el detalle completo aún no cargó.
  const esRutaNueva =
    t.ventas_netas !== undefined &&
    (parseFloat(t.ventas_netas) || 0) === 0 &&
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

  const today = new Intl.DateTimeFormat("es-CL", { timeZone: CHILE_TIME_ZONE, weekday: "long", day: "numeric", month: "long" }).format(new Date());

  return (
    <div className="pb-16 space-y-8">

      {/* ── Page header ─────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 pt-1">
        <div>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest capitalize mb-1.5">{today}</p>
          <h1 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tracking-tight leading-none">{t.nombre}</h1>
          <div className="flex items-center gap-2 mt-2.5">
            <span className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${estadoOperativoClasses}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${dashboardError || alertasError ? "bg-slate-500" : alertas.riesgoCritico > 0 || cajaNegativa ? "bg-rose-500" : requiereAtencion ? "bg-amber-500" : "bg-emerald-500 animate-pulse"}`} />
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
            <span className="hidden sm:block text-[9px] font-bold text-slate-400 uppercase tracking-widest">
              Actualizado {lastUpdated.toLocaleTimeString("es-CL", { timeZone: CHILE_TIME_ZONE, hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
          <button
            onClick={actualizarDashboard}
            disabled={refreshing}
            title="Sincronizar datos"
            className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 rounded-2xl hover:text-indigo-600 transition-all shadow-sm active:scale-95 disabled:opacity-50"
          >
            <FiRefreshCw size={18} className={refreshing ? "animate-spin text-indigo-500" : ""} />
          </button>
        </div>
      </div>

      {puedeVerAlertas(user) && <PendientesRevision refreshKey={movimientosRefreshKey} />}

      {(dashboardError || alertasError) && (
        <div className="flex items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 rounded-2xl">
          <FiAlertCircle className="text-amber-500 shrink-0" size={18} />
          <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 flex-1">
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

      {/* ── Primeros pasos (rutas nuevas) ────────────────────────── */}
      <PrimerosPasos detail={tienda} activos={ventasActivas} />

      {/* ── Alerta de membresía próxima a vencer ─────────────────── */}
      {memStatus === "warn" && (
        <div className="flex items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 rounded-2xl">
          <FiAlertCircle className="text-amber-500 shrink-0" size={18} />
          <p className="text-[11px] font-black text-amber-700 dark:text-amber-400 uppercase tracking-wide flex-1">
            {dias <= 0 ? 'Tu membresía vence hoy' : <>Tu membresía vence en <span className="text-amber-900 dark:text-amber-300">{dias} día{dias !== 1 ? 's' : ''}</span></>} — {formatDate(tienda.fecha_vencimiento)}
          </p>
          <button
            onClick={() => router.push("/dashboard/membresias")}
            className="shrink-0 px-4 py-2 bg-amber-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all"
          >
            Renovar
          </button>
        </div>
      )}

      {/* ── Alerta período de gracia ────────────────────────────── */}
      {memStatus === "grace" && (
        <div className="flex items-center gap-3 p-4 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/40 rounded-2xl">
          <FiAlertTriangle className="text-rose-500 shrink-0" size={18} />
          <p className="text-[11px] font-black text-rose-700 dark:text-rose-400 uppercase tracking-wide flex-1">
            Membresía vencida · período de gracia activo. Renueva para no perder el acceso.
          </p>
          <button
            onClick={() => router.push("/dashboard/membresias")}
            className="shrink-0 px-4 py-2 bg-rose-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all"
          >
            Renovar
          </button>
        </div>
      )}

      {/* ── Alertas operativas ──────────────────────────────────── */}
      {(alertas.vencidos > 0 || alertas.moraGrave > 0 || alertas.fallasHoy > 0 || cajaNegativa || alertas.proximosVencer > 0 || alertas.riesgoCritico > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {alertas.proximosVencer > 0 && (
            <button
              onClick={() => router.push("/dashboard/ventas")}
              className="flex items-center gap-4 p-4 bg-amber-50 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800/40 rounded-2xl hover:border-amber-400 transition-all group text-left"
            >
              <div className="p-2.5 bg-amber-100 dark:bg-amber-900/30 text-amber-600 rounded-xl shrink-0 group-hover:scale-110 transition-transform">
                <FiClock size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-amber-700 dark:text-amber-400 tracking-tight">
                  {alertas.proximosVencer} crédito{alertas.proximosVencer !== 1 ? "s" : ""} a ≤3 cuotas de vencer
                </p>
                <p className="text-[10px] font-bold text-amber-500/70 uppercase tracking-widest">
                  {formatMoney(alertas.montoProximosVencer)} por cobrar
                </p>
              </div>
              <FiChevronRight className="text-amber-300 group-hover:translate-x-1 transition-transform shrink-0" size={16} />
            </button>
          )}

          {alertas.vencidos > 0 && (
            <button
              onClick={() => router.push("/dashboard/reportes/cartera")}
              className="flex items-center gap-4 p-4 bg-rose-50 dark:bg-rose-900/15 border border-rose-200 dark:border-rose-800/40 rounded-2xl hover:border-rose-400 transition-all group text-left"
            >
              <div className="p-2.5 bg-rose-100 dark:bg-rose-900/30 text-rose-600 rounded-xl shrink-0 group-hover:scale-110 transition-transform">
                <FiAlertTriangle size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-rose-700 dark:text-rose-400 tracking-tight">
                  {alertas.vencidos} crédito{alertas.vencidos !== 1 ? "s" : ""} vencido{alertas.vencidos !== 1 ? "s" : ""}
                </p>
                <p className="text-[10px] font-bold text-rose-500/70 uppercase tracking-widest">
                  {formatMoney(alertas.montoMora)} en mora
                </p>
              </div>
              <FiChevronRight className="text-rose-300 group-hover:translate-x-1 transition-transform shrink-0" size={16} />
            </button>
          )}

          {alertas.moraGrave > 0 && (
            <button
              onClick={() => router.push("/dashboard/reportes/cartera")}
              className="flex items-center gap-4 p-4 bg-orange-50 dark:bg-orange-900/15 border border-orange-200 dark:border-orange-800/40 rounded-2xl hover:border-orange-400 transition-all group text-left"
            >
              <div className="p-2.5 bg-orange-100 dark:bg-orange-900/30 text-orange-600 rounded-xl shrink-0 group-hover:scale-110 transition-transform">
                <FiAlertTriangle size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-orange-700 dark:text-orange-400 tracking-tight">
                  {alertas.moraGrave} crédito{alertas.moraGrave !== 1 ? "s" : ""} requiere{alertas.moraGrave === 1 ? "" : "n"} gestión
                </p>
                <p className="text-[10px] font-bold text-orange-500/70 uppercase tracking-widest">
                  Riesgo urgente · {formatMoney(alertas.montoMoraGrave)} comprometido
                </p>
              </div>
              <FiChevronRight className="text-orange-300 group-hover:translate-x-1 transition-transform shrink-0" size={16} />
            </button>
          )}

          {alertas.riesgoCritico > 0 && (
            <button
              onClick={() => router.push("/dashboard/reportes/cartera")}
              className="flex items-center gap-4 p-4 bg-rose-100/60 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800/50 rounded-2xl hover:border-rose-500 transition-all group text-left"
            >
              <div className="p-2.5 bg-rose-200/70 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 rounded-xl shrink-0 group-hover:scale-110 transition-transform">
                <FiAlertTriangle size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-rose-800 dark:text-rose-300 tracking-tight">
                  {alertas.riesgoCritico} crédito{alertas.riesgoCritico !== 1 ? "s" : ""} en riesgo crítico
                </p>
                <p className="text-[10px] font-bold text-rose-600/70 dark:text-rose-400/70 uppercase tracking-widest">
                  Umbral según frecuencia · {formatMoney(alertas.montoRiesgoCritico)} comprometido
                </p>
              </div>
              <FiChevronRight className="text-rose-400 group-hover:translate-x-1 transition-transform shrink-0" size={16} />
            </button>
          )}

          {alertas.fallasHoy > 0 && (
            <button
              onClick={() => router.push("/dashboard/reportes/cobranza?vista=fallas")}
              className="flex items-center gap-4 p-4 bg-amber-50 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800/40 rounded-2xl hover:border-amber-400 transition-all group text-left"
            >
              <div className="p-2.5 bg-amber-100 dark:bg-amber-900/30 text-amber-600 rounded-xl shrink-0 group-hover:scale-110 transition-transform">
                <FiAlertCircle size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-amber-700 dark:text-amber-400 tracking-tight">
                  {alertas.fallasHoy} visita{alertas.fallasHoy !== 1 ? "s" : ""} fallida{alertas.fallasHoy !== 1 ? "s" : ""} hoy
                </p>
                <p className="text-[10px] font-bold text-amber-500/70 uppercase tracking-widest">
                  Clientes no contactados
                </p>
              </div>
              <FiChevronRight className="text-amber-300 group-hover:translate-x-1 transition-transform shrink-0" size={16} />
            </button>
          )}

          {cajaNegativa && (
            <button
              onClick={() => router.push("/dashboard/cierre-caja")}
              className="flex items-center gap-4 p-4 bg-red-50 dark:bg-red-900/15 border border-red-200 dark:border-red-800/40 rounded-2xl hover:border-red-400 transition-all group text-left"
            >
              <div className="p-2.5 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-xl shrink-0 group-hover:scale-110 transition-transform">
                <FiDollarSign size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-red-700 dark:text-red-400 tracking-tight">
                  Caja negativa
                </p>
                <p className="text-[10px] font-bold text-red-500/70 uppercase tracking-widest">
                  Balance requiere atención inmediata
                </p>
              </div>
              <FiChevronRight className="text-red-300 group-hover:translate-x-1 transition-transform shrink-0" size={16} />
            </button>
          )}
        </div>
      )}

      {/* ── Ruta nueva: estadísticas en segundo plano ────────────── */}
      {esRutaNueva ? (
        <div className="glass rounded-[1.75rem] p-10 md:p-14 text-center border-white/60 dark:border-slate-800 relative overflow-hidden">
          <FiBarChart2 className="mx-auto text-slate-200 dark:text-slate-700 mb-5" size={56} />
          <h3 className="text-lg font-black text-slate-700 dark:text-white tracking-tight mb-2">
            Tus estadísticas aparecerán aquí
          </h3>
          <p className="text-sm text-slate-400 max-w-sm mx-auto mb-3">
            Cuando registres tu primera venta a crédito verás el movimiento de caja,
            el gráfico del negocio y los resúmenes del mes y del año.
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
      {/* ── KPI Cards ───────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Caja */}
        <div className={`rounded-[1.75rem] p-5 md:p-6 border relative overflow-hidden ${
          cajaPositiva
            ? "bg-emerald-600 border-emerald-500 shadow-xl shadow-emerald-200/40 dark:shadow-none"
            : "bg-rose-600 border-rose-500 shadow-xl shadow-rose-200/40 dark:shadow-none"
        }`}>
          <p className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-3">Caja</p>
          <p className="text-2xl md:text-3xl font-black text-white tracking-tighter leading-none mb-1">{formatMoney(t.caja)}</p>
          <p className="text-[10px] font-black text-white/50 uppercase tracking-widest">{cajaPositiva ? "Disponible" : "Revisar"}</p>
          <FiDollarSign className="absolute -right-3 -bottom-3 text-white/10" size={72} />
        </div>

        {/* Ventas del mes */}
        <div className="glass rounded-[1.75rem] p-5 md:p-6 border-white/60 dark:border-slate-800 relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Ventas Mes</p>
            <div className="p-1.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 rounded-lg">
              <FiTrendingUp size={13} />
            </div>
          </div>
          <p className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tracking-tighter leading-none mb-1">{formatMoney(t.ventas_netas_mes)}</p>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Capital colocado</p>
          <FiTrendingUp className="absolute -right-3 -bottom-3 text-slate-100 dark:text-slate-800" size={72} />
        </div>

        {/* Por cobrar */}
        <div className="glass rounded-[1.75rem] p-5 md:p-6 border-white/60 dark:border-slate-800 relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Por Cobrar</p>
            <div className="p-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 rounded-lg">
              <FiActivity size={13} />
            </div>
          </div>
          <p className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tracking-tighter leading-none mb-2">{formatMoney(t.dinero_x_cobrar)}</p>
          {(t.caja + t.dinero_x_cobrar) > 0 && (
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">En calle</span>
                <span className="text-[9px] font-black text-blue-500">{Math.round((t.dinero_x_cobrar / (t.caja + t.dinero_x_cobrar)) * 100)}%</span>
              </div>
              <div className="h-1 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full"
                  style={{ width: `${Math.min(100, (t.dinero_x_cobrar / (t.caja + t.dinero_x_cobrar)) * 100)}%` }}
                />
              </div>
            </div>
          )}
          <FiActivity className="absolute -right-3 -bottom-3 text-slate-100 dark:text-slate-800" size={72} />
        </div>

        {/* Recaudos hoy */}
        <div className="glass rounded-[1.75rem] p-5 md:p-6 border-white/60 dark:border-slate-800 relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Recaudos Hoy</p>
            <div className="p-1.5 bg-amber-50 dark:bg-amber-900/30 text-amber-600 rounded-lg">
              <FiClock size={13} />
            </div>
          </div>
          <p className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white tracking-tighter leading-none mb-1">{formatMoney(t.recaudos_dia)}</p>
          {t.ventas_netas_dia > 0 && (
            <p className="text-[10px] font-bold text-slate-400">+{formatMoney(t.ventas_netas_dia)} ventas</p>
          )}
          {t.ventas_netas_dia === 0 && (
            <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest">Sin ventas hoy</p>
          )}
          <FiClock className="absolute -right-3 -bottom-3 text-slate-100 dark:text-slate-800" size={72} />
        </div>

      </div>

      {/* ── Gráfico + Resúmenes + Sidebar ───────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        <div className="lg:col-span-8 space-y-6">
          <Grafico data={tienda} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <ResumenMes tienda={tienda} />
            <ResumenAnual tienda={tienda} />
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-6">
          <ResumenDia tienda={tienda} token={token} />
          <UltimosMovimientos tienda={tienda} refreshKey={movimientosRefreshKey} />
        </aside>

      </div>

      {/* ── Balance consolidado ──────────────────────────────────── */}
      <ResumenGeneral tienda={tienda} />
      </>
      )}

    </div>
  );
}
