import test from 'node:test';
import assert from 'node:assert/strict';
import { textoTransferencia, faseRenovacion, estadoAcceso } from '../app/utils/membresia.mjs';

const texto = '00.000.000-0\nSERVICIOS DE PRUEBA\nBanco Ficticio\nCuenta Corriente\n000001';

test('copiar la cuenta conserva RUT, orden, saltos y ceros sin reformatearlos', () => {
  assert.equal(textoTransferencia({ datos_transferencia: texto, numero: 'cuenta anterior' }), texto);
});

test('las solicitudes históricas conservan sus cuatro datos originales sin inventar un RUT', () => {
  assert.equal(textoTransferencia({ titular: 'Titular original', banco: 'Banco original', tipo: 'Corriente', numero: '00123' }), 'Titular original\nBanco original\nCorriente\n00123');
  assert.equal(textoTransferencia(null), '');
  assert.equal(textoTransferencia({ titular: null, numero: 123 }), '');
});

test('una transferencia pendiente siempre se puede retomar', () => {
  assert.equal(faseRenovacion({ estado: 'pendiente' }), 'pagar');
  assert.equal(faseRenovacion(null), 'renovar');
});

test('un comprobante en revisión o validación nunca invita a generar otro pago', () => {
  for (const estado of ['pendiente_confirmacion', 'procesando', 'pre_aprobada']) {
    assert.equal(faseRenovacion({ estado }), 'revision');
  }
});

test('confirmación, rechazo y vencimiento mantienen un resultado explícito al volver', () => {
  for (const estado of ['aprobada', 'confirmada']) assert.equal(faseRenovacion({ estado }), 'confirmada');
  for (const estado of ['rechazada', 'expirada', 'cancelada']) assert.equal(faseRenovacion({ estado }), 'cerrada');
});

test('el acceso temporal se distingue de una renovación confirmada y respeta el límite', () => {
  const mem = { estado: 'Pre-activada', pre_activada_hasta: '2026-11-04', fecha_vencimiento: '2026-10-01' };
  assert.deepEqual(estadoAcceso(mem, '2026-11-04'), { label: 'Acceso temporal', tone: 'amber', blocked: false });
  assert.equal(estadoAcceso(mem, '2026-11-05').blocked, true);
  assert.equal(estadoAcceso({ ...mem, vencida_manualmente: true }, '2026-11-01').blocked, true);
});

test('la gracia ordinaria no concede acceso después de dos días ni confunde una fecha faltante', () => {
  const mem = { estado: 'Activa', fecha_vencimiento: '2026-11-01' };
  assert.equal(estadoAcceso(mem, '2026-11-01').label, 'Activa');
  assert.equal(estadoAcceso(mem, '2026-11-02').label, 'Pendiente de renovación');
  assert.equal(estadoAcceso(mem, '2026-11-03').blocked, true);
  assert.equal(estadoAcceso({}, '2026-11-01').blocked, true);
});

import { avisoMembresia, textoAvisoMembresia, DIAS_AVISO_MEMBRESIA } from '../app/utils/membresia.mjs';

test('el aviso empieza 5 días antes y la ventana diaria solo desde mañana hasta la gracia', () => {
  const mem = { estado: 'Activa', fecha_vencimiento: '2026-12-15' };
  assert.equal(DIAS_AVISO_MEMBRESIA, 5);
  assert.equal(avisoMembresia(mem, '2026-12-09'), null);
  assert.deepEqual(avisoMembresia(mem, '2026-12-10'), { nivel: 'aviso', dias: 5, vence: '2026-12-15', bloqueo: '2026-12-17', prueba: false, ventana: false });
  assert.equal(avisoMembresia(mem, '2026-12-14').nivel, 'urgente');
  assert.equal(avisoMembresia(mem, '2026-12-14').ventana, true);
  assert.equal(avisoMembresia(mem, '2026-12-15').dias, 0);
  assert.equal(avisoMembresia({ ...mem, estado: 'Pendiente Pago' }, '2026-12-16').dias, -1);
  assert.equal(avisoMembresia({ ...mem, estado: 'Pendiente Pago' }, '2026-12-17').nivel, 'bloqueada');
  assert.equal(avisoMembresia({ ...mem, estado: 'Vencida' }, '2026-12-16').nivel, 'bloqueada');
});

test('el acceso temporal y el vencimiento manual tienen su propio aviso', () => {
  const temporal = { estado: 'Pre-activada', fecha_vencimiento: '2026-12-01', pre_activada_hasta: '2026-12-12' };
  assert.deepEqual(avisoMembresia(temporal, '2026-12-12'), { nivel: 'temporal', hasta: '2026-12-12' });
  assert.equal(avisoMembresia(temporal, '2026-12-13').nivel, 'bloqueada');
  assert.deepEqual(avisoMembresia({ vencida_manualmente: true, fecha_vencimiento: '2027-01-01' }, '2026-12-10'), { nivel: 'bloqueada', manual: true });
  assert.equal(avisoMembresia({ estado: 'Activa' }, '2026-12-10'), null);
  assert.equal(avisoMembresia({ estado: 'Activa', fecha_vencimiento: '2026-12-11' }, ''), null);
});

test('los textos dicen la ruta, cuándo vence y cuándo se bloquea', () => {
  const mem = { estado: 'Activa', fecha_vencimiento: '2026-12-15' };
  const t = textoAvisoMembresia(avisoMembresia(mem, '2026-12-12'), 'Kiara Calama');
  assert.equal(t.titulo, 'La membresía de Kiara Calama vence en 3 días');
  assert.match(t.detalle, /^Vence el 2026-12-15\. Si no se paga, el acceso se bloquea el 2026-12-17\./);
  assert.equal(t.accion, 'Pagar ahora');
  assert.equal(textoAvisoMembresia(avisoMembresia(mem, '2026-12-14'), 'Kiara Calama').titulo, 'La membresía de Kiara Calama vence mañana');
  assert.equal(textoAvisoMembresia(avisoMembresia(mem, '2026-12-15'), 'Kiara Calama').titulo, 'La membresía de Kiara Calama vence hoy');
  const gracia = textoAvisoMembresia(avisoMembresia(mem, '2026-12-16'), 'Kiara Calama');
  assert.equal(gracia.titulo, 'La membresía de Kiara Calama venció ayer');
  assert.match(gracia.detalle, /^Mañana, 2026-12-17, se bloquea el acceso\./);
  const prueba = textoAvisoMembresia(avisoMembresia({ ...mem, membresia: { nombre: 'Prueba' } }, '2026-12-13'), 'Kiara Calama');
  assert.equal(prueba.titulo, 'La prueba gratis de Kiara Calama termina en 2 días');
  assert.match(textoAvisoMembresia({ nivel: 'temporal', hasta: '2026-12-12' }, 'X', f => `<${f}>`).detalle, /hasta el <2026-12-12>/);
  assert.equal(textoAvisoMembresia(null), null);
});
