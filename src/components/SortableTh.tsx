export type Orden = { col: string; dir: 'asc' | 'desc' };

interface Props {
  label: string;
  col: string;
  orden: Orden;
  onOrdenar: (orden: Orden) => void;
  align?: 'left' | 'right';
}

/**
 * Encabezado ordenable (como DataTables): primer clic ascendente, siguiente clic invierte.
 * La flecha activa marca la columna y dirección vigentes; las inactivas se ven tenues.
 */
export default function SortableTh({ label, col, orden, onOrdenar, align = 'left' }: Props) {
  const activa = orden.col === col;
  const siguiente: Orden = { col, dir: activa && orden.dir === 'asc' ? 'desc' : 'asc' };

  return (
    <th
      scope="col"
      aria-sort={activa ? (orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={align === 'right' ? 'text-right!' : undefined}
    >
      <button
        type="button"
        onClick={() => onOrdenar(siguiente)}
        title={`Ordenar por ${label.toLowerCase()} (${siguiente.dir === 'asc' ? 'ascendente' : 'descendente'})`}
        className={`group inline-flex items-center gap-1.5 uppercase tracking-[inherit] transition-colors hover:text-ink ${activa ? 'text-royal' : ''} ${align === 'right' ? 'flex-row-reverse' : ''}`}
      >
        {label}
        <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 12 16" aria-hidden="true">
          <path d="M6 1 10.5 6h-9z" className={activa && orden.dir === 'asc' ? 'fill-current' : 'fill-current opacity-25 group-hover:opacity-50'} />
          <path d="M6 15 1.5 10h9z" className={activa && orden.dir === 'desc' ? 'fill-current' : 'fill-current opacity-25 group-hover:opacity-50'} />
        </svg>
      </button>
    </th>
  );
}
