'use strict';
// Restaura una copia (.tar.gz o .db.gz). DETÉN el servidor antes. Se guarda una copia de seguridad del estado actual.
const fs = require('fs'); const path = require('path'); const zlib = require('zlib'); const { spawnSync } = require('child_process');
const cfg = require('../lib/config');
const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error('Uso: npm run restore -- ruta/a/copia.tar.gz'); process.exit(1); }
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const safety = path.join(cfg.DATA_DIR, `pre-restore-${stamp}`); fs.mkdirSync(safety, { recursive: true });
for (const f of ['genandreina.db', 'genandreina.db-wal', 'genandreina.db-shm']) if (fs.existsSync(path.join(cfg.DATA_DIR, f))) fs.copyFileSync(path.join(cfg.DATA_DIR, f), path.join(safety, f));
for (const f of ['genandreina.db-wal', 'genandreina.db-shm']) fs.rmSync(path.join(cfg.DATA_DIR, f), { force: true });
if (file.endsWith('.db.gz')) fs.writeFileSync(path.join(cfg.DATA_DIR, 'genandreina.db'), zlib.gunzipSync(fs.readFileSync(file)));
else { const r = spawnSync('tar', ['-xzf', file, '-C', cfg.DATA_DIR]); if (r.status !== 0) { console.error('Error al descomprimir'); process.exit(1); } }
console.log(`Restaurado. Estado anterior guardado en ${safety}. Arranca el servidor de nuevo.`);
