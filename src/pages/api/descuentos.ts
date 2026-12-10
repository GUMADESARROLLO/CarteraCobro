import type { APIRoute } from 'astro';
import { execute } from '../../lib/db';
import { clientesSoftland, normalizarCodigo } from '../../lib/clientes';
import { estado, historialContado, hoyManagua, OPCIONES_CANCELACION } from '../../lib/descuentos';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Descuento de contado global: vigente, programado e historial. */
export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) return json({ error: 'No autorizado' }, 401);
  return json(estado(await historialContado()));
};

/**
 * Registra un cambio de descuento con su fecha de vigencia. Nunca se sobrescribe ni se edita lo
 * anterior, y la vigencia no puede ser pasada: así un cambio (10% → 11%) no afecta lo ya ocurrido.
 * Solo Admin.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user as { id: number; role: string } | undefined;
  if (!user || user.role !== 'Admin') return json({ error: 'Solo un administrador puede cambiar descuentos' }, 403);

  let body: { tipo?: unknown; codigo?: unknown; porcentaje?: unknown; vigenteDesde?: unknown; nota?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Solicitud inválida' }, 400); }

  const tipo = body.tipo;
  if (tipo !== 'contado' && tipo !== 'cancelacion') return json({ error: 'Tipo de descuento inválido' }, 400);

  const porcentaje = Number(body.porcentaje);
  if (typeof body.porcentaje !== 'number' || !Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 100
      || Math.round(porcentaje * 100) !== porcentaje * 100) {
    return json({ error: 'El porcentaje debe estar entre 0 y 100, con hasta 2 decimales' }, 400);
  }

  // Cancelación: solo los valores de la política y siempre desde hoy (no se programa)
  if (tipo === 'cancelacion' && !OPCIONES_CANCELACION.includes(porcentaje as 5 | 10)) {
    return json({ error: `El descuento por cancelación debe ser ${OPCIONES_CANCELACION.join('% o ')}%` }, 400);
  }
  const vigenteDesde = tipo === 'cancelacion' ? hoyManagua() : String(body.vigenteDesde ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vigenteDesde) || Number.isNaN(Date.parse(vigenteDesde))) {
    return json({ error: 'Fecha de vigencia inválida' }, 400);
  }
  if (vigenteDesde < hoyManagua()) {
    return json({ error: 'La vigencia no puede ser una fecha pasada: el cambio no puede ser retroactivo' }, 400);
  }

  let codigo: string | null = null;
  if (tipo === 'cancelacion') {
    codigo = normalizarCodigo(String(body.codigo ?? ''));
    if (!codigo) return json({ error: 'Falta el cliente' }, 400);
    const existe = (await clientesSoftland().catch(() => [])).some((c) => c.codigo === codigo);
    if (!existe) return json({ error: 'Cliente no encontrado' }, 404);
  }

  const nota = String(body.nota ?? '').trim().slice(0, 255) || null;
  await execute(
    'INSERT INTO descuentos (tipo, cod_cliente, porcentaje, vigente_desde, nota, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    [tipo, codigo, porcentaje, vigenteDesde, nota, user.id],
  );
  return json({ ok: true }, 201);
};
