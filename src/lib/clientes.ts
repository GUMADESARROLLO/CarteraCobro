import { getMssqlPool } from './db-mssql';
import { query } from './db';
import type { RowDataPacket } from 'mysql2/promise';

export interface ClienteSoftland {
  codigo: string;
  nombre: string;
  ruc: string | null;
  direccion: string | null;
  vendedor: string;
  moroso: boolean;
  limite: number;
  saldo: number;
  disponible: number;
  moneda: string;
  condicion: string;
  condicionDesc: string;
  contado: boolean;
  nivelPrecio: string | null;
  telefono1: string | null;
  telefono2: string | null;
}

export interface ResumenSolicitudes {
  total: number;
  aprobadas: number;
  pendientes: number;
  rechazadas: number;
  montoAprobado: number;
  ultima: string | null;
}

export type Cliente = ClienteSoftland & {
  solicitudes: ResumenSolicitudes;
  descuentoCancelacion: number | null;
  /** Excepción a la regla de vencimientos: el descuento por cancelación aplica también en facturas vencidas */
  excepcionVencidas: boolean;
};

/** Códigos de cliente sin guiones ni espacios al final (en MySQL a veces vienen como "02776 -"). */
export const normalizarCodigo = (c: string) => c.replace(/[-\s]+$/g, '').trim();

// "FARMACIA LOPEZ - RUC 2810905300001C" → nombre y RUC por separado (también "RUR", errata común)
export function separarRuc(nombre: string): { nombre: string; ruc: string | null } {
  const m = /\s*-?\s*RU[CR]\s*:?\s*([A-Z0-9-]+)\s*$/i.exec(nombre);
  return m ? { nombre: nombre.slice(0, m.index).trim(), ruc: m[1] } : { nombre: nombre.trim(), ruc: null };
}

const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; data: ClienteSoftland[] } | null = null;
let enVuelo: Promise<ClienteSoftland[]> | null = null;

/**
 * Clientes activos de Softland (umk.CLIENTE), solo lectura. Son ~3.000 filas: se cachean 5 min
 * en memoria y el filtrado/orden se hace en Node para poder cruzar con datos de MySQL.
 */
export async function clientesSoftland(): Promise<ClienteSoftland[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.data;
  if (enVuelo) return enVuelo;
  enVuelo = (async () => {
    const pool = await getMssqlPool();
    const r = await pool.request().query(`
      SELECT c.CLIENTE, c.NOMBRE, c.DIRECCION, c.VENDEDOR, c.MOROSO, c.LIMITE_CREDITO, c.SALDO, c.MONEDA,
             c.CONDICION_PAGO, cp.DESCRIPCION AS CONDICION_DESC, cp.DIAS_NETO, c.NIVEL_PRECIO, c.TELEFONO1, c.TELEFONO2
      FROM Softland.umk.CLIENTE c
      LEFT JOIN Softland.umk.CONDICION_PAGO cp ON cp.CONDICION_PAGO = c.CONDICION_PAGO
      WHERE c.ACTIVO = 'S'`);
    const data = r.recordset.map((row: Record<string, any>): ClienteSoftland => {
      const { nombre, ruc } = separarRuc(String(row.NOMBRE ?? ''));
      const limite = Number(row.LIMITE_CREDITO) || 0;
      const saldo = Number(row.SALDO) || 0;
      const condicion = String(row.CONDICION_PAGO ?? '').trim();
      const desc = String(row.CONDICION_DESC ?? '').trim();
      return {
        codigo: String(row.CLIENTE).trim(),
        nombre,
        ruc,
        direccion: String(row.DIRECCION ?? '').replace(/^\s*DETALLE:\s*/i, '').trim() || null,
        vendedor: String(row.VENDEDOR ?? '').trim(),
        moroso: row.MOROSO === 'S',
        limite,
        saldo,
        disponible: limite - saldo,
        moneda: String(row.MONEDA ?? 'COR').trim(),
        condicion,
        condicionDesc: desc || condicion,
        // Softland: "0" CONTADO y "01" Contado (1 día)
        contado: /contado/i.test(desc) || Number(row.DIAS_NETO) === 0,
        nivelPrecio: String(row.NIVEL_PRECIO ?? '').trim() || null,
        telefono1: String(row.TELEFONO1 ?? '').trim() || null,
        telefono2: String(row.TELEFONO2 ?? '').trim() || null,
      };
    });
    cache = { at: Date.now(), data };
    return data;
  })().finally(() => { enVuelo = null; });
  return enVuelo;
}

/**
 * Nombre limpio y RUC por código de cliente, para mostrar en listados (solicitudes, recibos).
 * Usa la caché de Softland; si SQL Server no responde, devuelve un mapa vacío y se usa el texto
 * guardado en MySQL (ver nombreYRuc).
 */
export async function mapaNombreRuc(): Promise<Map<string, { nombre: string; ruc: string | null }>> {
  try {
    return new Map((await clientesSoftland()).map((c) => [c.codigo, { nombre: c.nombre, ruc: c.ruc }]));
  } catch (err) {
    console.warn('[clientes] Softland no disponible para nombre/RUC:', err instanceof Error ? err.message : err);
    return new Map();
  }
}

/** Código normalizado, nombre y RUC: Softland primero; si no, el texto guardado ("01998 - FARMACIA X RUC 123"). */
export function nombreYRuc(mapa: Map<string, { nombre: string; ruc: string | null }>, codCliente: string, guardado: string) {
  const cod = normalizarCodigo(codCliente);
  const sl = mapa.get(cod);
  const propio = separarRuc(guardado.replace(/^\s*\d+\s*-\s*/, ''));
  return { cod, nombre: sl?.nombre || propio.nombre, ruc: sl?.ruc ?? propio.ruc };
}

interface ResumenRow extends RowDataPacket {
  cod_cliente: string;
  total: number;
  aprobadas: string;
  pendientes: string;
  rechazadas: string;
  monto_aprobado: string;
  ultima: string | null;
}

/** Resumen de solicitudes (incrementos) por cliente, desde MySQL. */
export async function resumenSolicitudes(): Promise<Map<string, ResumenSolicitudes>> {
  const rows = await query<ResumenRow[]>(`
    SELECT cod_cliente, COUNT(*) AS total,
           SUM(estado = 'Aprobado') AS aprobadas, SUM(estado = 'Pendiente') AS pendientes,
           SUM(estado = 'Rechazado') AS rechazadas,
           SUM(CASE WHEN estado = 'Aprobado' THEN monto ELSE 0 END) AS monto_aprobado,
           MAX(fecha) AS ultima
    FROM solicitudes GROUP BY cod_cliente`);
  const mapa = new Map<string, ResumenSolicitudes>();
  for (const r of rows) {
    const codigo = normalizarCodigo(String(r.cod_cliente ?? ''));
    const previo = mapa.get(codigo);
    const actual: ResumenSolicitudes = {
      total: Number(r.total),
      aprobadas: Number(r.aprobadas),
      pendientes: Number(r.pendientes),
      rechazadas: Number(r.rechazadas),
      montoAprobado: Number(r.monto_aprobado),
      ultima: r.ultima ? new Date(r.ultima).toISOString() : null,
    };
    // Variantes del mismo código ("02776" y "02776 -") se suman
    mapa.set(codigo, previo ? {
      total: previo.total + actual.total,
      aprobadas: previo.aprobadas + actual.aprobadas,
      pendientes: previo.pendientes + actual.pendientes,
      rechazadas: previo.rechazadas + actual.rechazadas,
      montoAprobado: previo.montoAprobado + actual.montoAprobado,
      ultima: [previo.ultima, actual.ultima].filter(Boolean).sort().pop() ?? null,
    } : actual);
  }
  return mapa;
}

export const SIN_SOLICITUDES: ResumenSolicitudes = {
  total: 0, aprobadas: 0, pendientes: 0, rechazadas: 0, montoAprobado: 0, ultima: null,
};
