'use strict';
// Gestión de la cuenta de propietaria desde la consola del servidor (no existe registro público).
const readline = require('readline');
const cfg = require('../lib/config');
const { db } = require('../lib/db');
const A = require('../lib/auth');

function ask(q, hidden) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) { rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(s); else rl.output.write(''); }; }
    rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a); });
  });
}
(async () => {
  const cmd = process.argv[2];
  if (cmd === 'create') {
    if (A.getOwner()) { console.error('Ya existe una cuenta de propietaria. Usa reset-password si la has olvidado.'); process.exit(1); }
    console.log(`Cuenta de propietaria: ${cfg.OWNER_EMAIL}`);
    const pw = process.env.OWNER_PASSWORD || await ask('Elige una contraseña (mín. 12 caracteres, mayúsculas, minúsculas y números): ', true);
    try { A.createOwner(cfg.OWNER_EMAIL, pw); console.log('Listo. Entra en /admin/ y activa la verificación en dos pasos.'); } catch (e) { console.error(e.message); process.exit(1); }
  } else if (cmd === 'reset-password') {
    if (!A.getOwner()) { console.error('No hay cuenta.'); process.exit(1); }
    const pw = process.env.OWNER_PASSWORD || await ask('Nueva contraseña: ', true); const i = A.passwordIssue(pw); if (i) { console.error(i); process.exit(1); }
    db.prepare('UPDATE owner SET pass_hash=?, must_change=0 WHERE id=1').run(A.hashPassword(pw)); db.prepare('DELETE FROM sessions').run(); console.log('Contraseña cambiada y sesiones cerradas.');
  } else if (cmd === 'reset-2fa') {
    if (!A.getOwner()) { console.error('No hay cuenta.'); process.exit(1); }
    db.prepare("UPDATE owner SET totp_enabled=0, totp_secret=NULL, recovery='[]' WHERE id=1").run(); db.prepare('DELETE FROM sessions').run(); console.log('Verificación en dos pasos reiniciada. Al entrar tendrás que configurarla de nuevo.');
  } else { console.log('Uso: npm run owner:create | owner:reset-password | owner:reset-2fa'); process.exit(1); }
})();
