# Portal de clientes (fase 2) — NO activo

No existe ninguna ruta, menú ni pantalla pública de portal. Está preparado solo a nivel de arquitectura:
- Las citas tienen `public_token` (enlace de consulta de una solicitud, ya usado en `/agenda/solicitud`).
- Tabla genérica `records` y `media` con visibilidad privada (`data/private`) para documentos por cliente.
- Para activarlo en el futuro: tabla `clients` + autenticación propia (distinta de la de propietaria, con enlace mágico o contraseña + 2FA opcional), permisos por cliente sobre `records`/documentos, páginas `/cliente/*` bajo `noindex`, y revisión RGPD de los nuevos tratamientos.
No se activará sin tu decisión.
