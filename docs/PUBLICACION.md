# Publicación

La web necesita un servidor Node con **disco persistente** (SQLite + imágenes). Los hostings estáticos (GitHub Pages, Netlify estático) NO sirven. No se ha contratado nada: elige tú.

## Opciones
| Opción | Coste aproximado | Notas |
|---|---|---|
| VPS pequeño (Hetzner, OVH, etc.) | unos 4–6 €/mes | La más simple y fiable. Docker o Node + Caddy |
| Oracle Cloud "Always Free" VM | 0 € | Gratis pero requiere tarjeta de verificación y más mantenimiento |
| Fly.io con volumen | variable, bajo | Usar el `Dockerfile` y un volumen montado en `/data` |
| Render / Railway | planes con disco de pago | El plan gratuito pierde los datos al reiniciar: **no usar sin disco** |

## Con Docker
```bash
docker build -t genandreina .
docker run -d --name ga -p 3000:3000 -v ga-data:/data --env-file .env genandreina
docker exec -it ga node scripts/owner.js create
```

## HTTPS y dominio
1. Compra/usa tu dominio (decisión tuya) y apunta el DNS (registro A) al servidor.
2. Pon un proxy con HTTPS automático. Ejemplo Caddy (`Caddyfile`):
```
tu-dominio.example {
  reverse_proxy localhost:3000
}
```
3. En `.env`: `BASE_URL=https://tu-dominio.example`, `TRUST_PROXY=1`.
4. Reinicia. Comprueba `https://tu-dominio.example/healthz`.

## Antes de abrir al público
- Crea la propietaria (`owner:create`) y activa 2FA.
- Completa datos legales y revisa los textos con un profesional.
- Verifica festivos (BOE/BOC/Ayuntamiento de Arona).
- Prueba una reserva real y comprueba que llega a Agenda.
- Activa indexación y envía el sitemap (`/sitemap.xml`) a Google Search Console.

## Copias
Automáticas diarias en `DATA_DIR/backups` (se conservan `BACKUP_KEEP`). Descárgalas desde el panel (Copias de seguridad) y guarda algunas **fuera del servidor**.
