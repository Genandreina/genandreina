# Instalación

## Requisitos
Node.js 22 o superior (https://nodejs.org). Nada más: la base de datos es un fichero SQLite.

## Pasos
1. `cd genandreina && npm install`
2. `cp .env.example .env` y ajusta lo que necesites (puedes dejarlo casi vacío en local).
3. `npm run owner:create` — te pide email y contraseña (mín. 12 caracteres). **No hay registro público**: solo se crea por este comando.
4. `npm start` y abre http://localhost:3000. Panel: http://localhost:3000/admin/

## Dónde se guarda todo
`DATA_DIR` (por defecto `./data`): `app.db` (base de datos), `uploads/` (imágenes/vídeos públicos), `private/` (documentos privados), `backups/` (copias), `.secret` (clave de cifrado generada). **Haz copia de esta carpeta**; no se sube a Git.

## Comandos
| Comando | Uso |
|---|---|
| `npm start` | Servidor |
| `npm run dev` | Servidor con recarga |
| `npm test` | Pruebas |
| `npm run owner:create` | Crear propietaria |
| `npm run owner:reset-password` | Nueva contraseña (si no hay correo SMTP) |
| `npm run owner:reset-2fa` | Reiniciar 2FA si pierdes móvil y códigos |
| `npm run restore -- <copia.tar.gz>` | Restaurar una copia (parar el servidor antes) |

## Primeros pasos en el panel
1. Mi web → Datos generales: nombre fiscal, NIF, domicilio (solo si los tienes), redes sociales reales.
2. Revisa y publica cada sección (hay borrador, vista previa, publicar y restaurar versiones).
3. Agenda → Configuración: reglas de reserva, bloqueos, vacaciones. Revisa los festivos sembrados (Agenda → Festivos).
4. Planes: activa "mostrar precio" por plan solo cuando lo decidas.
5. Textos legales: pásalos por revisión profesional.
6. Cuando todo esté listo: Configuración → activar indexación.
