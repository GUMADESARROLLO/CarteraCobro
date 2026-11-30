interface SkeletonTableProps {
  columns: number;
  rows?: number;
}

export default function SkeletonTable({ columns, rows = 8 }: SkeletonTableProps) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Cargando datos…</span>
      <div className="mb-4 flex flex-wrap gap-3" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton h-11 w-40 rounded-xl" />
        ))}
      </div>
      <div className="card overflow-hidden" aria-hidden="true">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {Array.from({ length: columns }).map((_, i) => (
                  <th key={i}>
                    <div className="skeleton h-3 w-20" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }).map((_, r) => (
                <tr key={r}>
                  {Array.from({ length: columns }).map((_, c) => (
                    <td key={c}>
                      <div className="skeleton h-4" style={{ width: `${60 + ((r + c) % 4) * 10}%` }} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
