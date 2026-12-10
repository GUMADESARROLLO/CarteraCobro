import type { APIRoute } from 'astro';
import type { RowDataPacket } from 'mysql2/promise';
import { query, execute } from '../../../lib/db';
import { hoyManagua } from '../../../lib/descuentos';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * Cancela un cambio PROGRAMADO (vigencia futura). Lo que ya entró en vigor no se borra:
 * es parte del historial y otros cálculos pueden depender de él. Solo Admin.
 */
export const DELETE: APIRoute = async ({ params, locals }) => {
  const user = locals.user as { role: string } | undefined;
  if (!user || user.role !== 'Admin') return json({ error: 'Solo un administrador puede cambiar descuentos' }, 403);

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Id inválido' }, 400);

  const rows = await query<RowDataPacket[]>(
    "SELECT DATE_FORMAT(vigente_desde, '%Y-%m-%d') AS vigente_desde FROM descuentos WHERE id = ?", [id],
  );
  if (!rows[0]) return json({ error: 'No existe' }, 404);
  if (rows[0].vigente_desde <= hoyManagua()) {
    return json({ error: 'Ese descuento ya está vigente y forma parte del historial; registra un cambio nuevo' }, 409);
  }
  await execute('DELETE FROM descuentos WHERE id = ?', [id]);
  return json({ ok: true });
};
