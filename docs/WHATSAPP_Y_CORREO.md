# WhatsApp y correo

## 1. Botón de WhatsApp (ya funciona, gratis)
Tras solicitar una cita, la clienta ve "Enviar solicitud por WhatsApp" (enlace `wa.me/34603029413` con mensaje preparado). La solicitud queda guardada aunque no lo envíe. Desde Agenda → cita puedes abrir el chat con la clienta y enviarle lugar o enlace de videollamada.

## 2. Avisos automáticos por WhatsApp (opcional, requiere Meta)
Necesita **WhatsApp Business Cloud API**: cuenta Meta Business, número verificado, token permanente y una **plantilla aprobada** con 7 variables:
`{{1}}` nombre, `{{2}}` fecha, `{{3}}` hora, `{{4}}` modalidad, `{{5}}` zona, `{{6}}` servicio, `{{7}}` referencia.
Variables de entorno: `WA_CLOUD_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_TEMPLATE_NAME`, `WA_TEMPLATE_LANG`, `WA_NOTIFY_TO`.
La API es de pago por conversación fuera de la ventana gratuita: **no se ha activado nada**. Mientras no esté configurada, el panel muestra el aviso como "no configurado" (nunca "enviado").

## 3. Correo (SMTP)
Rellena `SMTP_HOST/PORT/USER/PASS/FROM` (y `SMTP_SECURE=true` para el puerto 465). Con Gmail: activa verificación en dos pasos y crea una "contraseña de aplicación" (gratis, límite diario bajo). Se usa para: avisos de nuevas citas y mensajes, restablecer contraseña, y correos manuales a clientes desde la cita.
Prueba desde Notificaciones → "Enviar correo de prueba": si falla, muestra el error real.

## 4. Antispam Turnstile (opcional, gratis)
Crea un sitio en Cloudflare Turnstile y pon `TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`. Sin ellas, se usan honeypot, tiempo mínimo y límite de intentos.

## Regla general
Ninguna cita se confirma automáticamente. Todo aviso queda registrado en Notificaciones con su estado real (enviada / fallida / no configurada).
