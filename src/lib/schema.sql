-- Run this SQL on your MySQL server to create required tables
-- The application also auto-creates these via src/lib/db.ts initDatabase()

CREATE TABLE IF NOT EXISTS `sessions` (
  `id` varchar(64) NOT NULL,
  `user_id` int(11) NOT NULL,
  `data` json NULL,
  `expires_at` datetime NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_user_id` (`user_id`),
  INDEX `idx_expires_at` (`expires_at`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `users_cartera` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL UNIQUE,
  `password` varchar(255) NOT NULL,
  `role` enum('Admin','Cartera') NOT NULL DEFAULT 'Cartera',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

-- Descuentos con vigencia (append-only): el porcentaje aplicable en una fecha es el de la fila con
-- mayor vigente_desde <= esa fecha, así los cambios no son retroactivos.
-- tipo 'contado' = global (cod_cliente NULL); 'cancelacion' = por cliente (Softland umk.CLIENTE.CLIENTE).
CREATE TABLE IF NOT EXISTS `descuentos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tipo` enum('contado','cancelacion') NOT NULL,
  `cod_cliente` varchar(20) NULL,
  `porcentaje` decimal(5,2) NOT NULL,
  `vigente_desde` date NOT NULL,
  `nota` varchar(255) NULL,
  `created_by` int(11) NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_tipo_cliente_vigencia` (`tipo`, `cod_cliente`, `vigente_desde`)
) ENGINE=InnoDB;

INSERT INTO `descuentos` (tipo, cod_cliente, porcentaje, vigente_desde, nota)
SELECT 'contado', NULL, 10, '2000-01-01', 'Valor inicial' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `descuentos` WHERE tipo = 'contado' AND cod_cliente IS NULL);

-- Excepciones a la regla de vencimiento: el descuento de cancelación de estos clientes también se
-- aplica a facturas ya vencidas. Una fila = la excepción. Lo aplica el sistema que factura.
CREATE TABLE IF NOT EXISTS `descuentos_excepciones` (
  `cod_cliente` varchar(20) NOT NULL,
  `nota` varchar(255) NULL,
  `created_by` int(11) NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`cod_cliente`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
