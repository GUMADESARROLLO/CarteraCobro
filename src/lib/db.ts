import mysql from 'mysql2/promise';
import type { Pool } from 'mysql2/promise';
import './env';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST || '',
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER || '',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || '',
      waitForConnections: true,
      connectionLimit: 10,
      maxIdle: 10,
      idleTimeout: 60000,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
    });
  }
  return pool;
}

export async function query<T extends mysql.RowDataPacket[]>(
  sql: string,
  params?: any[]
): Promise<T> {
  const p = getPool();
  const [rows] = await p.query<T>(sql, params);
  return rows;
}

export async function execute(
  sql: string,
  params?: any[]
): Promise<mysql.ResultSetHeader> {
  const p = getPool();
  const [result] = await p.execute(sql, params);
  return result as mysql.ResultSetHeader;
}

export async function initDatabase(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS \`sessions\` (
      \`id\` varchar(64) NOT NULL,
      \`user_id\` int(11) NOT NULL,
      \`data\` json NULL,
      \`expires_at\` datetime NOT NULL,
      \`created_at\` datetime DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      INDEX \`idx_user_id\` (\`user_id\`),
      INDEX \`idx_expires_at\` (\`expires_at\`)
    ) ENGINE=InnoDB
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`users_cartera\` (
      \`id\` int(11) NOT NULL AUTO_INCREMENT,
      \`name\` varchar(100) NOT NULL,
      \`email\` varchar(150) NOT NULL UNIQUE,
      \`password\` varchar(255) NOT NULL,
      \`role\` enum('Admin','Cartera') NOT NULL DEFAULT 'Cartera',
      \`created_at\` datetime DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`)
    ) ENGINE=InnoDB
  `);

  // Descuentos con vigencia (solo se agregan filas, nunca se editan): el porcentaje que aplica en una
  // fecha es el de la fila con mayor vigente_desde <= esa fecha. Así un cambio (10% → 11%) no altera
  // lo ya ocurrido. tipo 'contado' es global (cod_cliente NULL); 'cancelacion' es por cliente.
  await query(`
    CREATE TABLE IF NOT EXISTS \`descuentos\` (
      \`id\` int(11) NOT NULL AUTO_INCREMENT,
      \`tipo\` enum('contado','cancelacion') NOT NULL,
      \`cod_cliente\` varchar(20) NULL,
      \`porcentaje\` decimal(5,2) NOT NULL,
      \`vigente_desde\` date NOT NULL,
      \`nota\` varchar(255) NULL,
      \`created_by\` int(11) NULL,
      \`created_at\` datetime DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      INDEX \`idx_tipo_cliente_vigencia\` (\`tipo\`, \`cod_cliente\`, \`vigente_desde\`)
    ) ENGINE=InnoDB
  `);
  // Clientes con excepción a la regla de vencimientos: su descuento por cancelación se respeta
  // también en facturas ya vencidas. Estar en la tabla = tener la excepción.
  await query(`
    CREATE TABLE IF NOT EXISTS \`descuentos_excepciones\` (
      \`cod_cliente\` varchar(20) NOT NULL,
      \`nota\` varchar(255) NULL,
      \`created_by\` int(11) NULL,
      \`created_at\` datetime DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`cod_cliente\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Valor inicial del descuento de contado global (10%), solo si aún no existe ninguno
  await query(`
    INSERT INTO \`descuentos\` (tipo, cod_cliente, porcentaje, vigente_desde, nota)
    SELECT 'contado', NULL, 10, '2000-01-01', 'Valor inicial' FROM DUAL
    WHERE NOT EXISTS (SELECT 1 FROM \`descuentos\` WHERE tipo = 'contado' AND cod_cliente IS NULL)
  `);
}
