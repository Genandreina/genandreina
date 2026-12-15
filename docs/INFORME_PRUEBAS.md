# Informe de pruebas

Fecha: 15/12/2026. Entorno: contenedor Linux, Node 22, Chromium (Playwright).

## Realizadas y superadas
**Automáticas (`npm test`: 39/39)**
- Motor de disponibilidad: 3 días hábiles, festivos, 17 ene y 26 sep, rejilla de 15 min, márgenes (15 min vídeo, 60 min presencial/zonas), bloqueos, horarios excepcionales, modos por día, citas canceladas liberan hueco.
- Reservas por API: conflicto de hueco (409), duplicado de primera valoración gratuita, rechazo en servidor de fines de semana/festivos/demasiado pronto, validación, honeypot, mensaje y enlace wa.me.
- Notificaciones: sin SMTP/WhatsApp se registran como "no configurada".
- Acceso: rutas privadas sin sesión (401), bloqueo tras 5 fallos, sin registro, 2FA obligatoria, CSRF, códigos de recuperación de un solo uso, vector RFC 6238.
- Contenido: borrador invisible hasta publicar, vista previa solo admin, versiones y restauración, precios ocultos por defecto, saneado de `javascript:`.
- Portafolio, medios (imagen optimizada a WebP; SVG/exe rechazados), agenda admin (confirmar, reprogramar, rechazar, crear manual, .ics), CRM, estadísticas sin cifras inventadas, copias, exportación sin secretos, indexación y robots/sitemap, cabeceras de seguridad, escape XSS.

**Navegador real (Playwright)**
- 17 páginas públicas en escritorio y iPhone 13: sin errores de consola, sin recursos fallidos, sin desbordamiento horizontal.
- Flujo completo de reserva: modalidad → calendario → horario → formulario → abrir condiciones en pestaña nueva (datos conservados) → envío → referencia y botón de WhatsApp con mensaje correcto.
- Panel: login + 2FA TOTP, resumen, Mi web, agenda, mensajes, CRM, portafolio, notificaciones, ajustes, sin errores.

**Errores encontrados y corregidos durante las pruebas**
- Los scripts de la página de agenda y contacto no se cargaban (calendario vacío): corregido y con prueba de regresión.
- Menú lateral del panel mostraba `[object HTMLDivElement]`: corregido.
- Cifras del resumen ilegibles ("I"/"O"): corregido.

## No se pudo probar (falta infraestructura o credenciales)
- Envío real de correo (SMTP) y de WhatsApp Cloud API: sin credenciales. Solo se probó que se registra "no configurada" y que el error real se muestra.
- Restablecimiento de contraseña por correo real.
- Despliegue real, HTTPS, dominio y cabecera HSTS.
- Google Search Console, Google Calendar/Meet por OAuth (solo enlace manual).
- Turnstile con claves reales.
- Subida desde móvil real (solo emulación) y lectores de pantalla; auditoría de accesibilidad automatizada completa (axe/Lighthouse) no ejecutada.
- Navegadores distintos de Chromium (Safari, Firefox).
- Restauración de copia en un servidor distinto.
- Arrastrar y soltar del CRM, edición y publicación en Mi web, y subida de imágenes en el panel se probaron por API, no con clics en el navegador.
