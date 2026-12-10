// Calendario cuota por cuota de créditos semanales y mensuales (backend
// Ventas/calendario.py::cronograma_venta, campo «cronograma» del detalle de la venta).
import { parseMoney } from "./format.js";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ESTADOS = ["pagada", "vencida", "hoy", "parcial", "pendiente"];

/** Días entre dos fechas YYYY-MM-DD (b − a), sin depender de la zona del navegador. */
export function diasEntre(a, b) {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

/** Normaliza el cronograma y resume lo que importa: próxima cuota y lo vencido. null si no hay. */
export function leerCronograma(data) {
  if (!data || !FECHA.test(data.fecha_consulta || "") || !Array.isArray(data.cuotas) || !data.cuotas.length) return null;
  const cuotas = data.cuotas
    .filter((c) => c && FECHA.test(c.fecha || "") && ESTADOS.includes(c.estado))
    .map((c) => ({
      numero: Number(c.numero), fecha: c.fecha, valor: parseMoney(c.valor),
      abonado: parseMoney(c.abonado), pendiente: parseMoney(c.pendiente),
      estado: c.estado, pagadaEl: FECHA.test(c.pagada_el || "") ? c.pagada_el : null,
    }));
  if (!cuotas.length) return null;
  const hoy = data.fecha_consulta;
  const vencidas = cuotas.filter((c) => c.estado === "vencida");
  const proxima = cuotas.find((c) => c.estado !== "pagada") || null;
  return {
    hoy, plazo: data.plazo, cuotas,
    pagadas: cuotas.filter((c) => c.estado === "pagada").length,
    vencidas: vencidas.length,
    importeVencido: vencidas.reduce((t, c) => t + c.pendiente, 0),
    proxima: proxima ? { ...proxima, dias: diasEntre(hoy, proxima.fecha) } : null,
    siguiente: cuotas.find((c) => c.fecha >= hoy && c.estado !== "pagada") || null,
  };
}

/** «hoy», «mañana», «en 5 días», «hace 3 días». */
export function cuandoToca(dias) {
  if (dias === 0) return "hoy";
  if (dias === 1) return "mañana";
  if (dias === -1) return "ayer";
  return dias > 0 ? `en ${dias} días` : `hace ${-dias} días`;
}
