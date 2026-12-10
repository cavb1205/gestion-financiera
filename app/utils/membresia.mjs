export const MAX_DATOS_TRANSFERENCIA = 2000;

// Solo se formatea la cuenta que recibió la solicitud, nunca la cuenta actual.
export function textoTransferencia(cuenta) {
  if (typeof cuenta?.datos_transferencia === 'string' && cuenta.datos_transferencia.trim()) {
    return cuenta.datos_transferencia;
  }
  return ['titular', 'banco', 'tipo', 'numero']
    .map(key => typeof cuenta?.[key] === 'string' ? cuenta[key].trim() : '')
    .filter(Boolean).join('\n');
}

export function faseRenovacion(solicitud) {
  if (!solicitud) return 'renovar';
  if (solicitud.estado === 'pendiente') return 'pagar';
  if (['pendiente_confirmacion', 'procesando', 'pre_aprobada'].includes(solicitud.estado)) return 'revision';
  if (['confirmada', 'aprobada'].includes(solicitud.estado)) return 'confirmada';
  return 'cerrada';
}

export function estadoAcceso(membresia, hoy) {
  if (membresia.vencida_manualmente) return { label: 'Vencida', tone: 'rose', blocked: true };
  if (membresia.estado === 'Pre-activada' && membresia.pre_activada_hasta >= hoy) {
    return { label: 'Acceso temporal', tone: 'amber', blocked: false };
  }
  if (membresia.estado === 'Pre-activada' || membresia.estado === 'Vencida') {
    return { label: 'Vencida', tone: 'rose', blocked: true };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(membresia.fecha_vencimiento || '')) {
    return { label: 'Estado por verificar', tone: 'amber', blocked: true };
  }
  if (membresia.fecha_vencimiento >= hoy) return { label: 'Activa', tone: 'emerald', blocked: false };
  const bloqueo = new Date(`${membresia.fecha_vencimiento}T12:00:00Z`);
  bloqueo.setUTCDate(bloqueo.getUTCDate() + 2);
  if (bloqueo.toISOString().slice(0, 10) <= hoy) return { label: 'Vencida', tone: 'rose', blocked: true };
  return { label: 'Pendiente de renovación', tone: 'amber', blocked: false };
}

// Días antes del vencimiento en que se empieza a avisar (antes 3).
export const DIAS_AVISO_MEMBRESIA = 5;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
function diasEntre(desde, hasta) {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000);
}
function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Aviso de vencimiento para la franja superior y la ventana diaria.
// Espejo de las reglas del backend: gracia el día V+1, bloqueo desde V+2.
// Devuelve null cuando no hay nada que avisar.
export function avisoMembresia(membresia, hoy) {
  if (!membresia || !FECHA.test(hoy || '')) return null;
  const { fecha_vencimiento: vence, estado, pre_activada_hasta: temporalHasta, vencida_manualmente: manual } = membresia;
  if (manual) return { nivel: 'bloqueada', manual: true };
  if (estado === 'Pre-activada' && FECHA.test(temporalHasta || '') && temporalHasta >= hoy) {
    return { nivel: 'temporal', hasta: temporalHasta };
  }
  if (!FECHA.test(vence || '')) return null;
  const dias = diasEntre(hoy, vence);
  const bloqueo = sumarDias(vence, 2);
  const prueba = membresia.membresia?.nombre === 'Prueba';
  if (dias <= -2 || estado === 'Vencida') return { nivel: 'bloqueada', dias, vence, bloqueo, prueba };
  if (dias > DIAS_AVISO_MEMBRESIA) return null;
  return { nivel: dias <= 1 ? 'urgente' : 'aviso', dias, vence, bloqueo, prueba, ventana: dias <= 1 };
}

// Textos del aviso. `fecha` formatea 'YYYY-MM-DD' (con día de la semana).
export function textoAvisoMembresia(aviso, ruta, fecha = (f) => f) {
  if (!aviso) return null;
  const de = ruta ? ` de ${ruta}` : '';
  if (aviso.nivel === 'temporal') {
    return {
      titulo: 'Pago en revisión',
      detalle: `Recibimos el comprobante. Puedes seguir trabajando hasta el ${fecha(aviso.hasta)} mientras se confirma el pago.`,
      accion: 'Ver estado',
    };
  }
  if (aviso.nivel === 'bloqueada') {
    return aviso.manual
      ? { titulo: `La membresía${de} está suspendida`, detalle: 'Escríbenos para revisar el caso. Tus clientes, créditos y pagos se conservan.', accion: 'Ver membresía' }
      : { titulo: `La membresía${de} venció`, detalle: 'Paga la membresía y sube la foto del comprobante: el acceso se reactiva apenas lo envías. Tus clientes, créditos y pagos se conservan.', accion: 'Pagar ahora' };
  }
  const plan = aviso.prueba ? `La prueba gratis${de}` : `La membresía${de}`;
  const verbo = aviso.prueba ? 'termina' : 'vence';
  const pago = 'Paga y sube la foto del comprobante desde la app: toma un par de minutos.';
  if (aviso.dias === -1) {
    return {
      titulo: `${plan} venció ayer`,
      detalle: `Mañana, ${fecha(aviso.bloqueo)}, se bloquea el acceso. ${pago}`,
      accion: 'Pagar ahora',
    };
  }
  const cuando = aviso.dias === 0 ? 'hoy' : aviso.dias === 1 ? 'mañana' : `en ${aviso.dias} días`;
  return {
    titulo: `${plan} ${verbo} ${cuando}`,
    detalle: `${aviso.dias >= 2 ? `${verbo === 'vence' ? 'Vence' : 'Termina'} el ${fecha(aviso.vence)}. ` : ''}Si no se paga, el acceso se bloquea el ${fecha(aviso.bloqueo)}. ${pago}`,
    accion: 'Pagar ahora',
  };
}
