import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { DateRangePicker, createStaticRanges } from 'react-date-range';
import 'react-date-range/dist/styles.css';
import 'react-date-range/dist/theme/default.css';
import { es } from 'date-fns/locale';
import { addDays, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import SkeletonTable from './SkeletonTable';
import ToastContainer, { addToast } from './Toast';
import ReciboModal from './ReciboModal';
import ReciboPrintModal from './ReciboPrintModal';
import RecibosExportModal from './RecibosExportModal';

interface Recibo {
  id: number;
  recibo: string;
  cod_cliente: string;
  name_cliente: string;
  fecha_recibo: string;
  ruta: string;
  order_total: string;
  order_list: string;
  comment: string | null;
  status: string;
}

interface ReciboResponse {
  data: Recibo[];
  page: number;
  totalPages: number;
  total: number;
}

export default function RecibosTable() {
  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const fmt = (d: Date) => {
    const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const [data, setData] = useState<Recibo[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [, setTotal] = useState(0);
  const [fechaDesde, setFechaDesde] = useState(fmt(firstOfMonth));
  const [fechaHasta, setFechaHasta] = useState(fmt(today));
  const [showPicker, setShowPicker] = useState(false);
  const [applied, setApplied] = useState(1);
  const [revisarRecibo, setRevisarRecibo] = useState<Recibo | null>(null);
  const [imprimirData, setImprimirData] = useState<Recibo[] | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [vendedores, setVendedores] = useState<{ VENDEDOR: string; NOMBRE: string }[]>([]);
  const [vendedorSel, setVendedorSel] = useState('');
  const [buscar, setBuscar] = useState('');
  const [detallesOpen, setDetallesOpen] = useState<Set<number>>(new Set());
  const pickerRef = useRef<HTMLDivElement>(null);

  const fechaDesdeRef = useRef(fechaDesde);
  const fechaHastaRef = useRef(fechaHasta);
  const vendedorRef = useRef(vendedorSel);
  const buscarRef = useRef(buscar);
  const pageRef = useRef(page);
  fechaDesdeRef.current = fechaDesde;
  fechaHastaRef.current = fechaHasta;
  vendedorRef.current = vendedorSel;
  buscarRef.current = buscar;
  pageRef.current = page;

  const [selectionRange, setSelectionRange] = useState({
    startDate: firstOfMonth,
    endDate: today,
    key: 'selection',
  });

  const staticRanges = useMemo(() => createStaticRanges([
    {
      label: 'Hoy',
      range: () => ({ startDate: new Date(), endDate: new Date() }),
    },
    {
      label: 'Últm. 7 Días',
      range: () => ({ startDate: addDays(new Date(), -6), endDate: new Date() }),
    },
    {
      label: 'Últm. 30 Días',
      range: () => ({ startDate: addDays(new Date(), -29), endDate: new Date() }),
    },
    {
      label: 'Este Mes',
      range: () => ({ startDate: startOfMonth(new Date()), endDate: new Date() }),
    },
    {
      label: 'Mes Anterior',
      range: () => ({
        startDate: startOfMonth(subMonths(new Date(), 1)),
        endDate: endOfMonth(subMonths(new Date(), 1)),
      }),
    },
  ]), []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const fd = fechaDesdeRef.current;
      const fh = fechaHastaRef.current;
      const v = vendedorRef.current;
      const b = buscarRef.current;
      const p = pageRef.current;

      const params = new URLSearchParams();
      params.set('page', String(p));
      if (fd) params.set('fecha_desde', fd);
      if (fh) params.set('fecha_hasta', fh);
      if (v) params.set('vendedor', v);
      if (b) params.set('buscar', b);

      const res = await fetch(`/api/recibos?${params.toString()}`);
      if (!res.ok) throw new Error('Error al cargar datos');
      const json: ReciboResponse = await res.json();
      setData(json.data);
      setPage(json.page);
      setTotalPages(json.totalPages);
      setTotal(json.total);
    } catch { addToast('Error al cargar recibos', 'error'); }
    finally { setLoading(false); }
  }, [applied]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    fetch('/api/vendedores').then(r => r.ok ? r.json() : { vendedores: [] }).then(j => setVendedores(j.vendedores ?? [])).catch(() => {});
  }, []);

  const lastSigRef = useRef('');
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const check = await fetch('/api/recibos/check');
        if (!check.ok) return;
        const { maxId, total } = await check.json();
        const sig = `${maxId}-${total}`;
        if (sig === lastSigRef.current) return;
        lastSigRef.current = sig;
        const fd = fechaDesdeRef.current;
        const fh = fechaHastaRef.current;
        const v = vendedorRef.current;
        const b = buscarRef.current;
        const p = pageRef.current;
        const params = new URLSearchParams();
        params.set('page', String(p));
        if (fd) params.set('fecha_desde', fd);
        if (fh) params.set('fecha_hasta', fh);
        if (v) params.set('vendedor', v);
        if (b) params.set('buscar', b);
        const res = await fetch(`/api/recibos?${params.toString()}`);
        if (!res.ok) return;
        const json: ReciboResponse = await res.json();
        setData(json.data);
        setPage(json.page);
        setTotalPages(json.totalPages);
        setTotal(json.total);
      } catch { /* ignore */ }
    }, 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setShowPicker(false);
    }
    if (showPicker) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showPicker]);

  function handleRangeChange(rangesByKey: Record<string, { startDate?: Date; endDate?: Date }>) {
    const { startDate, endDate } = rangesByKey.selection;
    if (startDate && endDate) {
      setSelectionRange(prev => ({ ...prev, startDate, endDate }));
      setFechaDesde(fmt(startDate));
      setFechaHasta(fmt(endDate));
    }
  }

  function formatDateRange(): string {
    const d1 = new Date(fechaDesde + 'T00:00:00');
    const d2 = new Date(fechaHasta + 'T00:00:00');
    return d1.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
      + ' - ' + d2.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function handleFilter() { setPage(1); setApplied(n => n + 1); }

  // Abre la vista previa; desde ahí se descarga el Excel
  function exportXLSX() { setShowExport(true); }

  function formatDate(d: string | null | undefined): string {
    if (!d) return '-';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return '-';
    return dt.toLocaleDateString('es-PE', { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  useEffect(() => {
    if (!showPicker) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setShowPicker(false); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showPicker]);

  const detailCols = ['FACTURA', 'VALOR FACTURA', 'VALOR N/C', 'RETENCION', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO', 'TIPO'];
  const detailLabels: Record<string, string> = { RETENCION: 'RETENCIÓN' };

  return (
    <div className="space-y-4">
      <ToastContainer />

      <div className="card flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-[200px] max-w-md flex-1">
          <label htmlFor="recibos-buscar" className="field-label">Buscar</label>
          <div className="relative">
            <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              id="recibos-buscar"
              type="search" value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder="Número de recibo o cliente…"
              className="input pl-10"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="relative" ref={pickerRef}>
            <span id="recibos-rango-label" className="field-label">Rango de fechas</span>
            <button
              type="button"
              aria-labelledby="recibos-rango-label recibos-rango-valor"
              aria-haspopup="dialog"
              aria-expanded={showPicker}
              onClick={() => setShowPicker(!showPicker)}
              className="input num flex w-64 cursor-pointer items-center justify-between gap-2 text-left text-[15px]"
            >
              <span id="recibos-rango-valor" className="truncate">{formatDateRange()}</span>
              <svg className="h-4 w-4 shrink-0 text-royal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
              </svg>
            </button>
            {showPicker && (
              <div className="brand-picker popover absolute left-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_24px_48px_-24px_rgb(9_16_56/0.45)]">
                <DateRangePicker
                  ranges={[selectionRange]}
                  onChange={handleRangeChange}
                  locale={es}
                  months={1}
                  direction="vertical"
                  staticRanges={staticRanges}
                  inputRanges={[]}
                  moveRangeOnFirstSelection={false}
                  rangeColors={['#2b3b9e']}
                  color="#2b3b9e"
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="recibos-vendedor" className="field-label">Vendedor</label>
            <select
              id="recibos-vendedor"
              value={vendedorSel} onChange={(e) => setVendedorSel(e.target.value)}
              className="input w-48"
            >
              <option value="">Todos</option>
              {vendedores.map((v) => <option key={v.VENDEDOR} value={v.VENDEDOR}>{v.VENDEDOR} - {v.NOMBRE}</option>)}
            </select>
          </div>

          <button type="button" onClick={handleFilter} className="btn btn-primary">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M4 5h16l-6 8v6l-4-2v-4L4 5z" strokeLinejoin="round" /></svg>
            Filtrar
          </button>
          <button type="button" onClick={() => setImprimirData(data)} className="btn btn-line">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M6 14h12v8H6v-8z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Imprimir
          </button>
          <button type="button" onClick={exportXLSX} className="btn btn-line">
            <svg className="h-4 w-4 text-success" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Exportar
          </button>
        </div>
      </div>

      {loading ? (
        <SkeletonTable columns={7} rows={10} />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  {['Detalles', 'Núm. recibo', 'Cliente', 'Nombre', 'Fecha', 'Vendedor', 'Total', 'Acciones'].map((h) => (
                    <th key={h} scope="col" className={h === 'Total' ? 'text-right!' : undefined}>
                      {h === 'Detalles' ? <span className="sr-only">{h}</span> : h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.length === 0 ? (
                  <tr><td colSpan={8} className="py-12! text-center text-sm text-ink-soft!">Sin resultados para los filtros seleccionados</td></tr>
                ) : (
                  data.flatMap((r) => {
                    const open = detallesOpen.has(r.id);
                    let items: Record<string, string>[] = [];
                    const parseLine = (line: string) => {
                      const parts = line.replace(/^\[|\]$/g, '').split(';').map(s => s.replace(/^[\[\],\s]+|[\[\],\s]+$/g, ''));
                      return {
                        FACTURA: parts[0] ?? '',
                        'VALOR FACTURA': parts[1] ?? '',
                        'VALOR N/C': parts[2] ?? '',
                        RETENCION: parts[3] ?? '',
                        DESCUENTO: parts[4] ?? '',
                        'VALOR RECIBIDO': parts[5] ?? '',
                        SALDO: parts[6] ?? '',
                        TIPO: ((parts[8] || parts[7]) ?? '').toUpperCase(),
                      } as Record<string, string>;
                    };

                    if (open && r.order_list) {
                      try {
                        const parsed = JSON.parse(r.order_list);
                        const rawItems = Array.isArray(parsed) ? parsed : [parsed];
                        items = rawItems.map((entry: string) => parseLine(String(entry)));
                      } catch {
                        const text = r.order_list;
                        if (text.includes('],[')) {
                          items = text.split('],[').map(parseLine);
                        } else if (text.includes('[') && text.includes(']')) {
                          items = [parseLine(text)];
                        } else if (text.includes(';')) {
                          items = text.split(',').map(parseLine);
                        } else { items = []; }
                      }
                    }
                    const anulado = r.status === '4';
                    return [
                      <tr key={r.id} className={anulado ? 'bg-danger-soft hover:bg-danger-soft!' : undefined}>
                        <td className="w-14 py-1.5!">
                          <button
                            type="button"
                            onClick={() => setDetallesOpen(p => { const n = new Set(p); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })}
                            className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-200 ease-[var(--ease-fluid)] ${open ? 'border-royal bg-royal text-white' : 'border-line bg-paper text-ink-soft hover:border-royal hover:text-royal'}`}
                            aria-expanded={open}
                            aria-label={open ? `Ocultar detalles del recibo ${r.recibo}` : `Ver detalles del recibo ${r.recibo}`}
                            title={open ? 'Ocultar detalles' : 'Ver detalles'}
                          >
                            <svg className={`h-4 w-4 transition-transform duration-200 ease-[var(--ease-fluid)] ${open ? 'rotate-90' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                              <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                          </button>
                        </td>
                        <td className="whitespace-nowrap">
                          <span className="num text-[15px] font-semibold text-navy">{r.recibo}</span>                        </td>
                        <td className="num whitespace-nowrap text-[15px] text-ink-soft!">{r.cod_cliente.replace(/[-\s]+$/g, '')}</td>
                        <td className="max-w-56 truncate" title={r.name_cliente}>{r.name_cliente}</td>
                        <td className="num whitespace-nowrap text-[15px] text-ink-soft!">{formatDate(r.fecha_recibo)}</td>
                        <td className="whitespace-nowrap"><span className="badge badge-royal">{r.ruta}</span></td>
                        <td className="num whitespace-nowrap text-right text-base font-semibold text-navy!">{r.order_total || '0.00'}</td>
                        <td className="whitespace-nowrap py-1.5!">
                          <button type="button" onClick={() => setRevisarRecibo(r)} className="btn btn-royal btn-sm min-h-10" title="Ver recibo y fotos" aria-label={`Ver recibo ${r.recibo} y fotos`}>
                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" strokeLinecap="round" strokeLinejoin="round"/><circle cx="12" cy="13" r="4" strokeLinecap="round" strokeLinejoin="round"/></svg>
                            Fotos
                          </button>
                        </td>
                      </tr>,
                      ...(open && items.length > 0 ? items.map((item, i) => (
                        <tr key={`${r.id}-details-${i}`} className={anulado ? 'bg-danger-soft/60' : 'bg-mist'}>
                          <td colSpan={8} className="border-l-4 border-l-cyan px-6! py-3!">
                            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 lg:grid-cols-8">
                              {detailCols.map((col) => (
                                <div key={col}>
                                  <dt className="eyebrow mb-0.5 text-[10px]!">{detailLabels[col] ?? col}</dt>
                                  <dd className={`text-sm font-semibold text-ink ${col === 'TIPO' ? '' : 'num'}`}>{item[col] || <span className="text-silver">—</span>}</dd>
                                </div>
                              ))}
                            </dl>
                          </td>
                        </tr>
                      )) : []),
                      ...(open && r.comment?.trim() ? [
                        <tr key={`${r.id}-concepto`} className={anulado ? 'bg-danger-soft/60' : 'bg-mist'}>
                          <td colSpan={8} className="border-l-4 border-l-cyan px-6! pt-1! pb-4!">
                            <div className={`rounded-xl border px-4 py-3 ${anulado ? 'border-danger/30 bg-paper' : 'border-line bg-paper'}`}>
                              <p className={`eyebrow mb-1 ${anulado ? 'text-danger!' : 'text-royal!'}`}>En concepto de:</p>
                              <p className={`text-[15px] font-semibold leading-snug ${anulado ? 'text-danger' : 'text-ink'}`}>{r.comment.trim()}</p>
                            </div>
                          </td>
                        </tr>
                      ] : [])
                    ];
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Paginación">
          <span className="text-sm text-ink-soft">
            Página <span className="num font-semibold text-ink">{page}</span> de <span className="num font-semibold text-ink">{totalPages}</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="btn btn-line btn-sm min-h-10">Anterior</button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let p: number;
              if (totalPages <= 5) p = i + 1;
              else if (page <= 3) p = i + 1;
              else if (page >= totalPages - 2) p = totalPages - 4 + i;
              else p = page - 2 + i;
              return (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPage(p)}
                  aria-current={p === page ? 'page' : undefined}
                  aria-label={`Página ${p}`}
                  className={`btn btn-sm num min-h-10 min-w-10 text-[15px] ${p === page ? 'btn-royal' : 'btn-line'}`}
                >{p}</button>
              );
            })}
            <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="btn btn-line btn-sm min-h-10">Siguiente</button>
          </div>
        </nav>
      )}

      {showExport && (
        <RecibosExportModal
          fechaDesde={fechaDesde}
          fechaHasta={fechaHasta}
          vendedor={vendedorSel}
          buscar={buscar}
          onClose={() => setShowExport(false)}
        />
      )}

      {imprimirData && (
        <ReciboPrintModal
          recibos={imprimirData}
          rutaFiltro={vendedorSel}
          vendedorFiltro={vendedores.find(v => v.VENDEDOR === vendedorSel)?.NOMBRE || vendedorSel}
          onClose={() => setImprimirData(null)}
        />
      )}

      {revisarRecibo && (
        <ReciboModal
          recibo={revisarRecibo}
          onClose={() => setRevisarRecibo(null)}
          onSave={async (id, comment) => {
            try {
              const res = await fetch(`/api/recibos/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ comment }),
              });
              if (!res.ok) { addToast('Error al guardar', 'error'); return; }
              addToast('Comentario actualizado', 'success');
              setRevisarRecibo(null);
              setPage(1);
              setApplied(n => n + 1);
            } catch { addToast('Error de conexión', 'error'); }
          }}
        />
      )}
    </div>
  );
}
