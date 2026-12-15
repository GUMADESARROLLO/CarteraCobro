import { getEnv } from './env';

/*
 * Notificaciones push con ntfy (https://ntfy.sh, servidor propio).
 * Solo se avisa a vendedores (ruta F##); las solicitudes de SAC no generan aviso.
 * Cada vendedor está suscrito a su tema: NTFY_TOPIC_PREFIX + su ruta en minúsculas (gmv-f13).
 * La app publica con un solo token con permiso de escritura (NTFY_TOKEN); los vendedores
 * reciben con su propio usuario/token desde la app de ntfy.
 * Si falta NTFY_URL o NTFY_TOKEN, no se notifica (la app funciona igual).
 */

const TIMEOUT_MS = 5000;

interface AvisoSolicitud {
  ruta: string;
  cliente: string;
  codCliente: string;
  estado: 'Aprobado' | 'Rechazado';
}

/**
 * Solo se notifica a vendedores: rutas F + dígitos (F13, F2606…).
 * SAC (SAC01…), supervisores, OTC, "Ruta Norte", ADMIN, etc. no reciben aviso.
 */
export function esRutaVendedor(ruta: string): boolean {
  return /^F\d{2,4}$/i.test(ruta.trim());
}

/** 'F13' → 'gmv-f13'. Null si la ruta no es de un vendedor. */
export function temaDeRuta(ruta: string): string | null {
  if (!esRutaVendedor(ruta)) return null;
  return `${getEnv('NTFY_TOPIC_PREFIX') || 'gmv-'}${ruta.trim().toLowerCase()}`;
}

/** Avisa al vendedor que su solicitud fue aprobada o rechazada. Nunca lanza error. */
export async function notificarSolicitud({ ruta, cliente, codCliente, estado }: AvisoSolicitud): Promise<void> {
  const url = getEnv('NTFY_URL').replace(/\/+$/, '');
  const token = getEnv('NTFY_TOKEN');
  if (!url || !token) return;

  const topic = temaDeRuta(ruta);
  if (!topic) return; // no es vendedor (SAC, etc.): sin aviso

  const aprobado = estado === 'Aprobado';
  const cod = codCliente.replace(/[-\s]+$/g, '').trim();
  const nombre = cliente.trim();

  try {
    // Publicación en JSON al endpoint raíz (admite UTF-8 en título y mensaje)
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic,
        title: aprobado ? 'Solicitud aprobada' : 'Solicitud rechazada',
        message: cod && !nombre.startsWith(cod) ? `${nombre} (${cod})` : nombre,
        tags: [aprobado ? 'white_check_mark' : 'x'],
        priority: 4,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) console.warn(`[ntfy] ${topic}: HTTP ${r.status} ${await r.text().catch(() => '')}`.trim());
  } catch (err) {
    console.warn(`[ntfy] ${topic}: ${err instanceof Error ? err.message : err}`);
  }
}
