import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { parseItems } from './ReciboPrintModal';
import { addToast } from './Toast';

interface ReciboRaw {
  id: number;
  recibo: string;
  cod_cliente: string;
  fecha_recibo: string;
  ruta: string;
  order_list: string | null;
}

interface Props {
  fechaDesde: string;
  fechaHasta: string;
  vendedor: string;
  buscar: string;
  onClose: () => void;
}

// Una fila por factura: mismo formato que la exportación de SAC
interface FilaExport {
  ruta: string;
  recibo: string;
  valorRecibo: number;
  fecha: string;
  cliente: string;
  factura: string;
  valorFactura: number;
  nc: number;
  retencion: number;
  descuento: number;
  recibido: number;
}

const COLUMNAS: { key: keyof FilaExport; label: string; money?: boolean }[] = [
  { key: 'ruta', label: 'RUTA' },
  { key: 'recibo', label: 'RECIBO' },
  { key: 'valorRecibo', label: 'VALOR REC. C$', money: true },
  { key: 'fecha', label: 'FECHA' },
  { key: 'cliente', label: 'CLIENTE' },
  { key: 'factura', label: 'FACT.' },
  { key: 'valorFactura', label: 'VALOR FACT. C$', money: true },
  { key: 'nc', label: 'N/C', money: true },
  { key: 'retencion', label: 'RETENCION', money: true },
  { key: 'descuento', label: 'DESCUENTO', money: true },
  { key: 'recibido', label: 'RECIBO', money: true },
];

const POR_PAGINA = 12;

const fmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (v: string | undefined) => {
  const n = parseFloat(v ?? '');
  return isNaN(n) ? 0 : n;
};

export function construirFilas(recibos: ReciboRaw[]): FilaExport[] {
  const filas: FilaExport[] = [];
  for (const r of recibos) {
    const items = r.order_list ? parseItems(r.order_list) : [];
    if (items.length === 0) continue;
    const valorRecibo = Math.round(items.reduce((s, i) => s + num(i['VALOR RECIBIDO']), 0) * 100) / 100;
    // Número de recibo como en SAC: dígitos de la ruta + número (F08 + 24556 → 0824556)
    const recibo = `${r.ruta.replace(/\D/g, '')}${r.recibo}`;
    const cliente = r.cod_cliente.replace(/[-\s]+$/g, '');
    for (const i of items) {
      filas.push({
        ruta: r.ruta,
        recibo,
        valorRecibo,
        fecha: r.fecha_recibo,
        cliente,
        factura: i.FACTURA,
        valorFactura: num(i['VALOR FACTURA']),
        nc: num(i['VALOR N/C']),
        retencion: num(i.RETENCION),
        descuento: num(i.DESCUENTO),
        recibido: num(i['VALOR RECIBIDO']),
      });
    }
  }
  return filas;
}

export default function RecibosExportModal({ fechaDesde, fechaHasta, vendedor, buscar, onClose }: Props) {
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [filas, setFilas] = useState<FilaExport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({ all: '1' });
    if (fechaDesde) params.set('fecha_desde', fechaDesde);
    if (fechaHasta) params.set('fecha_hasta', fechaHasta);
    if (vendedor) params.set('vendedor', vendedor);
    if (buscar) params.set('buscar', buscar);
    let vivo = true;
    fetch(`/api/recibos?${params.toString()}`)
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((json: { data: ReciboRaw[] }) => { if (vivo) setFilas(construirFilas(json.data)); })
      .catch(() => { if (vivo) setError('No se pudieron cargar los recibos.'); })
      .finally(() => { if (vivo) setLoading(false); });
    return () => { vivo = false; };
  }, [fechaDesde, fechaHasta, vendedor, buscar]);

  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtradas = useMemo(() => {
    const q = texto.trim().toLowerCase();
    if (!q) return filas;
    return filas.filter((f) =>
      COLUMNAS.some(({ key, money }) => {
        const v = f[key];
        const s = money ? fmt.format(v as number) : String(v);
        return s.toLowerCase().includes(q);
      })
    );
  }, [filas, texto]);

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const inicio = (paginaActual - 1) * POR_PAGINA;
  const visibles = filtradas.slice(inicio, inicio + POR_PAGINA);

  async function exportar() {
    setExportando(true);
    try {
      const mod: any = await import('xlsx');
      // Según cómo lo empaquete Vite, las funciones vienen con nombre o bajo `default`
      const XLSX: typeof import('xlsx') = mod.utils ? mod : mod.default;
      const aoa: (string | number)[][] = [
        COLUMNAS.map((c) => c.label),
        ...filtradas.map((f) => COLUMNAS.map((c) => f[c.key])),
      ];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      // Montos con dos decimales y separador de miles
      const rango = XLSX.utils.decode_range(ws['!ref'] ?? 'A1');
      COLUMNAS.forEach((c, ci) => {
        if (!c.money) return;
        for (let r = 1; r <= rango.e.r; r++) {
          const cell = ws[XLSX.utils.encode_cell({ r, c: ci })];
          if (cell) cell.z = '#,##0.00';
        }
      });
      ws['!cols'] = COLUMNAS.map((c) => ({ wch: Math.max(c.label.length + 2, c.money ? 14 : 10) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Recibos');
      const data = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Recibos ${fechaDesde} - ${fechaHasta}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      addToast(`Excel descargado (${filtradas.length} registros)`, 'success');
    } catch (err) {
      console.error('Error al exportar a Excel:', err);
      addToast('No se pudo generar el Excel. Intenta de nuevo.', 'error');
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="modal-backdrop flex items-center justify-center p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="sheet flex max-h-[92vh] w-full max-w-6xl flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <h2 id={titleId} className="font-display text-lg font-extrabold tracking-tight text-navy sm:text-xl">
            PERIODO : <span className="num text-[22px] text-royal">{fechaDesde} - {fechaHasta}</span>
          </h2>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Cerrar">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" /></svg>
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-3 px-5 pt-4 sm:px-6">
          <div className="relative min-w-[220px] flex-1">
            <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" strokeLinecap="round" /></svg>
            <input
              ref={searchRef}
              type="search"
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setPagina(1); }}
              placeholder="Buscar…"
              aria-label="Buscar en la vista previa"
              className="input pl-10!"
            />
          </div>
          <button type="button" onClick={exportar} disabled={loading || exportando || filtradas.length === 0} className="btn btn-success min-w-40">
            {exportando ? <span className="spinner border-white/40! border-t-white!" aria-hidden="true" /> : (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            )}
            Exportar
          </button>
        </div>

        <div className="mx-5 mt-4 min-h-0 flex-1 overflow-auto rounded-2xl border border-line sm:mx-6">
          {loading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-ink-soft" role="status">
              <span className="spinner" aria-hidden="true" /> Cargando recibos…
            </div>
          ) : error ? (
            <p role="alert" className="py-16 text-center text-sm font-semibold text-danger">{error}</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  {COLUMNAS.map((c) => (
                    <th key={c.label + c.key} scope="col" className={c.money ? 'text-right!' : 'text-center!'}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibles.length === 0 ? (
                  <tr><td colSpan={COLUMNAS.length} className="py-10! text-center text-ink-soft">Sin registros para mostrar</td></tr>
                ) : visibles.map((f, i) => (
                  <tr key={`${f.recibo}-${f.factura}-${inicio + i}`} className={(inicio + i) % 2 === 0 ? 'bg-mist/70' : undefined}>
                    {COLUMNAS.map((c) => (
                      <td key={c.key} className={`num whitespace-nowrap text-[15px] ${c.money ? 'text-right' : 'text-center'}`}>
                        {c.money ? fmt.format(f[c.key] as number) : f[c.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 px-5 pt-3 pb-6 sm:px-6">
          <p className="text-sm text-ink-soft" aria-live="polite">
            {filtradas.length === 0
              ? 'Sin registros'
              : <>Mostrando <span className="num font-semibold text-ink">{inicio + 1}</span> a <span className="num font-semibold text-ink">{inicio + visibles.length}</span> de <span className="num font-semibold text-ink">{filtradas.length}</span> registros{texto.trim() && filtradas.length !== filas.length ? <> (filtrados de <span className="num">{filas.length}</span>)</> : null}</>}
          </p>
          {totalPaginas > 1 && (
            <nav className="flex items-center gap-1.5" aria-label="Paginación de la vista previa">
              <button type="button" className="btn btn-line btn-sm min-h-10" disabled={paginaActual === 1} onClick={() => setPagina(paginaActual - 1)}>Anterior</button>
              {Array.from({ length: totalPaginas }, (_, i) => i + 1)
                .filter((n) => n === 1 || n === totalPaginas || Math.abs(n - paginaActual) <= 1)
                .map((n, idx, arr) => (
                  <span key={n} className="flex items-center gap-1.5">
                    {idx > 0 && n - arr[idx - 1] > 1 && <span className="px-1 text-ink-soft" aria-hidden="true">…</span>}
                    <button
                      type="button"
                      onClick={() => setPagina(n)}
                      aria-current={n === paginaActual ? 'page' : undefined}
                      className={`btn btn-sm min-h-10 min-w-10 ${n === paginaActual ? 'btn-royal' : 'btn-line'}`}
                    >
                      <span className="num text-[15px]">{n}</span>
                    </button>
                  </span>
                ))}
              <button type="button" className="btn btn-line btn-sm min-h-10" disabled={paginaActual === totalPaginas} onClick={() => setPagina(paginaActual + 1)}>Siguiente</button>
            </nav>
          )}
        </footer>
      </div>
    </div>
  );
}
