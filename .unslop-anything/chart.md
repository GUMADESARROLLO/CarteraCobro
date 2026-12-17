# Chart

Stack: Astro 6 (SSR, adaptador Node) + islas React 19 + Tailwind 4
Platforms: web
Visits: on

## Top tasks
1. Revisar y aprobar o rechazar solicitudes de crédito (/cartera/solicitudes, pantalla de entrada tras el login)
2. Buscar recibos por fecha y vendedor, ver su comprobante e imprimirlo (/cartera/recibos)
3. Consultar clientes y gestionar sus descuentos de cancelación y excepciones (/cartera/clientes, modal del cliente)
4. Administrar usuarios (/admin/users, solo Admin)

## Users and context
Personal interno de Cartera y administradores, en escritorio, durante la jornada laboral. Uso intensivo de tablas y filtros.

## Brand
- Color: royal #2b3b9e, royal-2 #3446b3, navy #1b2766, cyan #29b6e8 (cyan-ink #0a76a8 para texto). Fuente: src/styles/global.css (línea gráfica Unimark 20 años)
- Type: Archivo (títulos y texto), Barlow Condensed (números)
- Keep: franja azul rey con corte diagonal royal→royal-2 y ondas cian/blancas (BandWaves); cabecera blanca con blur; botones cian en mayúsculas; etiquetas de sección y chips en mayúsculas espaciadas; títulos Archivo 800–900
- Style: none

## Accepted
- Mayúsculas con tracking en botones, .section-label, chips y encabezados de tabla: es la marca Unimark. Decidido por el dueño de la marca
- Pesos 800–900 en títulos y botones: es la marca Unimark
- Corte duro royal→royal-2 en la franja: mismo tono, no es un degradado de matiz
- Backdrop blur solo en la cabecera: es la marca Unimark
- Tema oscuro: ya existe en este proyecto (global.css) y se mantiene

## Off limits
- Logo, franja con ondas y paleta: no se cambian sin preguntar
- Montos, saldos y descuentos: vienen de datos reales; nunca se inventan ni se redondean
