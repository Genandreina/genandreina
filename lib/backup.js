'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const zlib = require('zlib');
const { db, getSetting, setSetting, log } = require('./db');
const cfg = require('./config');

const DIR = path.join(cfg.DATA_DIR, 'backups');
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

/** Copia consistente de la BD (API de copia de SQLite) + archivos subidos, en un .tar.gz */
async function create(label = 'manual') {
  const name = `genandreina-${label}-${stamp()}`;
  const work = fs.mkdtempSync(path.join(DIR, '.tmp-'));
  try {
    await db.backup(path.join(work, 'genandreina.db'));
    fs.writeFileSync(path.join(work, 'LEEME.txt'), 'Copia de GENANDREINA. Restaurar: npm run restore -- <archivo.tar.gz>\nContiene: genandreina.db (base de datos), uploads/ (medios públicos), private/ (documentos privados).\n');
    for (const d of ['uploads', 'private']) { const src = path.join(cfg.DATA_DIR, d); if (fs.existsSync(src)) fs.cpSync(src, path.join(work, d), { recursive: true }); }
    const out = path.join(DIR, name + '.tar.gz');
    const r = spawnSync('tar', ['-czf', out, '-C', work, '.']);
    if (r.status !== 0) { // sin tar: al menos la base de datos comprimida
      const o2 = path.join(DIR, name + '.db.gz'); fs.writeFileSync(o2, zlib.gzipSync(fs.readFileSync(path.join(work, 'genandreina.db')))); prune(); setSetting('last_backup', new Date().toISOString()); return path.basename(o2);
    }
    prune(); setSetting('last_backup', new Date().toISOString()); log('backup.created', name); return path.basename(out);
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}
function list() {
  return fs.readdirSync(DIR).filter((f) => /\.(tar\.gz|db\.gz)$/.test(f)).map((f) => { const s = fs.statSync(path.join(DIR, f)); return { file: f, size: s.size, at: s.mtime.toISOString() }; }).sort((a, b) => b.at.localeCompare(a.at));
}
function prune() { const l = list(); for (const f of l.slice(cfg.BACKUP_KEEP)) fs.unlinkSync(path.join(DIR, f.file)); }
const filePath = (f) => { const p = path.join(DIR, path.basename(f)); return fs.existsSync(p) ? p : null; };
function remove(f) { const p = filePath(f); if (p) fs.unlinkSync(p); return !!p; }

/** Exportación legible (JSON) de todos los datos; sin contraseñas ni secretos */
function exportJSON() {
  const out = { exported_at: new Date().toISOString(), version: 1 };
  for (const t of ['settings', 'content', 'content_versions', 'media', 'projects', 'posts', 'holidays', 'day_rules', 'blocks', 'appointments', 'messages', 'notifications', 'leads', 'records', 'activity']) out[t] = db.prepare(`SELECT * FROM ${t}`).all();
  return out;
}
function schedule() { // copia automática diaria mientras el servidor esté encendido
  const tick = () => { const last = getSetting('last_backup', null); if (!last || Date.now() - Date.parse(last) > 24 * 3600e3) create('auto').catch((e) => console.error('backup error', e.message)); };
  setTimeout(tick, 15e3).unref(); setInterval(tick, 6 * 3600e3).unref();
}
module.exports = { create, list, filePath, remove, exportJSON, schedule };
