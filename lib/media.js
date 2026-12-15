'use strict';
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const sharp = require('sharp');
const { db, J, P } = require('./db');
const cfg = require('./config');
const { token } = require('./util');

const UP = path.join(cfg.DATA_DIR, 'uploads'), PRIV = path.join(cfg.DATA_DIR, 'private');
const IMG = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif']);
const VID = new Set(['mp4', 'webm', 'mov', 'm4v']);
const DOC = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'txt', 'csv', 'md']);
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain', csv: 'text/csv', md: 'text/plain' };
const kindOf = (ext) => (IMG.has(ext) ? 'image' : VID.has(ext) ? 'video' : DOC.has(ext) ? 'doc' : null);

const upload = multer({
  storage: multer.diskStorage({ destination: (req, f, cb) => cb(null, require('os').tmpdir()), filename: (req, f, cb) => cb(null, 'ga-' + token(8)) }),
  limits: { fileSize: cfg.MAX_UPLOAD_MB * 1024 * 1024, files: 30 },
  fileFilter: (req, file, cb) => { const ext = path.extname(file.originalname).slice(1).toLowerCase(); cb(null, !!kindOf(ext)); },
});

async function ingest(file, { visibility = 'public' } = {}) {
  const ext = path.extname(file.originalname).slice(1).toLowerCase();
  const kind = kindOf(ext); if (!kind) { fs.unlinkSync(file.path); throw new Error('Tipo de archivo no permitido'); }
  const dir = visibility === 'private' ? PRIV : UP;
  const id = token(8); let name, width = null, height = null, variants = [], size = file.size;
  if (kind === 'image' && ext !== 'gif') {
    name = `${id}.webp`;
    const img = sharp(file.path, { failOn: 'none' }).rotate();
    const meta = await img.clone().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(dir, name));
    width = meta.width; height = meta.height; size = meta.size;
    for (const w of [480, 960, 1600]) {
      if (w >= width) continue;
      const vn = `${id}-${w}.webp`; await sharp(path.join(dir, name)).resize({ width: w }).webp({ quality: 78 }).toFile(path.join(dir, vn)); variants.push({ w, file: vn });
    }
    fs.unlinkSync(file.path);
  } else {
    name = `${id}.${ext}`; fs.copyFileSync(file.path, path.join(dir, name)); fs.unlinkSync(file.path);
    if (kind === 'image') { try { const m = await sharp(path.join(dir, name)).metadata(); width = m.width; height = m.height; } catch {} }
  }
  const r = db.prepare('INSERT INTO media(file,original,mime,kind,size,width,height,variants,visibility) VALUES(?,?,?,?,?,?,?,?,?)').run(name, file.originalname.slice(0, 200), MIME[ext] || 'application/octet-stream', kind, size, width, height, J(variants), visibility);
  return get(r.lastInsertRowid);
}
const get = (id) => { const m = db.prepare('SELECT * FROM media WHERE id=?').get(id); return m ? { ...m, variants: P(m.variants, []), url: m.visibility === 'public' ? `/media/${m.file}` : null } : null; };
function remove(id) {
  const m = get(id); if (!m) return false;
  const dir = m.visibility === 'private' ? PRIV : UP;
  for (const f of [m.file, ...m.variants.map((v) => v.file)]) { try { fs.unlinkSync(path.join(dir, f)); } catch {} }
  db.prepare('DELETE FROM media WHERE id=?').run(id); return true;
}
const list = (q = {}) => db.prepare('SELECT * FROM media ORDER BY id DESC LIMIT 500').all().filter((m) => (!q.kind || m.kind === q.kind) && (!q.visibility || m.visibility === q.visibility)).map((m) => ({ ...m, variants: P(m.variants, []), url: m.visibility === 'public' ? `/media/${m.file}` : null }));

module.exports = { upload, ingest, get, remove, list, UP, PRIV, MIME };
