import type { RowDataPacket } from 'mysql2/promise';
import { query } from './db';

export type TipoDescuento = 'contado' | 'cancelacion';

/**
 * Descuento por cancelación: lista cerrada (política). Un cambio aplica desde el día en que se
 * registra (sin programar fechas) y queda en el historial, así lo anterior conserva su porcentaje.
 */
export const OPCIONES_CANCELACION = [5, 10] as const;

export interface Vigencia {
  id: number;
  tipo: TipoDescuento;
  codCliente: string | null;
  porcentaje: number;
  vigenteDesde: string; // YYYY-MM-DD
  nota: string | null;
  creadoPor: string | null;
  creadoEl: string | null;
}

/** Fecha de hoy en Nicaragua (YYYY-MM-DD), para comparar con vigente_desde sin desfases de zona horaria. */
export const hoyManagua = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Managua' });

const SELECT = `
  SELECT d.id, d.tipo, d.cod_cliente, d.porcentaje, DATE_FORMAT(d.vigente_desde, '%Y-%m-%d') AS vigente_desde,
         d.nota, u.name AS creado_por, DATE_FORMAT(d.created_at, '%Y-%m-%d %H:%i') AS creado_el
  FROM descuentos d LEFT JOIN users_cartera u ON u.id = d.created_by`;

const mapear = (r: RowDataPacket): Vigencia => ({
  id: Number(r.id),
  tipo: r.tipo,
  codCliente: r.cod_cliente ?? null,
  porcentaje: Number(r.porcentaje),
  vigenteDesde: r.vigente_desde,
  nota: r.nota ?? null,
  creadoPor: r.creado_por ?? null,
  creadoEl: r.creado_el ?? null,
});

// Orden cronológico de vigencia; a igual fecha manda la última registrada
const cronologico = (a: Vigencia, b: Vigencia) => a.vigenteDesde.localeCompare(b.vigenteDesde) || a.id - b.id;

/**
 * Vigencia aplicable en una fecha: la de mayor vigente_desde <= fecha.
 * Úsala para cualquier cálculo con fecha (factura, recibo, reporte): un cambio posterior no lo altera.
 */
export function vigenciaEn(historial: Vigencia[], fecha: string): Vigencia | null {
  let actual: Vigencia | null = null;
  for (const v of [...historial].sort(cronologico)) {
    if (v.vigenteDesde <= fecha) actual = v;
    else break;
  }
  return actual;
}

export const porcentajeEn = (historial: Vigencia[], fecha: string) => vigenciaEn(historial, fecha)?.porcentaje ?? null;

/** Historial del descuento de contado global (más reciente primero). */
export async function historialContado(): Promise<Vigencia[]> {
  const rows = await query<RowDataPacket[]>(`${SELECT} WHERE d.tipo = 'contado' AND d.cod_cliente IS NULL`);
  return rows.map(mapear).sort(cronologico).reverse();
}

/** Historial del descuento por cancelación de un cliente (más reciente primero). */
export async function historialCancelacion(codigo: string): Promise<Vigencia[]> {
  const rows = await query<RowDataPacket[]>(`${SELECT} WHERE d.tipo = 'cancelacion' AND d.cod_cliente = ?`, [codigo]);
  return rows.map(mapear).sort(cronologico).reverse();
}

/** Descuento por cancelación vigente hoy, por cliente (para el listado). */
export async function cancelacionVigentePorCliente(): Promise<Map<string, number>> {
  const rows = await query<RowDataPacket[]>(
    `SELECT id, cod_cliente, porcentaje, DATE_FORMAT(vigente_desde, '%Y-%m-%d') AS vigente_desde
     FROM descuentos WHERE tipo = 'cancelacion' AND vigente_desde <= ?
     ORDER BY cod_cliente, vigente_desde, id`,
    [hoyManagua()],
  );
  const mapa = new Map<string, number>();
  for (const r of rows) mapa.set(String(r.cod_cliente), Number(r.porcentaje)); // la última de cada cliente queda
  return mapa;
}

/** Códigos con excepción a la regla de vencimientos (descuento por cancelación también en facturas vencidas). */
export async function excepcionesVencidas(): Promise<Set<string>> {
  const rows = await query<RowDataPacket[]>('SELECT cod_cliente FROM descuentos_excepciones');
  return new Set(rows.map((r) => String(r.cod_cliente).trim()));
}

export interface ExcepcionVencidas {
  nota: string | null;
  creadoPor: string | null;
  creadoEl: string | null;
}

/** Excepción de un cliente (null si no la tiene), con quién y cuándo la registró. */
export async function excepcionDe(codigo: string): Promise<ExcepcionVencidas | null> {
  const rows = await query<RowDataPacket[]>(
    `SELECT e.nota, u.name AS creado_por, DATE_FORMAT(e.created_at, '%Y-%m-%d') AS creado_el
     FROM descuentos_excepciones e LEFT JOIN users_cartera u ON u.id = e.created_by
     WHERE e.cod_cliente = ?`,
    [codigo],
  );
  const r = rows[0];
  return r ? { nota: r.nota ?? null, creadoPor: r.creado_por ?? null, creadoEl: r.creado_el ?? null } : null;
}

/** Resumen para mostrar: vigente hoy y el próximo cambio programado, si lo hay. */
export function estado(historial: Vigencia[]) {
  const hoy = hoyManagua();
  const vigente = vigenciaEn(historial, hoy);
  const programado = [...historial].sort(cronologico).find((v) => v.vigenteDesde > hoy) ?? null;
  return { vigente, programado, historial };
}
