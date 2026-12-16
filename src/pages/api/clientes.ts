import type { APIRoute } from 'astro';
import { clientesSoftland, resumenSolicitudes, SIN_SOLICITUDES, type Cliente } from '../../lib/clientes';
import { cancelacionVigentePorCliente, excepcionesVencidas } from '../../lib/descuentos';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const SEGMENTOS = ['todos', 'con_solicitudes', 'morosos', 'contado'] as const;
type Segmento = (typeof SEGMENTOS)[number];

const enSegmento: Record<Segmento, (c: Cliente) => boolean> = {
  todos: () => true,
  con_solicitudes: (c) => c.solicitudes.total > 0,
  morosos: (c) => c.moroso,
  contado: (c) => c.contado,
};

// Orden por columna (lista cerrada). Los textos se comparan en español, sin distinguir acentos.
const ORDEN: Record<string, (a: Cliente, b: Cliente) => number> = {
  cliente: (a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
  codigo: (a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }),
  vendedor: (a, b) => a.vendedor.localeCompare(b.vendedor, 'es', { numeric: true }),
  condicion: (a, b) => a.condicionDesc.localeCompare(b.condicionDesc, 'es', { numeric: true }),
  limite: (a, b) => a.limite - b.limite,
  saldo: (a, b) => a.saldo - b.saldo,
  disponible: (a, b) => a.disponible - b.disponible,
  solicitudes: (a, b) => a.solicitudes.total - b.solicitudes.total,
  descuento: (a, b) => (a.descuentoCancelacion ?? -1) - (b.descuentoCancelacion ?? -1),
};

export const GET: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'No autorizado' }, 401);

  const url = new URL(request.url);
  const per = [10, 25, 50].includes(Number(url.searchParams.get('per'))) ? Number(url.searchParams.get('per')) : 25;
  const pageSolicitada = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const buscar = (url.searchParams.get('buscar') ?? '').trim().toLocaleLowerCase('es');
  const vendedor = (url.searchParams.get('vendedor') ?? '').trim();
  const segParam = url.searchParams.get('segmento') as Segmento;
  const segmento: Segmento = SEGMENTOS.includes(segParam) ? segParam : 'todos';
  const comparar = ORDEN[url.searchParams.get('orden') ?? ''] ?? ORDEN.cliente;
  const signo = url.searchParams.get('dir') === 'desc' ? -1 : 1;

  let base: Awaited<ReturnType<typeof clientesSoftland>>;
  try {
    base = await clientesSoftland();
  } catch {
    return json({ error: 'No se pudo consultar los clientes en Softland' }, 502);
  }
  const [resumen, descuentos, excepciones] = await Promise.all([resumenSolicitudes(), cancelacionVigentePorCliente(), excepcionesVencidas()]);

  const clientes: Cliente[] = base.map((c) => ({
    ...c,
    solicitudes: resumen.get(c.codigo) ?? SIN_SOLICITUDES,
    descuentoCancelacion: descuentos.get(c.codigo) ?? null,
    excepcionVencidas: excepciones.has(c.codigo),
  }));

  // Búsqueda y vendedor primero; los contadores de cada segmento se calculan sobre ese resultado
  const filtrados = clientes.filter((c) => {
    if (vendedor && c.vendedor !== vendedor) return false;
    if (!buscar) return true;
    return [c.codigo, c.nombre, c.ruc ?? '', c.telefono1 ?? '', c.telefono2 ?? '']
      .some((v) => v.toLocaleLowerCase('es').includes(buscar));
  });
  const contadores = Object.fromEntries(
    SEGMENTOS.map((s) => [s, filtrados.filter(enSegmento[s]).length]),
  ) as Record<Segmento, number>;

  const lista = filtrados
    .filter(enSegmento[segmento])
    .sort((a, b) => (comparar(a, b) || a.codigo.localeCompare(b.codigo, 'es', { numeric: true })) * signo);

  const total = lista.length;
  const totalPages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(pageSolicitada, totalPages);

  return json({
    data: lista.slice((page - 1) * per, page * per),
    page, totalPages, total, per, contadores,
  });
};
