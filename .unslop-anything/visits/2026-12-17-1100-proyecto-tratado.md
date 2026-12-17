ui-umk tratar (proyecto completo), sobre la visita 2026-12-17-1000-proyecto
Score: 16 -> 20/24 (estimado, solo código)  Task path 3 -> 3 · Truth 2 -> 4 · Native fit ~3 -> ~3 · States ~2 -> ~3 · Access ~3 -> ~3 · Specificity 3 -> 4

Cambios
- Nuevo ErrorCarga.tsx (mensaje + Reintentar, variantes tarjeta/plano/compacto).
- RecibosTable, SolicitudesTable, ClientesTable, UsersTable: falla de carga = estado de error con Reintentar; ya no quedan datos/indicadores del filtro anterior ni skeleton infinito; paginación oculta en error. 403 en Solicitudes con detalle propio.
- Vendedores (3 tablas) y descuento de contado: falla visible ("No se pudo cargar la lista" / "No disponible", reintenta al abrir).
- ReciboModal: error de /api/imagenes con Reintentar; imagen rota (onError) con mensaje; aviso cuando el adjunto se subió antes que el recibo (fecha del nombre); foco a Cerrar y devolución de foco.
- ReciboPrintModal: alert técnico -> toast; foco a Imprimir y devolución.
- UserModal / UsersTable: res.json tolerante, sin "Failed to fetch"/"Unexpected token"; foco devuelto; es-PE -> es-NI.
- ClienteModal: error de historial con Reintentar.
- Sidebar: inert cerrado en móvil; activo también en subrutas.
- Toast: errores 7 s.
- login.astro: mensajes de error por lista fija.
- Head.astro: espacio en <link rel="icon">.
- global.css: sin punto en .badge; .btn-primary sin sombra cian exterior.
- Indicadores de Recibos y filas de Solicitudes sin ícono en cuadrito.

Verificación: astro check 0 errores; record.js --check 89/90 handlers (setVerContado sigue, ahora dentro de un bloque que reintenta el descuento); detector sin hallazgos nuevos.
No comprobado: navegador, zoom, oscuro, lector de pantalla, rendimiento; revisor nuevo sin capturas.

Rewritten
- RecibosTable toast "Error al cargar recibos" -> ErrorCarga "No se pudieron cargar los recibos."
- SolicitudesTable "Error al cargar solicitudes" / "No tiene permisos para ver solicitudes" -> "No se pudieron cargar las solicitudes." / "No tiene permisos para ver solicitudes." + "Pide acceso a un administrador."
- ClientesTable toast "No se pudieron cargar los clientes" -> ErrorCarga igual texto
- UsersTable "Error al cargar usuarios" -> "No se pudieron cargar los usuarios."; "Error al eliminar" -> "No se pudo eliminar el usuario"
- UserModal "Error al guardar" -> "No se pudo guardar el usuario"
- ReciboModal (nuevo) "No se pudieron cargar las imágenes del recibo." / "No se pudo mostrar esta imagen." / aviso de adjunto anterior
- ReciboPrintModal "Error al generar PDF: <error>" -> "No se pudo generar el PDF. Intenta de nuevo."
- ClientesTable "…" en contado con falla -> "No disponible"; select "No se pudo cargar la lista"
- login.astro "Credenciales invalidas" -> "Correo o contraseña incorrectos."; "Email y contraseña requeridos" -> "Escribe tu correo y tu contraseña."; "Error interno" -> "No se pudo iniciar sesión. Intenta de nuevo en un momento."
