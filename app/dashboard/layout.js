// app/dashboard/layout.js
"use client";

import { Fragment, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  FiHome,
  FiBarChart2,
  FiLogOut,
  FiBell,
  FiShoppingBag,
  FiRefreshCw,
  FiTrendingDown, FiLayers,
  FiMenu,
  FiX,
  FiCreditCard,
  FiShoppingCart,
  FiCheckCircle,
  FiTrendingUp,
  FiPieChart,
  FiGrid,
  FiDollarSign as FiDollar,
  FiUsers,
  FiPackage,
  FiActivity,
  FiTablet,
  FiShield,
  FiChevronDown,
  FiEye,
  FiSun,
  FiMoon,
  FiBookOpen,
  FiKey,
  FiSettings,
  FiMapPin,
  FiSearch,
  FiMessageCircle,
  FiTag,
} from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../utils/api";
import { isRootNavigationActive } from "../utils/rootReports.mjs";
import { formatMoney } from "../utils/format";
import { useTheme } from "../context/ThemeContext";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LoadingSpinner from "../components/LoadingSpinner";
import SessionTimeout from "../components/SessionTimeout";
import OnboardingTour from "../components/OnboardingTour";
import OnboardingWizard from "../components/OnboardingWizard";
import GlobalSearch from "../components/GlobalSearch";
import HelpMenu from "../components/HelpMenu";
import OfflineBanner from "../components/OfflineBanner";

const workerAllowedPaths = ['/dashboard/liquidar', '/dashboard/recaudos', '/dashboard/cierre-caja', '/dashboard/ventas', '/dashboard/clientes', '/dashboard/gastos', '/dashboard/perfil', '/dashboard/publicidad', '/dashboard/membresias'];

const SUPPORT_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "";

const PAGE_TITLES = [
  ["/dashboard/admin/conciliacion", "Conciliación de pagos"],
  ["/dashboard/admin/cuenta-bancaria", "Cuenta bancaria"],
  ["/dashboard/admin/ingresos", "Ingresos de membresías"],
  ["/dashboard/admin/planes", "Planes y precios"],
  ["/dashboard/admin/rutas", "Administrar rutas"],
  ["/dashboard/admin", "Administración"],
  ["/dashboard/reportes/rutas", "Todas mis rutas"],
  ["/dashboard/reportes/utilidad", "Reporte de utilidad"],
  ["/dashboard/reportes/cartera", "Reporte de cartera"],
  ["/dashboard/reportes/gastos", "Reporte de gastos"],
  ["/dashboard/reportes/cobranza", "Reporte de cobranza"],
  ["/dashboard/reportes/rentabilidad", "Reporte de rentabilidad"],
  ["/dashboard/reportes/mora", "Evolución de la mora"],
  ["/dashboard/reportes/cosechas", "Cosechas por mes de origen"],
  ["/dashboard/reportes/comparativo", "Reporte comparativo"],
  ["/dashboard/reportes/ubicaciones", "Mapa de cobros"],
  ["/dashboard/reportes", "Reportes"],
  ["/dashboard/ventas/perdidas", "Ventas en pérdida"],
  ["/dashboard/ventas/nueva", "Nueva venta"],
  ["/dashboard/ventas", "Ventas activas"],
  ["/dashboard/liquidar/abonar", "Registrar abono"],
  ["/dashboard/liquidar/reportar", "Reportar visita"],
  ["/dashboard/liquidar", "Liquidación"],
  ["/dashboard/clientes/crear", "Nuevo cliente"],
  ["/dashboard/clientes", "Clientes"],
  ["/dashboard/alertas", "Centro de alertas"],
  ["/dashboard/aportes", "Gestión de aportes"],
  ["/dashboard/gastos", "Control de gastos"],
  ["/dashboard/utilidades", "Utilidades"],
  ["/dashboard/recaudos", "Recaudos"],
  ["/dashboard/publicidad", "Publicidad"],
  ["/dashboard/trabajadores", "Trabajadores"],
  ["/dashboard/sueldos", "Cálculo de sueldo"],
  ["/dashboard/cierre-caja", "Cierre de caja"],
  ["/dashboard/membresias", "Membresía"],
  ["/dashboard/perfil", "Mi perfil"],
  ["/dashboard", "Dashboard"],
];

function getPageTitle(pathname) {
  return PAGE_TITLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))?.[1] || "Cartera";
}

// Menu items with role restrictions: adminOnly = true means only visible to admins (is_staff)
const allMenuItems = [
  { path: '/dashboard', label: 'Dashboard', icon: FiHome, adminOnly: true },
  { path: '/dashboard/alertas', label: 'Alertas', icon: FiBell, adminOnly: true, alertasOnly: true },
  { path: '/dashboard/aportes', label: 'Gestión Aportes', icon: FiDollar, adminOnly: true },
  { path: '/dashboard/gastos', label: 'Control Gastos', icon: FiTrendingDown },
  { path: '/dashboard/utilidades', label: 'Utilidades', icon: FiTrendingUp, adminOnly: true },
  { path: '/dashboard/ventas', label: 'Ventas Activas', icon: FiShoppingCart },
  { path: '/dashboard/ventas/perdidas', label: 'Ventas Pérdida', icon: FiTrendingDown, adminOnly: true },
  { path: '/dashboard/liquidar', label: 'Liquidación', icon: FiCheckCircle },
  { path: '/dashboard/recaudos', label: 'Recaudos', icon: FiPackage },
  { path: '/dashboard/publicidad', label: 'Publicidad', icon: FiMapPin },
  { path: '/dashboard/clientes', label: 'Clientes', icon: FiUsers },
  { path: '/dashboard/trabajadores', label: 'Trabajadores', icon: FiUsers, adminOnly: true },
  { path: '/dashboard/sueldos', label: 'Cálculo Sueldo', icon: FiTablet, adminOnly: true },
  { path: '/dashboard/cierre-caja', label: 'Cierre de Caja', icon: FiCreditCard },
  {
    label: 'Reportes', icon: FiBarChart2, adminOnly: true, submenu: [
      // `grupo` agrupa el submenú por la pregunta que responde cada reporte.
      { path: '/dashboard/reportes/rutas', label: 'Todas mis rutas', icon: FiGrid, grupo: 'Resultados' },
      { path: '/dashboard/reportes/utilidad', label: 'Utilidad', icon: FiPieChart, grupo: 'Resultados' },
      { path: '/dashboard/reportes/rentabilidad', label: 'Rentabilidad', icon: FiTrendingUp, grupo: 'Resultados' },
      { path: '/dashboard/reportes/comparativo', label: 'Comparativo', icon: FiBarChart2, grupo: 'Resultados' },
      { path: '/dashboard/reportes/cartera', label: 'Cartera', icon: FiActivity, grupo: 'Cartera' },
      { path: '/dashboard/reportes/mora', label: 'Evolución mora', icon: FiTrendingDown, grupo: 'Cartera' },
      { path: '/dashboard/reportes/cosechas', label: 'Cosechas', icon: FiLayers, grupo: 'Cartera' },
      { path: '/dashboard/reportes/cobranza', label: 'Cobranza', icon: FiCheckCircle, grupo: 'Operación' },
      { path: '/dashboard/reportes/gastos', label: 'Gastos', icon: FiDollar, grupo: 'Operación' },
      { path: '/dashboard/reportes/ubicaciones', label: 'Mapa de Cobros', icon: FiMapPin, grupo: 'Operación' },
    ]
  },
  { path: '/dashboard/membresias', label: 'Membresía', icon: FiShield },
  { path: '/dashboard/admin', label: 'Panel', icon: FiHome, rootOnly: true },
  { path: '/dashboard/admin/rutas', label: 'Administrar Rutas', icon: FiShield, rootOnly: true },
  { path: '/dashboard/admin/conciliacion', label: 'Conciliación Pagos', icon: FiCreditCard, rootOnly: true },
  { path: '/dashboard/admin/ingresos', label: 'Ingresos Membresías', icon: FiBarChart2, rootOnly: true },
  { path: '/dashboard/admin/planes', label: 'Planes y Precios', icon: FiTag, rootOnly: true },
  { path: '/dashboard/admin/cuenta-bancaria', label: 'Cuenta Bancaria', icon: FiDollar, rootOnly: true },
];

export default function DashboardLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, logout, selectedStore, isAuthenticated, loading, refreshSelectedStore } =
    useAuth();
  const { theme, toggleTheme } = useTheme();
  const isAdmin = user?.is_staff || user?.is_superuser;
  const isWorker = !isAdmin;
  const isRoot = user?.is_superuser === true;
  const manuallyExpired = selectedStore?.vencida_manualmente === true;
  const isRootImpersonating = isRoot && !!selectedStore;
  // Modo administración: el root sin entrar a una ruta gestiona el negocio (no opera una sucursal)
  const rootAdminMode = isRoot && !selectedStore;

  const salirDeRuta = () => {
    router.push('/dashboard/admin');
  };

  // Filter menu items based on role and mode
  const menuItems = allMenuItems.filter(item => {
    // Herramientas de administración: solo en el modo admin del root
    if (item.rootOnly) return rootAdminMode;
    if (item.alertasOnly && user?.username !== 'cavb1205') return false;
    // Ítems operativos de una ruta: ocultos para el root mientras administra (sin ruta seleccionada)
    if (rootAdminMode) return false;
    if (item.adminOnly && isWorker) return false;
    if (item.workerOnly && isAdmin) return false;
    return true;
  });

  const [storeInfo, setStoreInfo] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const closeOnEscape = event => { if (event.key === 'Escape') setIsMobileMenuOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isMobileMenuOpen]);
  const [reportesOpen, setReportesOpen] = useState(() => false);
  const [showTour, setShowTour] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [badgeVencer, setBadgeVencer] = useState(0);

  // Badge: créditos a ≤3 cuotas de vencer (por visitas, no por fecha)
  useEffect(() => {
    // Resetear al cambiar de tienda para no mostrar el conteo de la anterior
    setBadgeVencer(0);
    if (!selectedStore?.tienda?.id) return;
    let ignore = false;
    apiFetch(`/ventas/activas/t/${selectedStore.tienda.id}/`)
      .then(r => r.ok ? r.json() : [])
      .then(data => {
        if (ignore) return; // respuesta tardía de una tienda ya deseleccionada
        const activos = Array.isArray(data) ? data : [];
        const count = activos.filter(c => {
          if (c.estado_venta !== "Vigente" && c.estado_venta !== "Atrasado") return false;
          const cuotas = parseFloat(c.cuotas);
          const pagos = parseFloat(c.pagos_realizados);
          const atraso = parseFloat(c.dias_atrasados);
          if (isNaN(cuotas) || isNaN(pagos) || isNaN(atraso)) return false;
          const vr = Math.round(cuotas - pagos - atraso);
          return vr >= 0 && vr <= 3;
        }).length;
        setBadgeVencer(count);
      })
      .catch(() => {});
    return () => { ignore = true; };
  }, [selectedStore?.tienda?.id]);

  // Auto-open reportes submenu when on a report page
  useEffect(() => {
    if (pathname.startsWith('/dashboard/reportes')) {
      setReportesOpen(true);
    }
  }, [pathname]);

  // Global search shortcut ⌘K / Ctrl+K
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Show wizard for new registrations, tour for existing first-time users
  useEffect(() => {
    if (isAuthenticated && selectedStore && isAdmin) {
      const isNew = localStorage.getItem('cartera_onboarding_new') === '1';
      if (isNew) {
        setShowWizard(true);
        return; // wizard reemplaza al tour para nuevos usuarios
      }
      const tourDone = localStorage.getItem('cartera_tour_done');
      if (!tourDone) {
        setShowTour(true);
      }
    }
  }, [isAuthenticated, selectedStore, isAdmin]);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push("/login");
    } else if (!loading && !selectedStore && !user?.is_superuser) {
      router.push(isWorker ? "/select-store" : "/login");
    } else if (selectedStore) {
      if (!selectedStore.tienda?.id) {
        router.push("/select-store");
        return;
      }
      setStoreInfo({
        nombre: selectedStore.tienda.nombre,
        id: selectedStore.tienda.id,
      });
    }
  }, [loading, isAuthenticated, selectedStore, user, router, isWorker]);

  // Route guard: redirect workers away from admin-only pages
  useEffect(() => {
    if (!loading && isAuthenticated && isWorker) {
      const isAllowed = workerAllowedPaths.some(p => pathname.startsWith(p));
      if (!isAllowed) {
        router.push('/dashboard/liquidar');
      }
    }
  }, [loading, isAuthenticated, isWorker, pathname, router]);

  const [isExpired, setIsExpired] = useState(false);
  const [isGrace, setIsGrace] = useState(false);
  const [daysRemaining, setDaysRemaining] = useState(null);
  const [graceDaysRemaining, setGraceDaysRemaining] = useState(null);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    // Como máximo un refresco completo por minuto mientras solo se navega;
    // tras guardar algo (POST/PUT/DELETE) el siguiente cambio de pantalla refresca.
    if (isAuthenticated) refreshSelectedStore?.({ maxAgeMs: 60000 });
    sessionStorage.setItem('cartera_last_path', pathname);
  }, [pathname, isAuthenticated, refreshSelectedStore]);

  useEffect(() => {
    if (selectedStore) {
      if (selectedStore.vencida_manualmente) {
        setIsExpired(true);
        setIsGrace(false);
        setDaysRemaining(0);
        setGraceDaysRemaining(0);
        return;
      }
      // Parsear fecha_vencimiento como medianoche local (sin distorsión de zona horaria)
      const fechaBase = new Date(selectedStore.fecha_vencimiento);
      const vencimiento = new Date(
        fechaBase.getUTCFullYear(),
        fechaBase.getUTCMonth(),
        fechaBase.getUTCDate()
      );

      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);

      // Una preactivación vigente concede acceso temporal aunque la fecha
      // del plan anterior ya haya vencido. La solicitud queda pendiente de
      // confirmación, pero el usuario no debe ser expulsado del sistema.
      const preactivadaHasta = selectedStore.pre_activada_hasta
        ? new Date(`${selectedStore.pre_activada_hasta}T00:00:00`)
        : null;
      const preactivadaVigente = selectedStore.estado === 'Pre-activada'
        && preactivadaHasta
        && preactivadaHasta >= hoy;
      if (preactivadaVigente) {
        setIsExpired(false);
        setIsGrace(false);
        setDaysRemaining(null);
        setGraceDaysRemaining(Math.ceil((preactivadaHasta - hoy) / (1000 * 60 * 60 * 24)) + 1);
        return;
      }

      // Espejo exacto del backend: pendiente_pago = vencimiento+1d, vencida = vencimiento+2d
      const pendientePagoDate = new Date(vencimiento);
      pendientePagoDate.setDate(pendientePagoDate.getDate() + 1);
      const vencidaDate = new Date(vencimiento);
      vencidaDate.setDate(vencidaDate.getDate() + 2);

      const diffDays = Math.ceil((vencimiento - hoy) / (1000 * 60 * 60 * 24));
      const grace = hoy >= pendientePagoDate && hoy < vencidaDate;
      const graceDays = Math.ceil((vencidaDate - hoy) / (1000 * 60 * 60 * 24));
      const expired = hoy >= vencidaDate;

      setIsExpired(expired);
      setIsGrace(grace);
      setDaysRemaining(diffDays);
      setGraceDaysRemaining(graceDays);

      if (expired && !isWorker && !isRoot) {
        // Admins: solo dashboard y membresías para poder renovar.
        // Root está exento — puede entrar a cualquier ruta aunque esté vencida.
        const adminOk = pathname === '/dashboard' || pathname.includes('/select-store') || pathname.includes('/membresias') || pathname.includes('/admin/rutas');
        if (!adminOk) router.push('/dashboard');
      }
    } else {
      setIsExpired(false);
      setIsGrace(false);
      setDaysRemaining(null);
      setGraceDaysRemaining(null);
    }
  }, [selectedStore, pathname, router, isWorker, isRoot]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <LoadingSpinner />
      </div>
    );
  }

  if (!isAuthenticated || (!selectedStore && !isRoot)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <LoadingSpinner />
      </div>
    );
  }

  if (!isRoot && (manuallyExpired || (isExpired && isWorker)) && pathname !== '/dashboard/membresias') {
    const waMensaje = [
      'Hola, necesito ayuda con el pago del plan.',
      selectedStore?.tienda ? `Ruta: ${selectedStore.tienda.nombre} (ID ${selectedStore.tienda.id}).` : '',
      profile?.trabajador ? `Solicita: ${profile.trabajador}.` : '',
    ].filter(Boolean).join(' ');
    const waSoporte = SUPPORT_WHATSAPP
      ? `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(waMensaje)}`
      : '';
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
        <div className="max-w-sm w-full text-center">
          <div className="w-20 h-20 bg-rose-100 dark:bg-rose-900/30 rounded-[2rem] flex items-center justify-center mx-auto mb-6">
            <FiShield className="text-rose-500" size={36} />
          </div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight mb-3">
            Acceso Suspendido
          </h1>
          <p className="text-sm font-bold text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
            La suscripción de <span className="text-slate-700 dark:text-slate-200">{selectedStore?.tienda?.nombre}</span> {manuallyExpired ? 'fue vencida manualmente. El bloqueo es inmediato, sin período de gracia. Tus clientes, créditos y recaudos se conservan.' : 'ha vencido.'} Activa un plan para reactivar el acceso.
          </p>
          <button
            onClick={() => router.push('/dashboard/membresias')}
            className="w-full px-8 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 mb-3"
          >
            Activar / Renovar Plan
          </button>
          {waSoporte && (
            <a
              href={waSoporte}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 px-8 py-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 mb-3"
            >
              <FiMessageCircle size={14} /> ¿Necesitas ayuda? Escríbenos
            </a>
          )}
          <button
            onClick={() => router.push('/select-store')}
            className="w-full px-8 py-3 mb-3 text-indigo-600 dark:text-indigo-300 rounded-2xl font-bold text-xs"
          >
            Cambiar de ruta
          </button>
          <button
            onClick={() => { logout(); router.push('/login'); }}
            className="w-full px-8 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95"
          >
            Cerrar Sesión
          </button>
        </div>
      </div>
    );
  }

  const isTrial = selectedStore?.membresia?.nombre === 'Prueba';
  const showMembershipBadge = isAdmin && !isExpired && daysRemaining !== null && (isTrial || isGrace || daysRemaining <= 3);
  const badgeColor = isGrace || (daysRemaining !== null && daysRemaining <= 3)
    ? { pill: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-500/10', border: 'border-rose-200 dark:border-rose-500/20' }
    : { pill: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-500/10', border: 'border-amber-200 dark:border-amber-500/20' };
  const badgeLabel = isGrace
    ? `Gracia · ${graceDaysRemaining} día${graceDaysRemaining !== 1 ? 's' : ''} para bloqueo`
    : daysRemaining <= 0
      ? `Vence hoy · ${graceDaysRemaining} día${graceDaysRemaining !== 1 ? 's' : ''} para el bloqueo`
      : isTrial
        ? `Prueba · ${daysRemaining} día${daysRemaining !== 1 ? 's' : ''} restante${daysRemaining !== 1 ? 's' : ''}`
        : `Plan vence en ${daysRemaining} día${daysRemaining !== 1 ? 's' : ''}`;

  const isActive = (path) => {
    if (path.startsWith('/dashboard/admin')) return isRootNavigationActive(pathname, path);
    if (path === '/dashboard/ventas') {
      return pathname === '/dashboard/ventas' || (pathname.startsWith('/dashboard/ventas/') && !pathname.startsWith('/dashboard/ventas/perdidas'));
    }
    return pathname.startsWith(path);
  };
  const pageTitle = getPageTitle(pathname);

  return (
    <div className="flex flex-col h-screen h-[100svh] bg-slate-50 dark:bg-slate-950 md:flex-row overflow-hidden font-sans antialiased text-slate-900">
      {/* Mobile Top Bar */}
      <div className="md:hidden bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 p-4 flex justify-between items-center sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-xl shadow-lg shadow-indigo-200 dark:shadow-none">
            <FiShoppingBag className="text-white text-lg" />
          </div>
          <h1 className="text-xl font-black tracking-tighter text-slate-800 dark:text-white">
            {pageTitle}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSearchOpen(true)}
            title="Buscar (Ctrl+K)"
            aria-label="Buscar"
            className="p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-400"
          >
            <FiSearch size={18} />
          </button>
          <HelpMenu
            direction="down"
            onStartTour={() => setShowTour(true)}
            buttonClassName="p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-indigo-500 dark:text-indigo-400"
          />
          <button
            onClick={toggleTheme}
            title={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            className="p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-400"
          >
            {theme === "dark" ? <FiSun size={18} /> : <FiMoon size={18} />}
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={isMobileMenuOpen}
            className="p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-400"
          >
            {isMobileMenuOpen ? <FiX size={20} /> : <FiMenu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile — Banner trial/vencimiento */}
      {showMembershipBadge && (
        <div className={`md:hidden ${badgeColor.bg} border-b ${badgeColor.border} px-4 py-2 flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-1.5 h-1.5 rounded-full ${badgeColor.pill} shrink-0 animate-pulse`} />
            <span className={`text-[10px] font-black uppercase tracking-widest ${badgeColor.text} truncate`}>
              {badgeLabel}
            </span>
          </div>
          <Link href="/dashboard/membresias" className={`shrink-0 px-3 py-1 rounded-lg ${badgeColor.pill} text-white text-[9px] font-black uppercase tracking-widest`}>
            Activar
          </Link>
        </div>
      )}

      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-[60]">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)}></div>
          <div className="absolute left-0 top-0 w-80 h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col p-6 slide-in-from-left duration-300">
            <div className="flex items-center gap-3 mb-10">
              <div className="bg-indigo-600 p-2.5 rounded-2xl shrink-0">
                <FiShoppingBag className="text-white text-xl" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-black tracking-tight">Cartera</h1>
                <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest">Gestión de cartera</p>
              </div>
              <button type="button" aria-label="Cerrar navegación" onClick={() => setIsMobileMenuOpen(false)}
                className="shrink-0 p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><FiX size={20} /></button>
            </div>

            <nav className="flex-1 space-y-1.5 overflow-y-auto pr-2 custom-scrollbar">
              {rootAdminMode && (
                <div className="px-4 pt-1 pb-2">
                  <p className="text-[10px] font-black text-violet-500 uppercase tracking-[0.2em]">Administración</p>
                  <p className="text-[10px] font-bold text-slate-400 mt-0.5">Gestión global del negocio</p>
                </div>
              )}
              {menuItems.map((item) => item.submenu ? (
                <div key={item.label}>
                  <button
                    onClick={() => setReportesOpen(!reportesOpen)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-bold transition-all ${pathname.startsWith('/dashboard/reportes')
                      ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <item.icon size={18} />
                      {item.label}
                    </div>
                    <FiChevronDown size={14} className={`transition-transform duration-200 ${reportesOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {reportesOpen && (
                    <div className="ml-4 mt-1 space-y-1 border-l-2 border-slate-100 dark:border-slate-800 pl-3">
                      {item.submenu.map((sub, i) => (
                        <Fragment key={sub.path}>
                        {sub.grupo && sub.grupo !== item.submenu[i - 1]?.grupo && (
                          <p className={`px-4 pb-1 text-[10px] font-black uppercase tracking-widest text-slate-400 ${i ? "pt-3" : "pt-1"}`}>{sub.grupo}</p>
                        )}
                        <Link
                          href={sub.path}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-[13px] font-bold transition-all ${pathname.startsWith(sub.path)
                            ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200 dark:shadow-none translate-x-1"
                            : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            }`}
                        >
                          <sub.icon size={16} />
                          {sub.label}
                        </Link>
                        </Fragment>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  key={item.path}
                  href={item.path}
                  aria-current={isActive(item.path) && (item.path !== '/dashboard' || pathname === '/dashboard') ? 'page' : undefined}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all ${isActive(item.path) && (item.path !== '/dashboard' || (pathname === '/dashboard'))
                    ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200 dark:shadow-none translate-x-1"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <item.icon size={18} />
                    {item.label}
                  </div>
                  {item.path === '/dashboard/ventas' && badgeVencer > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${isActive(item.path) && pathname !== '/dashboard' ? 'bg-white/20 text-white' : 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'}`}>
                      {badgeVencer}
                    </span>
                  )}
                </Link>
              ))}
            </nav>

            <div className="mt-6 pt-6 pb-8 border-t border-slate-100 dark:border-slate-800 space-y-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[1rem] bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center font-black text-indigo-600">
                  {profile?.trabajador?.charAt(0) || "U"}
                </div>
                <div>
                  <p className="text-xs font-black truncate">{profile?.trabajador || "Usuario"}</p>
                  <p className="text-[10px] text-slate-400 font-bold truncate max-w-[180px]">{storeInfo?.nombre}</p>
                  {isWorker && selectedStore?.tienda?.caja !== undefined && (
                    <div className={`mt-1.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest w-fit ${selectedStore.tienda.caja >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600' : 'bg-rose-50 dark:bg-rose-900/20 text-rose-600'}`}>
                      <FiDollar size={10} />
                      Caja: {formatMoney(selectedStore.tienda.caja)}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    router.push("/select-store");
                  }}
                  className="flex items-center justify-center gap-2 py-3.5 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-100 dark:hover:bg-slate-700 transition-all border border-slate-100 dark:border-slate-800 shadow-sm active:scale-95"
                >
                  <FiRefreshCw size={16} />
                  Ruta
                </button>
                <Link
                  href="/guia-rapida"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 py-3.5 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-all active:scale-95"
                >
                  <FiBookOpen size={16} />
                  Guía
                </Link>
                <Link
                  href="/dashboard/perfil"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center justify-center gap-2 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 ${isAdmin ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/40' : 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40'}`}
                >
                  {isAdmin ? <FiSettings size={16} /> : <FiKey size={16} />}
                  {isAdmin ? "Ajustes" : "Clave"}
                </Link>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    logout();
                  }}
                  className="flex items-center justify-center gap-2 py-3.5 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-all active:scale-95"
                >
                  <FiLogOut size={16} />
                  Salir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-72 h-screen bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 transition-all duration-300">
        <div className="p-8 pb-10">
          <div className="flex items-center gap-4 group cursor-pointer">
            <div className="bg-indigo-600 p-3 rounded-2xl shadow-xl shadow-indigo-500/20 group-hover:scale-110 transition-transform">
              <FiShoppingBag className="text-white text-xl" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tighter text-slate-800 dark:text-white">Cartera</h1>
              <span className="text-[9px] font-black text-indigo-500 tracking-[0.3em] uppercase">Control Panel</span>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-5 overflow-y-auto custom-scrollbar space-y-1">
          {rootAdminMode && (
            <div className="px-4 pt-1 pb-3">
              <p className="text-[10px] font-black text-violet-500 uppercase tracking-[0.2em]">Administración</p>
              <p className="text-[10px] font-bold text-slate-400 mt-0.5">Gestión global del negocio</p>
            </div>
          )}
          {menuItems.map((item) => item.submenu ? (
            <div key={item.label}>
              <button
                onClick={() => setReportesOpen(!reportesOpen)}
                className={`w-full flex items-center justify-between group px-5 py-3.5 rounded-[1.25rem] text-[13px] font-bold transition-all ${pathname.startsWith('/dashboard/reportes')
                  ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600"
                  }`}
              >
                <div className="flex items-center gap-4">
                  <item.icon size={18} />
                  <span className="tracking-tight">{item.label}</span>
                </div>
                <FiChevronDown size={14} className={`transition-transform duration-200 ${reportesOpen ? 'rotate-180' : ''}`} />
              </button>
              {reportesOpen && (
                <div className="ml-5 mt-1 space-y-0.5 border-l-2 border-slate-100 dark:border-slate-800 pl-3">
                  {item.submenu.map((sub, i) => (
                    <Fragment key={sub.path}>
                    {sub.grupo && sub.grupo !== item.submenu[i - 1]?.grupo && (
                      <p className={`px-4 pb-1 text-[10px] font-black uppercase tracking-widest text-slate-400 ${i ? "pt-3" : "pt-1"}`}>{sub.grupo}</p>
                    )}
                    <Link
                      href={sub.path}
                      className={`flex items-center justify-between group px-4 py-2.5 rounded-xl text-[12px] font-bold transition-all relative overflow-hidden ${pathname.startsWith(sub.path)
                        ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-lg shadow-slate-400/20 dark:shadow-none"
                        : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600"
                        }`}
                    >
                      <div className="flex items-center gap-3 relative z-10">
                        <sub.icon size={15} className={`${pathname.startsWith(sub.path) ? "text-white" : "group-hover:text-indigo-600"}`} />
                        <span className="tracking-tight">{sub.label}</span>
                      </div>
                      {pathname.startsWith(sub.path) && (
                        <div className="w-1 h-4 bg-white rounded-full relative z-10"></div>
                      )}
                    </Link>
                    </Fragment>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Link
              key={item.path}
              href={item.path}
              aria-current={isActive(item.path) && (item.path !== '/dashboard' || pathname === '/dashboard') ? 'page' : undefined}
              className={`flex items-center justify-between group px-5 py-3.5 rounded-[1.25rem] text-[13px] font-bold transition-all relative overflow-hidden ${isActive(item.path) && (item.path !== '/dashboard' || (pathname === '/dashboard'))
                ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-2xl shadow-slate-400/20 dark:shadow-none"
                : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600"
                }`}
            >
              <div className="flex items-center gap-4 relative z-10">
                <item.icon size={18} className={`${isActive(item.path) ? "text-white" : "group-hover:text-indigo-600"}`} />
                <span className="tracking-tight">{item.label}</span>
              </div>
              <div className="flex items-center gap-2 relative z-10">
                {item.path === '/dashboard/ventas' && badgeVencer > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${isActive(item.path) ? 'bg-white/20 text-white' : 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'}`}>
                    {badgeVencer}
                  </span>
                )}
                {isActive(item.path) && (item.path !== '/dashboard' || pathname === '/dashboard') && (
                  <div className="w-1 h-5 bg-white rounded-full"></div>
                )}
              </div>
            </Link>
          ))}
        </nav>

        {/* User Info & Actions */}
        <div className="p-6 mt-auto">
          <div className="glass rounded-[2rem] p-5 shadow-2xl shadow-slate-200 dark:shadow-none border-slate-100 dark:border-slate-800 group">
            <div className="flex items-center gap-4 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500 flex items-center justify-center text-white font-black text-lg shadow-lg shadow-indigo-200 dark:shadow-none group-hover:rotate-[10deg] transition-transform">
                {profile?.trabajador?.charAt(0) || "U"}
              </div>
              <div className="overflow-hidden">
                <p className="text-[13px] font-black text-slate-800 dark:text-white truncate">{profile?.trabajador || "Usuario"}</p>
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
                  <FiShoppingBag className="text-indigo-500" />
                  <span className="truncate">{storeInfo?.nombre}</span>
                  <span className={`ml-1 px-1.5 py-0.5 rounded text-[8px] font-black tracking-widest ${isAdmin ? 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600'}`}>
                    {isAdmin ? 'ADMIN' : 'COBRADOR'}
                  </span>
                </div>
                {isWorker && selectedStore?.tienda?.caja !== undefined && (
                  <div className={`mt-2 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest w-fit ${selectedStore.tienda.caja >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600' : 'bg-rose-50 dark:bg-rose-900/20 text-rose-600'}`}>
                    <FiDollar size={10} />
                    Caja: {formatMoney(selectedStore.tienda.caja)}
                  </div>
                )}
              </div>
            </div>

            {/* Badge trial / vencimiento */}
            {showMembershipBadge && (
              <Link
                href="/dashboard/membresias"
                className={`flex items-center justify-between gap-2 mb-4 px-3.5 py-2.5 rounded-2xl ${badgeColor.bg} border ${badgeColor.border} hover:opacity-80 transition-opacity group`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-1.5 h-1.5 rounded-full ${badgeColor.pill} shrink-0 animate-pulse`} />
                  <div className="min-w-0">
                    <p className={`text-[9px] font-black uppercase tracking-widest ${badgeColor.text} truncate`}>
                      {isGrace ? 'Período de gracia' : isTrial ? 'Prueba gratuita' : 'Plan por vencer'}
                    </p>
                    <p className={`text-[10px] font-black ${badgeColor.text}`}>
                      {badgeLabel}
                    </p>
                  </div>
                </div>
                <span className={`shrink-0 px-2.5 py-1 rounded-xl ${badgeColor.pill} text-white text-[9px] font-black uppercase tracking-widest`}>
                  Activar
                </span>
              </Link>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => router.push("/select-store")}
                title="Cambiar Ruta"
                aria-label="Cambiar ruta"
                className="p-3 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-900/40 hover:text-indigo-600 transition-all flex justify-center"
              >
                <FiRefreshCw size={16} />
              </button>
              <button
                onClick={toggleTheme}
                title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
                aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
                className="p-3 bg-slate-50 dark:bg-slate-800 text-amber-500 dark:text-indigo-400 rounded-xl hover:bg-amber-50 dark:hover:bg-indigo-900/40 transition-all flex justify-center"
              >
                {theme === "dark" ? <FiSun size={16} /> : <FiMoon size={16} />}
              </button>
              <HelpMenu
                direction="up"
                onStartTour={() => setShowTour(true)}
                buttonClassName="w-full p-3 bg-slate-50 dark:bg-slate-800 text-indigo-500 dark:text-indigo-400 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-900/40 transition-all flex justify-center"
              />
              <button
                onClick={logout}
                title="Cerrar Sesión"
                aria-label="Cerrar sesión"
                className="p-3 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 rounded-xl hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-all flex justify-center"
              >
                <FiLogOut size={16} />
              </button>
            </div>
            <div className="mt-2">
              <Link
                href="/dashboard/perfil"
                className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-all"
              >
                {isAdmin ? <FiSettings size={13} /> : <FiKey size={13} />}
                {isAdmin ? "Ajustes" : "Contraseña"}
              </Link>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 transition-all duration-300 relative">
        {/* Desktop Header */}
        <header className="hidden md:flex items-center justify-between px-10 py-8 bg-transparent">
          <div className="flex items-center gap-4">
            <div className="p-2.5 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/60 dark:border-slate-800 text-indigo-600">
            <FiActivity size={20} />
            </div>
            <h2 className="text-xl font-black text-slate-800 dark:text-white tracking-tight">
              {pageTitle}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setSearchOpen(true)}
              title="Buscar (⌘K)"
              className="flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 hover:text-indigo-500 hover:border-indigo-200 dark:hover:border-indigo-700 transition-all shadow-sm group"
            >
              <FiSearch size={15} />
              <span className="text-[11px] font-black uppercase tracking-widest">Buscar</span>
              <kbd className="hidden lg:flex items-center gap-0.5 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[9px] font-black text-slate-400 uppercase">⌘K</kbd>
            </button>
            <div className="h-10 w-[1px] bg-slate-200 dark:bg-slate-800 mx-2"></div>
            <div className="flex items-center gap-4 pl-2">
              <div className="text-right hidden sm:block">
                <p className="text-[11px] font-black text-indigo-500 uppercase tracking-widest">Operación Activa</p>
                <p className="text-[13px] font-black text-slate-800 dark:text-white">{profile?.trabajador}</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-slate-200 dark:bg-slate-800 border-2 border-white dark:border-slate-900 shadow-xl flex items-center justify-center font-black text-slate-500">
                {profile?.trabajador?.charAt(0)}
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar min-h-0" style={{ WebkitOverflowScrolling: 'touch' }}>
          {isRootImpersonating && (
            <div className="sticky top-0 z-30 bg-violet-600 text-white px-4 md:px-8 py-2.5 flex items-center justify-between gap-3 shadow-lg">
              <div className="flex items-center gap-2 min-w-0">
                <FiEye size={14} className="shrink-0" />
                <span className="text-[11px] font-black uppercase tracking-widest truncate">
                  Viendo la ruta {selectedStore?.tienda?.nombre} como root
                </span>
              </div>
              <button
                onClick={salirDeRuta}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-[10px] font-black uppercase tracking-widest transition-colors"
              >
                <FiX size={12} /> Salir de la ruta
              </button>
            </div>
          )}
          <div className="max-w-full mx-auto px-4 md:px-8 pb-10 pt-0">
            {children}
          </div>
        </main>

      </div>

      {/* Búsqueda global */}
      <GlobalSearch isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Modal de inactividad con renovación de sesión */}
      <SessionTimeout />

      {/* Aviso global de conectividad (cobradores en calle con señal intermitente) */}
      <OfflineBanner />

      {/* Wizard de configuración inicial (solo nuevos registros) */}
      <OnboardingWizard
        isOpen={showWizard}
        onClose={() => {
          localStorage.removeItem('cartera_onboarding_new');
          localStorage.setItem('cartera_tour_done', '1');
          setShowWizard(false);
        }}
        tienda={selectedStore?.tienda}
      />

      {/* Tour de bienvenida (usuarios existentes sin tour previo) */}
      <OnboardingTour
        isOpen={showTour}
        onClose={() => {
          localStorage.setItem('cartera_tour_done', '1');
          setShowTour(false);
        }}
        isAdmin={isAdmin}
      />
    </div>
  );
}
