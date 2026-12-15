interface Props {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  /** Mostrar aunque haya una sola página */
  siempre?: boolean;
  /** Sustantivo tras el total ("solicitudes") */
  unidad?: string;
  /** Anterior/Siguiente como flechas compactas */
  flechas?: boolean;
  className?: string;
}

/** Números visibles: primera, última y una ventana de ±1 alrededor de la actual, con "…" en los saltos. */
function paginas(page: number, totalPages: number): (number | '…')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const desde = Math.max(2, Math.min(page - 1, totalPages - 4));
  const hasta = Math.min(totalPages - 1, Math.max(page + 1, 5));
  const out: (number | '…')[] = [1];
  if (desde > 2) out.push('…');
  for (let p = desde; p <= hasta; p++) out.push(p);
  if (hasta < totalPages - 1) out.push('…');
  out.push(totalPages);
  return out;
}

export default function Pagination({ page, totalPages, total, pageSize, onChange, siempre, unidad, flechas, className = 'mt-4' }: Props) {
  if (totalPages <= 1 && !(siempre && total > 0)) return null;

  const ir = (p: number) => {
    const destino = Math.min(totalPages, Math.max(1, p));
    if (destino !== page) onChange(destino);
  };
  const desde = (page - 1) * pageSize + 1;
  const hasta = Math.min(page * pageSize, total);

  return (
    <nav className={`${className} flex flex-wrap items-center justify-between gap-3`} aria-label="Paginación">
      <span className="text-sm text-ink-soft">
        Mostrando <span className="num font-semibold text-ink">{desde.toLocaleString('es-NI')}</span>–<span className="num font-semibold text-ink">{hasta.toLocaleString('es-NI')}</span> de{' '}
        <span className="num font-semibold text-ink">{total.toLocaleString('es-NI')}</span>{unidad ? ` ${unidad}` : ''}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => ir(page - 1)} disabled={page <= 1} className={`btn btn-line btn-sm min-h-10! ${flechas ? 'min-w-10 px-0!' : ''}`} aria-label="Página anterior">
          {flechas ? <span aria-hidden="true">‹</span> : 'Anterior'}
        </button>
        {paginas(page, totalPages).map((p, i) =>
          p === '…' ? (
            <span key={`e${i}`} className="px-1 text-ink-soft" aria-hidden="true">…</span>
          ) : (
            <button
              type="button"
              key={p}
              onClick={() => ir(p)}
              aria-label={`Página ${p}`}
              aria-current={p === page ? 'page' : undefined}
              className={`btn btn-sm num min-h-10! min-w-10 text-[15px] ${p === page ? 'btn-royal' : 'btn-line'}`}
            >
              {p}
            </button>
          )
        )}
        <button type="button" onClick={() => ir(page + 1)} disabled={page >= totalPages} className={`btn btn-line btn-sm min-h-10! ${flechas ? 'min-w-10 px-0!' : ''}`} aria-label="Página siguiente">
          {flechas ? <span aria-hidden="true">›</span> : 'Siguiente'}
        </button>
      </div>
    </nav>
  );
}
