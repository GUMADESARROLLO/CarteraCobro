import { useRef } from 'react';

const MAX_PAGINAS = 40;

export class HttpError extends Error {
  constructor(public status: number) { super(`HTTP ${status}`); }
}

/**
 * Caché de páginas por URL para tablas paginadas en servidor (estilo DataTables):
 * las páginas ya vistas o precargadas se muestran al instante, y una misma URL
 * no se pide dos veces a la vez.
 */
export function usePaginaCache<T>() {
  const datos = useRef(new Map<string, T>());
  const enVuelo = useRef(new Map<string, Promise<T>>());

  function obtener(url: string): Promise<T> {
    const guardado = datos.current.get(url);
    if (guardado) return Promise.resolve(guardado);
    let pendiente = enVuelo.current.get(url);
    if (!pendiente) {
      pendiente = fetch(url)
        .then(async (r) => {
          if (!r.ok) throw new HttpError(r.status);
          const json = (await r.json()) as T;
          datos.current.set(url, json);
          // Descarta las más antiguas (Map conserva el orden de inserción)
          while (datos.current.size > MAX_PAGINAS) datos.current.delete(datos.current.keys().next().value!);
          return json;
        })
        .finally(() => enVuelo.current.delete(url));
      enVuelo.current.set(url, pendiente);
    }
    return pendiente;
  }

  /** Precarga en segundo plano; los errores se ignoran. */
  function precargar(url: string) {
    obtener(url).catch(() => {});
  }

  return {
    leer: (url: string) => datos.current.get(url),
    obtener,
    precargar,
    limpiar: () => { datos.current.clear(); enVuelo.current.clear(); },
  };
}
