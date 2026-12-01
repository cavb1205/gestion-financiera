import { useState, useEffect } from "react";
import {
  FiPieChart,
  FiDollarSign,
  FiTrendingUp,
  FiTrendingDown,
  FiCreditCard,
} from "react-icons/fi";
import { Doughnut } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
import { formatMoney } from "../../utils/format";
import { plataEnCaja, resumenPeriodo } from "./dashboard-model.mjs";

ChartJS.register(ArcElement, Tooltip, Legend);

export default function GraficoDona({ data }) {
  const [activeTab, setActiveTab] = useState("mes");
  const [chartData, setChartData] = useState(null);

  useEffect(() => {
    if (!data || !data.tienda) return;

    // Mismas reglas que los reportes: interés cobrado (capital primero) y capital perdido.
    const r = resumenPeriodo(data.tienda, activeTab === "ano" ? "ano" : activeTab === "general" ? "total" : "mes");
    const { interes: utilidad, gastos, perdidas, retiros, aportes, prestado: ventasNetas } = r;
    const beneficioNeto = r.resultado;

    // Colores profesionales para el gráfico
    const colors = {
      utilidad: "rgba(16, 185, 129, 0.9)", // Verde para utilidades
      gastos: "rgba(239, 68, 68, 0.9)", // Rojo para gastos
      retiros: "rgba(139, 92, 246, 0.9)", // Morado para retiros
      perdidas: "rgba(220, 38, 38, 0.9)", // Rojo oscuro para pérdidas
      aportes: "rgba(59, 130, 246, 0.9)", // Azul para aportes
    };

    // Determinar la etiqueta de utilidad según la pestaña
    const utilidadLabel = r.estimado ? "Interés estimado" : "Interés cobrado";
    const resultadoLabel = activeTab === "general" ? "Resultado histórico" : "Resultado";

    // Datos para el gráfico de dona
    const chartDataConfig = {
      labels: [
        utilidadLabel,
        "Gastos",
        "Retiros",
        "Pérdidas",
        "Aportes",
      ],
      datasets: [
        {
          data: [utilidad, gastos, retiros, perdidas, aportes],
          backgroundColor: [
            colors.utilidad,
            colors.gastos,
            colors.retiros,
            colors.perdidas,
            colors.aportes,
          ],
          borderColor: [
            "rgba(16, 185, 129, 1)",
            "rgba(239, 68, 68, 1)",
            "rgba(139, 92, 246, 1)",
            "rgba(220, 38, 38, 1)",
            "rgba(59, 130, 246, 1)",
          ],
          borderWidth: 1,
        },
      ],
    };

    setChartData({
      chartData: chartDataConfig,
      utilidad,
      gastos,
      retiros,
      perdidas,
      beneficioNeto,
      ventasNetas,
      aportes,
      margen: r.margen ?? 0,
      utilidadLabel,
      resultadoLabel,
    });
  }, [data, activeTab]);

  if (!chartData) {
    return (
      <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="ml-4 text-gray-600 mt-3">Cargando gráfico...</p>
        </div>
      </div>
    );
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          usePointStyle: true,
          padding: 20,
          font: {
            size: 12,
          },
        },
      },
      tooltip: {
        callbacks: {
          label: function (context) {
            let label = context.label || "";
            if (label) {
              label += ": ";
            }
            label += formatMoney(context.raw);
            return label;
          },
        },
      },
    },
  };

  // Función para formatear números en millones o miles
  const formatCurrency = (value) => {
    if (!value && value !== 0) return "$0";

    const numValue = parseFloat(value);
    if (numValue >= 1000000) {
      return "$" + (numValue / 1000000).toFixed(1) + "M";
    } else if (numValue >= 1000) {
      return "$" + (numValue / 1000).toFixed(1) + "K";
    }
    return "$" + numValue.toFixed(0);
  };

  const caja = parseFloat(data.tienda.caja) || 0;
  const dineroPorCobrar = parseFloat(data.tienda.dinero_x_cobrar) || 0;
  const porcentajeLiquidez = plataEnCaja(data.tienda) ?? 0;
  const cajaNegativa = caja < 0;

  return (
    <div className="lg:col-span-2 glass rounded-[2.5rem] p-5 sm:p-8 transition-all duration-500 hover:shadow-[0_20px_50px_rgba(79,70,229,0.1)] border-indigo-500/10 group">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-10">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/10 rounded-2xl">
              <FiPieChart className="text-indigo-600 dark:text-indigo-400 group-hover:rotate-12 transition-transform" />
            </div>
            Inteligencia Financiera
          </h2>
          <p className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mt-1 ml-1">Análisis de Rendimiento</p>
        </div>
        
        <div className="flex p-1.5 bg-slate-100/50 dark:bg-slate-800/50 backdrop-blur-md rounded-[1.25rem] border border-slate-200/50 dark:border-slate-700/50 self-end sm:self-auto">
          {["mes", "ano", "general"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all duration-300 ${
                activeTab === tab
                  ? "bg-white dark:bg-slate-700 shadow-xl shadow-indigo-500/10 text-indigo-600 dark:text-indigo-300 scale-105"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {tab === "ano" ? "Año" : tab === "general" ? "Histórico" : "Mes"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-12">
        {/* Chart Viewport */}
        <div className="lg:col-span-2 relative min-h-[300px] flex items-center justify-center">
          <div className="w-full h-full absolute inset-0 bg-indigo-500/5 blur-[80px] rounded-full pointer-events-none"></div>
          <div className="relative w-full h-[320px]">
            <Doughnut 
              data={chartData.chartData} 
              options={{
                ...options,
                cutout: '75%',
                plugins: {
                  ...options.plugins,
                  legend: { display: false }
                }
              }} 
            />
            {/* Center Summary */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{chartData.resultadoLabel}</span>
              <span className={`text-2xl font-black ${chartData.beneficioNeto >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                {formatCurrency(chartData.beneficioNeto)}
              </span>
              <span className="text-[9px] font-black px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-500 mt-1">
                {chartData.margen.toFixed(0)}% del interés
              </span>
            </div>
          </div>
        </div>

        {/* Detailed Metrics Panel */}
        <div className="lg:col-span-3 space-y-3">
           <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Desglose de Operación</p>
           
           <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
             <div className="p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/50 hover:border-indigo-500/20 transition-colors">
               <div className="flex justify-between items-center mb-1">
                 <span className="text-[10px] font-bold text-slate-500 uppercase">Interés</span>
                 <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
               </div>
               <p className="text-xl font-black text-slate-800 dark:text-white">{formatCurrency(chartData.utilidad)}</p>
               <span className="text-[9px] font-bold text-slate-400 uppercase">{chartData.utilidadLabel}</span>
             </div>

             <div className="p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/50">
               <div className="flex justify-between items-center mb-1">
                 <span className="text-[10px] font-bold text-slate-500 uppercase">Gastos</span>
                 <div className="w-1.5 h-1.5 rounded-full bg-rose-500"></div>
               </div>
               <p className="text-xl font-black text-slate-800 dark:text-white">{formatCurrency(chartData.gastos)}</p>
               <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">{chartData.perdidas > 0 ? `+ ${formatCurrency(chartData.perdidas)} capital perdido` : "De la operación"}</span>
             </div>

             <div className="p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/50">
               <div className="flex justify-between items-center mb-1">
                 <span className="text-[10px] font-bold text-slate-500 uppercase">Retiros</span>
                 <div className="w-1.5 h-1.5 rounded-full bg-purple-500"></div>
               </div>
               <p className="text-xl font-black text-slate-800 dark:text-white">{formatCurrency(chartData.retiros)}</p>
               <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Utilidad retirada</span>
             </div>

             <div className={`p-4 rounded-2xl border transition-all ${
               chartData.beneficioNeto >= 0 
                 ? 'bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-500/20' 
                 : 'bg-rose-50/30 dark:bg-rose-950/20 border-rose-500/20'
             }`}>
               <div className="flex justify-between items-center mb-1">
                 <span className="text-[10px] font-bold text-slate-500 uppercase">Resultado</span>
                 <FiTrendingUp className={chartData.beneficioNeto >= 0 ? 'text-emerald-500' : 'text-rose-500'} />
               </div>
               <p className={`text-xl font-black ${chartData.beneficioNeto >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                 {formatCurrency(chartData.beneficioNeto)}
               </p>
               <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">{chartData.resultadoLabel}</span>
             </div>
           </div>

           {/* Inversion Highlights */}
           <div className="mt-6 flex items-center justify-between p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-800/50">
              <div className="flex items-center gap-3">
                <FiDollarSign className="text-indigo-600" />
                <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-widest">Aportes de capital</span>
              </div>
              <p className="text-lg font-black text-slate-800 dark:text-white">{formatCurrency(chartData.aportes)}</p>
           </div>
        </div>
      </div>

      {/* Liquidity Grid Header */}
      <div className="mt-16 pt-8 border-t border-slate-100 dark:border-slate-800/50">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-8 text-center sm:text-left">Dónde está la plata</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className={`relative overflow-hidden p-6 rounded-[2rem] border group/card ${cajaNegativa ? "bg-rose-50/50 dark:bg-rose-950/10 border-rose-100 dark:border-rose-800/20" : "bg-emerald-50/50 dark:bg-emerald-950/10 border-emerald-100 dark:border-emerald-800/20"}`}>
            <div className="absolute top-0 right-0 p-8 opacity-10 group-hover/card:scale-125 transition-transform duration-700">
              <FiDollarSign className={`text-8xl ${cajaNegativa ? "text-rose-600" : "text-emerald-600"}`} />
            </div>
            <div className="relative">
              <span className={`text-[10px] font-black uppercase tracking-widest block mb-2 ${cajaNegativa ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>Caja disponible</span>
              <p className="whitespace-nowrap text-2xl sm:text-3xl xl:text-2xl 2xl:text-3xl font-black text-slate-800 dark:text-white mb-2">{formatMoney(caja)}</p>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${cajaNegativa ? "bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300" : "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"}`}>{cajaNegativa ? "Revisar" : "En caja"}</span>
                <span className="text-[10px] font-bold text-slate-400 italic">{cajaNegativa ? "Saldo negativo" : "Fondos disponibles"}</span>
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden p-6 rounded-[2rem] bg-indigo-50/50 dark:bg-indigo-950/10 border border-indigo-100 dark:border-indigo-800/20 group/card">
            <div className="absolute top-0 right-0 p-8 opacity-10 group-hover/card:scale-125 transition-transform duration-700">
              <FiCreditCard className="text-8xl text-indigo-600" />
            </div>
            <div className="relative">
              <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest block mb-2">Por cobrar</span>
              <p className="whitespace-nowrap text-2xl sm:text-3xl xl:text-2xl 2xl:text-3xl font-black text-slate-800 dark:text-white mb-2">{formatMoney(dineroPorCobrar)}</p>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-slate-400 italic">Saldo de los créditos activos (capital + interés)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Liquidity Ratio Analysis */}
        <div className="mt-8 p-6 rounded-[2rem] bg-slate-50/50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/50">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Plata en caja</span>
              <p className="text-xs text-slate-400">De lo que tiene la ruta (caja + por cobrar), cuánto está en caja sin prestar</p>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                {porcentajeLiquidez.toFixed(1)}%
              </span>
            </div>
          </div>
          <div className="h-4 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden p-1 border border-slate-300 dark:border-slate-700">
            <div 
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-1000" 
              style={{ width: `${Math.min(100, porcentajeLiquidez)}%` }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  );
}
