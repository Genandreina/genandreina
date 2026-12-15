# GENANDREINA — Creative & Social Media Studio

Web comercial bilingüe (ES/EN) + panel privado de la propietaria. Node 22 + Express + SQLite. Sin servicios de pago obligatorios.

## Arranque rápido (en tu ordenador)
```bash
cd genandreina
npm install
cp .env.example .env
npm run owner:create      # crea tu usuario (pide email y contraseña) 
npm start                 # http://localhost:3000   · panel: /admin/
```
Al entrar por primera vez el panel te pedirá activar la verificación en dos pasos (app autenticadora) y te dará códigos de recuperación.

## Documentación (`docs/`)
| Archivo | Contenido |
|---|---|
| INSTALACION.md | Instalar y usar en local, estructura, comandos |
| PUBLICACION.md | Opciones de hosting, dominio, HTTPS, copias |
| ACCESO_PRIVADO.md | Acceso de propietaria, 2FA, recuperación, contraseña |
| WHATSAPP_Y_CORREO.md | Avisos por WhatsApp y correo, Turnstile |
| PORTAL_CLIENTES.md | Arquitectura de la fase 2 (NO activa) |
| INFORME_PRUEBAS.md | Qué se probó y qué no se pudo probar |
| FUNCIONES_PENDIENTES.md | Lo que falta por activar o completar |
| COSTES_EXTERNOS.md | Posibles costes (nada contratado) |

## Tests
`npm test` (39 pruebas automáticas, usan una base de datos temporal).

## Importante
- Esta carpeta es un proyecto independiente. **Sepárala en su propio repositorio** antes de publicarla: no debe fusionarse en el repositorio de otra web.
- La web arranca con `noindex` (oculta a Google) hasta que la actives en Configuración.
- No hay precios públicos hasta que los actives plan por plan.
- Datos pendientes (NIF, domicilio, redes sociales, textos legales revisados) aparecen marcados como pendientes.
