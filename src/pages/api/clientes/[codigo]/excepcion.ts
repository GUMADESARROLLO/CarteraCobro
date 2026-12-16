import type { APIRoute } from 'astro';
import { execute } from '../../../../lib/db';
import { clientesSoftland, normalizarCodigo } from '../../../../lib/clientes';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * Excepción a la regla de vencimientos (Admin): el descuento por cancelación del cliente se
 * respeta también en facturas ya vencidas. PUT la activa (con nota opcional), DELETE la quita.
 */
type Validado = { error: Response } | { error?: undefined; user: { id: number; role: string }; codigo: string };

async function validar(params: Record<string, string | undefined>, locals: App.Locals): Promise<Validado> {
  const user = locals.user as { id: number; role: string } | undefined;
  if (!user) return { error: json({ error: 'No autorizado' }, 401) };
  if (user.role !== 'Admin') return { error: json({ error: 'Solo un Admin puede cambiar la excepción' }, 403) };
  const codigo = normalizarCodigo(params.codigo ?? '');
  if (!/^\d{1,20}$/.test(codigo)) return { error: json({ error: 'Código inválido' }, 400) };
  try {
    if (!(await clientesSoftland()).some((c) => c.codigo === codigo)) return { error: json({ error: 'Cliente no encontrado' }, 404) };
  } catch {
    return { error: json({ error: 'No se pudo consultar los clientes en Softland' }, 502) };
  }
  return { user, codigo };
}

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const v = await validar(params, locals);
  if (v.error) return v.error;
  const body = await request.json().catch(() => ({}));
  const nota = typeof body?.nota === 'string' && body.nota.trim() ? body.nota.trim().slice(0, 255) : null;
  await execute(
    `INSERT INTO descuentos_excepciones (cod_cliente, nota, created_by) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE nota = VALUES(nota)`,
    [v.codigo, nota, v.user.id],
  );
  return json({ ok: true });
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  const v = await validar(params, locals);
  if (v.error) return v.error;
  await execute('DELETE FROM descuentos_excepciones WHERE cod_cliente = ?', [v.codigo]);
  return json({ ok: true });
};
