// Créditos sin registro de un día: les tocaba cuota y no tienen pago ni falla (backend
// Tiendas/sin_registro.py, mismo criterio que «No visitados» de Cobranza). Lo usan Liquidar,
// Cierre de Caja y el dashboard.
import { parseMoney } from "./format.js";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Normaliza la respuesta. Devuelve null si falta o no corresponde a ``fecha`` (si se indica). */
export function leerSinRegistro(data, fecha) {
  if (!data || !FECHA.test(data.fecha || "") || (fecha && data.fecha !== fecha) || !Array.isArray(data.creditos)) return null;
  const creditos = data.creditos
    .filter((c) => c && Number.isFinite(Number(c.venta_id)))
    .map((c) => ({
      ventaId: Number(c.venta_id), clienteId: c.cliente_id ?? null,
      cliente: String(c.cliente || "").trim() || `Crédito ${c.venta_id}`,
      cuota: parseMoney(c.cuota), vencido: Boolean(c.vencido),
    }));
  return {
    fecha: data.fecha, diaSinCobro: Boolean(data.dia_sin_cobro), cantidad: creditos.length,
    pendiente: creditos.reduce((total, c) => total + c.cuota, 0), creditos,
  };
}

export const textoCreditos = (n) => `${n} ${n === 1 ? "crédito" : "créditos"}`;
