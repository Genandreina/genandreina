'use strict';
const { db, getSetting, setSetting } = require('./db');
const { addDays } = require('./util');

// Domingo de Pascua (algoritmo anónimo gregoriano)
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}

// Festivos "de partida" por año. IMPORTANTE: son una base razonable, NO sustituyen al calendario oficial
// (BOE/BOC/Ayuntamiento de Arona). Se marcan como source='seed' y la propietaria debe revisarlos cada año.
function seedFor(y) {
  const e = easter(y);
  const L = [
    [`${y}-01-01`, 'Año Nuevo', 'national'], [`${y}-01-06`, 'Epifanía del Señor', 'national'],
    [addDays(e, -3), 'Jueves Santo', 'canarias'], [addDays(e, -2), 'Viernes Santo', 'national'],
    [`${y}-05-01`, 'Fiesta del Trabajo', 'national'], [`${y}-05-30`, 'Día de Canarias', 'canarias'],
    [`${y}-08-15`, 'Asunción de la Virgen', 'national'], [`${y}-10-12`, 'Fiesta Nacional de España', 'national'],
    [`${y}-11-01`, 'Todos los Santos', 'national'], [`${y}-12-06`, 'Día de la Constitución', 'national'],
    [`${y}-12-08`, 'Inmaculada Concepción', 'national'], [`${y}-12-25`, 'Navidad', 'national'],
    // Fechas que la propietaria ha pedido bloquear cada año
    [`${y}-01-17`, 'Fecha bloqueada anual (17 de enero)', 'arona'], [`${y}-09-26`, 'Fecha bloqueada anual (26 de septiembre)', 'arona'],
  ];
  return L;
}

function seedHolidays(fromYear, years = 5) {
  const done = new Set(getSetting('holidays_seeded', []));
  const ins = db.prepare("INSERT OR IGNORE INTO holidays(date,name,scope,source) VALUES(?,?,?,'seed')");
  for (let y = fromYear; y < fromYear + years; y++) {
    if (done.has(y)) continue;
    for (const [d, n, s] of seedFor(y)) ins.run(d, n, s);
    done.add(y);
  }
  setSetting('holidays_seeded', [...done].sort());
}

module.exports = { easter, seedFor, seedHolidays };
