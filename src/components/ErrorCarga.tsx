interface Props {
  /** Qué no se pudo cargar, en una frase: "No se pudieron cargar los recibos." */
  mensaje: string;
  /** Segunda línea; por defecto sugiere revisar la conexión */
  detalle?: string;
  onReintentar: () => void;
  /** tarjeta: bloque propio · plano: dentro de una tabla o tarjeta existente · compacto: fondo rojo suave, para modales */
  variante?: 'tarjeta' | 'plano' | 'compacto';
}

const CLASES = { tarjeta: 'card px-6 py-12', plano: 'px-6 py-12', compacto: 'rounded-xl bg-danger-soft px-4 py-5' };

/**
 * Estado de error de una carga. Reemplaza a los datos viejos o al skeleton para que una falla
 * nunca se lea como "no hay datos" ni como el resultado de los filtros nuevos.
 */
export default function ErrorCarga({ mensaje, detalle = 'Revisa la conexión e intenta de nuevo.', onReintentar, variante = 'tarjeta' }: Props) {
  return (
    <div role="alert" className={`flex flex-col items-center gap-3 text-center ${CLASES[variante]}`}>
      <svg className="h-7 w-7 text-danger" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 8v5m0 3.5v.01M10.3 3.9L2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      </svg>
      <div>
        <p className="font-semibold text-ink">{mensaje}</p>
        {detalle && <p className="mt-1 text-sm text-ink-soft">{detalle}</p>}
      </div>
      <button type="button" onClick={onReintentar} className="btn btn-line btn-sm">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
        </svg>
        Reintentar
      </button>
    </div>
  );
}
