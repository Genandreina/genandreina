'use strict';
const test = require('node:test');
const assert = require('node:assert');
const A = require('../lib/availability');
const { easter, seedFor } = require('../lib/holidays');

const S = A.mergeBooking({});
const empty = () => ({ holidays: new Map(), rules: new Map(), blocks: new Map(), appts: new Map() });
const hol = (...d) => new Map(d.map((x) => [x, 'f']));

test('tres días hábiles: solicitud en miércoles -> lunes siguiente', () => {
  // 2026-12-16 es miércoles
  assert.strictEqual(A.minBookableDate('2026-12-16', new Map(), 3), '2026-12-21');
});
test('tres días hábiles: el festivo no cuenta', () => {
  // jueves 17 festivo => jue no cuenta: vie(1) lun(2) mar(3)
  assert.strictEqual(A.minBookableDate('2026-12-16', hol('2026-12-17'), 3), '2026-12-22');
});
test('solicitud en viernes -> miércoles', () => {
  assert.strictEqual(A.minBookableDate('2026-12-18', new Map(), 3), '2026-12-23');
});
test('Pascua 2026 = 5 abril', () => assert.strictEqual(easter(2026), '2026-04-05'));
test('se siembran 17 de enero y 26 de septiembre cada año', () => {
  for (const y of [2026, 2027, 2030]) { const d = seedFor(y).map((x) => x[0]); assert(d.includes(`${y}-01-17`)); assert(d.includes(`${y}-09-26`)); }
});

test('videollamada: rejilla 10:00-15:30 en pasos de 15', () => {
  const d = empty(); const r = A.slotsFor('2026-12-21', 'video', null, d, S);
  assert.strictEqual(r.slots[0], '10:00'); assert.strictEqual(r.slots.at(-1), '15:30');
});
test('videollamada: margen de 15 min entre citas online consecutivas', () => {
  const d = empty(); d.appts.set('2026-12-21', [{ start: '10:00', end: '10:30', mode: 'video', status: 'confirmed' }]);
  const r = A.slotsFor('2026-12-21', 'video', null, d, S).slots;
  assert(!r.includes('10:00') && !r.includes('10:15') && !r.includes('10:30')); assert(r.includes('10:45'));
  assert(!r.includes('09:45'));
});
test('presencial: ventana 14:00-16:00', () => {
  const r = A.slotsFor('2026-12-21', 'presencial', 'la-camella', empty(), S).slots;
  assert.strictEqual(r[0], '14:00'); assert.strictEqual(r.at(-1), '15:30');
});
test('presencial en otra zona exige 60 min de desplazamiento', () => {
  const d = empty(); d.appts.set('2026-12-21', [{ start: '14:00', end: '14:30', mode: 'presencial', zone: 'la-camella', status: 'confirmed' }]);
  const r = A.slotsFor('2026-12-21', 'presencial', 'los-cristianos', d, S).slots;
  assert.deepStrictEqual(r, ['15:30']);
  const same = A.slotsFor('2026-12-21', 'presencial', 'la-camella', d, S).slots;
  assert(same.includes('14:45'));
});
test('presencial bloquea videollamadas cercanas (transporte público)', () => {
  const d = empty(); d.appts.set('2026-12-21', [{ start: '14:00', end: '14:30', mode: 'presencial', zone: 'la-camella', status: 'pending' }]);
  const v = A.slotsFor('2026-12-21', 'video', null, d, S).slots;
  assert(v.includes('12:30') && !v.includes('12:45') && !v.includes('13:00') && !v.includes('14:00') && !v.includes('15:15') && v.includes('15:30'));
});
test('citas canceladas/rechazadas no ocupan agenda', () => {
  const d = empty(); d.appts.set('2026-12-21', [{ start: '10:00', end: '10:30', mode: 'video', status: 'cancelled' }]);
  assert(A.slotsFor('2026-12-21', 'video', null, d, S).slots.includes('10:00'));
});
test('estados del día', () => {
  const d = empty(); d.holidays.set('2026-12-25', 'Navidad');
  const today = '2026-12-16';
  assert.strictEqual(A.dayInfo('2026-12-16', 'video', null, d, S, today).status, 'today');
  assert.strictEqual(A.dayInfo('2026-12-19', 'video', null, d, S, today).status, 'weekend');
  assert.strictEqual(A.dayInfo('2026-12-25', 'video', null, d, S, today).status, 'holiday');
  assert.strictEqual(A.dayInfo('2026-12-18', 'video', null, d, S, today).status, 'too_soon');
  assert.strictEqual(A.dayInfo('2026-12-21', 'video', null, d, S, today).status, 'available');
});
test('reglas por día: solo videollamada / solo presencial / cerrado', () => {
  const d = empty(); const today = '2026-12-16';
  d.rules.set('2026-12-21', { mode: 'video' }); d.rules.set('2026-12-22', { mode: 'presencial' }); d.rules.set('2026-12-23', { mode: 'closed' });
  assert.strictEqual(A.dayInfo('2026-12-21', 'presencial', 'la-camella', d, S, today).status, 'mode_unavailable');
  assert.strictEqual(A.dayInfo('2026-12-21', 'video', null, d, S, today).status, 'available');
  assert.strictEqual(A.dayInfo('2026-12-22', 'video', null, d, S, today).status, 'mode_unavailable');
  assert.strictEqual(A.dayInfo('2026-12-23', 'video', null, d, S, today).status, 'blocked');
});
test('bloqueo manual de horas y día completo ocupado', () => {
  const d = empty(); const today = '2026-12-16';
  d.blocks.set('2026-12-21', [{ start: '10:00', end: '12:00' }]);
  const r = A.slotsFor('2026-12-21', 'video', null, d, S).slots; assert(!r.includes('11:45') && r.includes('12:00'));
  const full = empty(); full.appts.set('2026-12-21', [{ start: '14:00', end: '14:30', mode: 'presencial', zone: 'la-camella', status: 'confirmed' }, { start: '15:30', end: '16:00', mode: 'presencial', zone: 'la-camella', status: 'confirmed' }]);
  full.appts.get('2026-12-21').push({ start: '14:45', end: '15:15', mode: 'presencial', zone: 'la-camella', status: 'confirmed' });
  assert.strictEqual(A.dayInfo('2026-12-21', 'presencial', 'la-camella', full, S, today).status, 'full');
});
test('horario excepcional por día', () => {
  const d = empty(); d.rules.set('2026-12-21', { mode: 'both', video_start: '12:00', video_end: '13:00' });
  assert.deepStrictEqual(A.slotsFor('2026-12-21', 'video', null, d, S).slots, ['12:00', '12:15', '12:30']);
});
