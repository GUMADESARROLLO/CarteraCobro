import type { APIRoute } from 'astro';
import { query } from '../../lib/db';
import type { RowDataPacket } from 'mysql2/promise';

interface ReciboRow extends RowDataPacket {
  id: number;
  recibo: string;
  cod_cliente: string;
  name_cliente: string;
  fecha_recibo: string;
  ruta: string;
  order_total: string;
  order_list: string;
  comment: string;
  status: string;
}

export const GET: APIRoute = async ({ request, locals }) => {
  const user = locals.user as { role: string } | undefined;
  if (!user) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const vendedor = url.searchParams.get('vendedor') || '';
  const fechaDesde = url.searchParams.get('fecha_desde') || '';
  const fechaHasta = url.searchParams.get('fecha_hasta') || '';
  const buscar = url.searchParams.get('buscar') || '';
  // all=1: todos los recibos del filtro (sin paginar), para la vista previa de exportación a Excel
  const all = url.searchParams.get('all') === '1';
  const limit = all ? 10000 : 20;

  // status 3 = recibo eliminado por el vendedor (SAC: del_recibo_colector); SAC lo excluye de todo
  // con status != 3, así que no cuenta en la tabla, el reporte ni el Excel. Los anulados (4) sí se muestran.
  const conditions: string[] = ["status <> '3'"];
  const params: unknown[] = [];

  // fecha_recibo es DATE: comparar la columna sin envolverla en DATE() permite usar idx_fecha / idx_ruta_fecha
  if (fechaDesde) { conditions.push('fecha_recibo >= ?'); params.push(fechaDesde); }
  if (fechaHasta) { conditions.push('fecha_recibo <= ?'); params.push(fechaHasta); }
  if (vendedor) { conditions.push('ruta = ?'); params.push(vendedor); }
  if (buscar) { conditions.push('(recibo LIKE ? OR name_cliente LIKE ?)'); params.push(`%${buscar}%`, `%${buscar}%`); }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  if (all) {
    const rows = await query<ReciboRow[]>(
      `SELECT id, recibo, cod_cliente, name_cliente, DATE_FORMAT(fecha_recibo, '%Y-%m-%d') AS fecha_recibo,
              ruta, order_total, order_list, comment, status
       FROM tbl_order_recibo ${where} ORDER BY fecha_recibo ASC, CAST(recibo AS UNSIGNED) ASC LIMIT ?`,
      [...params, limit]
    );
    return new Response(JSON.stringify({ data: rows.map((r) => ({ ...r })) }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const countRows = await query<RowDataPacket[]>(`SELECT COUNT(*) as total FROM tbl_order_recibo ${where}`, params);
  const total = Number(countRows[0].total);
  const offset = (page - 1) * limit;
  const totalPages = Math.ceil(total / limit);

  const rows = await query<ReciboRow[]>(
    `SELECT id, recibo, cod_cliente, name_cliente, fecha_recibo, ruta, order_total, order_list, comment, status
     FROM tbl_order_recibo ${where} ORDER BY recibo DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return new Response(
    JSON.stringify({
      data: rows.map((r) => ({ ...r })),
      page, totalPages, total,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
