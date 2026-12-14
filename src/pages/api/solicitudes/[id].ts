import type { APIRoute } from 'astro';
import type { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../../../lib/db';
import { notificarSolicitud } from '../../../lib/ntfy';

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const user = locals.user as { role: string } | undefined;
  if (!user || user.role !== 'Admin') {
    return new Response(JSON.stringify({ error: 'No autorizado' }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }

  const id = Number(params.id);
  if (!id) {
    return new Response(JSON.stringify({ error: 'ID invalido' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await request.json();
    const { estado, resolucion } = body as { estado?: string; resolucion?: string };

    if (!estado || !['Aprobado', 'Rechazado'].includes(estado)) {
      return new Response(JSON.stringify({ error: 'Estado invalido. Use Aprobado o Rechazado' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    const [antes] = await query<RowDataPacket[]>(
      'SELECT estado, ruta, cliente, cod_cliente FROM solicitudes WHERE id = ?', [id]
    );
    if (!antes) {
      return new Response(JSON.stringify({ error: 'Solicitud no encontrada' }), {
        status: 404, headers: { 'Content-Type': 'application/json' },
      });
    }

    await execute(
      'UPDATE solicitudes SET estado = ?, resolucion = ? WHERE id = ?',
      [estado, resolucion || null, id]
    );

    // Aviso push al vendedor solo si el estado cambió; sin esperar (ntfy caído no bloquea)
    if (antes.estado !== estado) {
      void notificarSolicitud({
        ruta: String(antes.ruta ?? ''),
        cliente: String(antes.cliente ?? ''),
        codCliente: String(antes.cod_cliente ?? ''),
        estado: estado as 'Aprobado' | 'Rechazado',
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Error al actualizar solicitud' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};
