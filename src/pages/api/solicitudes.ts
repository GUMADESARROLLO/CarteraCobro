import type { APIRoute } from 'astro';
import { query } from '../../lib/db';
import type { RowDataPacket } from 'mysql2/promise';
import * as XLSX from 'xlsx';
import { clientesSoftland, normalizarCodigo, separarRuc } from '../../lib/clientes';

interface SolicitudRow extends RowDataPacket {
  id: number;
  codigo: string;
  ruta: string;
  cliente: string;
  cod_cliente: string;
  monto: number;
  fecha: string;
  estado: string;
  motivo: string | null;
  resolucion: string | null;
  saldo_actual: number;
  limite_actual: number;
  disponible_actual: number;
}

const ALLOWED_ESTADOS = ['Pendiente', 'Aprobado', 'Rechazado'];

export const GET: APIRoute = async ({ request, locals }) => {
  const user = locals.user as { role: string } | undefined;

  if (!user) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const estado = url.searchParams.get('estado') || '';
  const ruta = url.searchParams.get('ruta') || '';
  const fechaDesde = url.searchParams.get('fecha_desde') || '';
  const fechaHasta = url.searchParams.get('fecha_hasta') || '';
  const vendedor = url.searchParams.get('vendedor') || '';
  const buscar = url.searchParams.get('buscar')?.trim() || '';
  const exportCsv = url.searchParams.get('export') === 'csv';
  const limit = exportCsv ? 10000 : 20;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (estado && ALLOWED_ESTADOS.includes(estado)) {
    conditions.push('estado = ?');
    params.push(estado);
  }

  if (ruta) {
    conditions.push('ruta LIKE ?');
    params.push(`%${ruta}%`);
  }

  // Mismo buscador que Recibos: código de la solicitud o cliente (nombre o código)
  if (buscar) {
    conditions.push('(codigo LIKE ? OR cliente LIKE ? OR cod_cliente LIKE ?)');
    params.push(`%${buscar}%`, `%${buscar}%`, `%${buscar}%`);
  }

  // fecha es DATETIME: rango semiabierto sobre la columna (sin DATE()) para que use idx_fecha / idx_*_fecha
  if (fechaDesde) {
    conditions.push('fecha >= ?');
    params.push(fechaDesde);
  }

  if (fechaHasta) {
    conditions.push('fecha < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(fechaHasta);
  }

  if (vendedor) {
    conditions.push('ruta = ?');
    params.push(vendedor);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  if (exportCsv) {
    const rows = await query<SolicitudRow[]>(
      `SELECT id, codigo, ruta, cliente, cod_cliente, monto, fecha, estado, motivo, resolucion,
              saldo_actual, limite_actual, disponible_actual
       FROM solicitudes ${where} ORDER BY fecha DESC, id DESC LIMIT ?`,
      [...params, limit]
    );

    const data = rows.map((r) => ({
      Codigo: r.codigo,
      Solicita: r.ruta,
      Cliente: r.cliente,
      'Cod.Cliente': r.cod_cliente,
      Monto: Number(r.monto),
      Fecha: r.fecha,
      Estado: r.estado,
      Motivo: r.motivo ?? '',
      Resolucion: r.resolucion ?? '',
      'Saldo Actual': Number(r.saldo_actual),
      'Limite Actual': Number(r.limite_actual),
      'Disponible Actual': Number(r.disponible_actual),
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Solicitudes');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename=solicitudes.xlsx',
      },
    });
  }

  // Orden por columna (lista cerrada: nunca se concatena texto del usuario en el SQL)
  const ORDEN_COLUMNAS: Record<string, string> = {
    codigo: 'codigo', ruta: 'ruta', cliente: 'cliente', cod_cliente: 'cod_cliente',
    monto: 'monto', fecha: 'fecha', estado: 'estado', motivo: 'motivo',
    saldo_actual: 'saldo_actual', limite_actual: 'limite_actual', disponible_actual: 'disponible_actual',
  };
  const ordenCol = ORDEN_COLUMNAS[url.searchParams.get('orden') ?? ''] ?? 'fecha';
  const ordenDir = url.searchParams.get('dir') === 'asc' ? 'ASC' : 'DESC';

  const countRows = await query<RowDataPacket[]>(
    `SELECT COUNT(*) as total FROM solicitudes ${where}`,
    params
  );
  const total = Number(countRows[0].total);

  const offset = (page - 1) * limit;
  const totalPages = Math.ceil(total / limit);

  const rows = await query<SolicitudRow[]>(
    `SELECT id, codigo, ruta, cliente, cod_cliente, monto, fecha, estado, motivo, resolucion,
            saldo_actual, limite_actual, disponible_actual
     FROM solicitudes ${where} ORDER BY ${ordenCol} ${ordenDir}, id ${ordenDir} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  // Nombre limpio y RUC desde Softland (caché de 5 min); si SQL Server no responde, se usa lo guardado
  let porCodigo = new Map<string, { nombre: string; ruc: string | null }>();
  try {
    porCodigo = new Map((await clientesSoftland()).map((c) => [c.codigo, { nombre: c.nombre, ruc: c.ruc }]));
  } catch (err) {
    console.warn('[solicitudes] Softland no disponible para RUC:', err instanceof Error ? err.message : err);
  }

  return new Response(
    JSON.stringify({
      data: rows.map((r) => ({
        ...r,
        ...(() => {
          const cod = normalizarCodigo(r.cod_cliente);
          const sl = porCodigo.get(cod);
          const propio = separarRuc(r.cliente);
          return { cod_cliente: cod, cliente: sl?.nombre || propio.nombre, ruc: sl?.ruc ?? propio.ruc };
        })(),
        monto: Number(r.monto),
        saldo_actual: Number(r.saldo_actual ?? 0),
        limite_actual: Number(r.limite_actual ?? 0),
        disponible_actual: Number(r.disponible_actual ?? 0),
      })),
      page,
      totalPages,
      total,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
