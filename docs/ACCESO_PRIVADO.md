# Acceso de propietaria

- Enlace "Acceso de propietaria" en el pie de la web → `/admin/`. No aparece en el menú.
- Solo existe **una** cuenta, creada por línea de comandos. No hay registro público ni contraseñas en el código.
- Contraseña: mínimo 12 caracteres, guardada con scrypt.
- **2FA obligatoria** (TOTP: Google Authenticator, Authy, 1Password…). Al activarla recibes 10 códigos de recuperación de un solo uso: guárdalos fuera del ordenador.
- Bloqueo tras 5 intentos fallidos en 15 minutos (por IP y por email). Historial de accesos y sesiones activas en Configuración → Seguridad, desde donde puedes cerrar sesiones.
- Cookie de sesión HttpOnly, SameSite=Strict, y protección CSRF.

## Si olvidas la contraseña
- Con SMTP configurado: "¿Has olvidado tu contraseña?" envía un enlace por correo.
- Sin SMTP: en el servidor, `npm run owner:reset-password`.

## Si pierdes el móvil
Usa un código de recuperación. Si no tienes: en el servidor `npm run owner:reset-2fa` y vuelve a configurarla.
