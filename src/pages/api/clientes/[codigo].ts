import type { APIRoute } from 'astro';
import type { RowDataPacket } from 'mysql2/promise';
import { query } from '../../../lib/db';
import { clientesSoftland, normalizarCodigo } from '../../../lib/clientes';
import { estado, excepcionDe, historialCancelacion, historialContado, OPCIONES_CANCELACION } from '../../../lib/descuentos';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const esFecha = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * Ficha del cliente: datos de Softland, descuentos (vigente, programado e historial) y sus
 * incrementos (solicitudes), filtrables por rango de fechas porque el historial crece.
 */
export const GET: APIRoute = async ({ params, request, locals }) => {
  if (!locals.user) return json({ error: 'No autorizado' }, 401);
  const codigo = normalizarCodigo(params.codigo ?? '');
  if (!codigo) return json({ error: 'Código inválido' }, 400);

  let cliente;
  try {
    cliente = (await clientesSoftland()).find((c) => c.codigo === codigo);
  } catch {
    return json({ error: 'No se pudo consultar los clientes en Softland' }, 502);
  }
  if (!cliente) return json({ error: 'Cliente no encontrado' }, 404);

  const url = new URL(request.url);
  const desde = url.searchParams.get('desde');
  const hasta = url.searchParams.get('hasta');

  // cod_cliente a veces se guarda con guion final ("02776 -"): se aceptan ambas formas.
  // fecha es DATETIME: rango semiabierto para incluir todo el día "hasta".
  const where = ['(cod_cliente = ? OR cod_cliente LIKE ?)'];
  const args: unknown[] = [codigo, `${codigo} %`];
  if (esFecha(desde)) { where.push('fecha >= ?'); args.push(desde); }
  if (esFecha(hasta)) { where.push('fecha < DATE_ADD(?, INTERVAL 1 DAY)'); args.push(hasta); }

  const [solicitudes, totalRows, contado, cancelacion, excepcion] = await Promise.all([
    query<RowDataPacket[]>(
      `SELECT id, codigo, ruta, monto, fecha, estado, motivo, resolucion, saldo_actual, limite_actual, disponible_actual
       FROM solicitudes WHERE ${where.join(' AND ')}
       ORDER BY fecha DESC, id DESC`,
      args,
    ),
    query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM solicitudes WHERE cod_cliente = ? OR cod_cliente LIKE ?', [codigo, `${codigo} %`]),
    historialContado(),
    historialCancelacion(codigo),
    excepcionDe(codigo),
  ]);

  const cancel = estado(cancelacion);
  return json({
    cliente: { ...cliente, descuentoCancelacion: cancel.vigente?.porcentaje ?? null, excepcionVencidas: !!excepcion },
    excepcionVencidas: excepcion,
    descuentos: { contado: estado(contado), cancelacion: cancel },
    opcionesCancelacion: OPCIONES_CANCELACION,
    solicitudes: solicitudes.map((s) => ({
      ...s,
      monto: Number(s.monto),
      saldo_actual: Number(s.saldo_actual ?? 0),
      limite_actual: Number(s.limite_actual ?? 0),
      disponible_actual: Number(s.disponible_actual ?? 0),
    })),
    totalSinFiltro: Number(totalRows[0]?.n ?? 0),
  });
};
