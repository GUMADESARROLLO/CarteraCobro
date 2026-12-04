-- Índices para las consultas de Recibos y Solicitudes (aplicado en db_gumanet el 2026-12-04)
-- Las APIs filtran por rango de fecha (y opcionalmente ruta/estado) sin envolver la columna en DATE(),
-- para que MySQL pueda usar estos índices. ALGORITHM=INPLACE, LOCK=NONE no bloquea escrituras (InnoDB).

ALTER TABLE tbl_order_recibo
  ADD INDEX idx_fecha (fecha_recibo),
  ADD INDEX idx_ruta_fecha (ruta, fecha_recibo),
  ALGORITHM=INPLACE, LOCK=NONE;

-- MyISAM: bloquea la tabla mientras se crea (menos de 1 s con ~18 000 filas)
ALTER TABLE tbl_order_recibo_adjuntos ADD INDEX idx_id_recibo (id_recibo);

ALTER TABLE solicitudes
  ADD INDEX idx_estado_fecha (estado, fecha),
  ADD INDEX idx_ruta_fecha (ruta, fecha),
  DROP INDEX idx_estado,
  DROP INDEX idx_ruta,
  ALGORITHM=INPLACE, LOCK=NONE;

-- Para revertir:
-- ALTER TABLE tbl_order_recibo DROP INDEX idx_fecha, DROP INDEX idx_ruta_fecha;
-- ALTER TABLE tbl_order_recibo_adjuntos DROP INDEX idx_id_recibo;
-- ALTER TABLE solicitudes DROP INDEX idx_estado_fecha, DROP INDEX idx_ruta_fecha,
--   ADD INDEX idx_estado (estado), ADD INDEX idx_ruta (ruta);
