import { useState, useEffect, useCallback, useRef } from 'react';
import SkeletonTable from './SkeletonTable';
import Pagination from './Pagination';
import { RangoFechas } from './DatePickers';
import SortableTh, { type Orden } from './SortableTh';
import { usePaginaCache } from '../lib/usePaginaCache';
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
  resumen?: { anulados: number; monto: number };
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
  const [loaded, setLoaded] = useState(false);
  const [orden, setOrden] = useState<Orden>({ col: 'recibo', dir: 'desc' });
  const ordenRef = useRef(orden);
  ordenRef.current = orden;
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [resumen, setResumen] = useState({ anulados: 0, monto: 0 });
  const [fechaDesde, setFechaDesde] = useState(fmt(firstOfMonth));
  const [fechaHasta, setFechaHasta] = useState(fmt(today));
  const [applied, setApplied] = useState(1);
  const [revisarRecibo, setRevisarRecibo] = useState<Recibo | null>(null);
  const [imprimirData, setImprimirData] = useState<Recibo[] | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [preparandoImpresion, setPreparandoImpresion] = useState(false);
  const [vendedores, setVendedores] = useState<{ VENDEDOR: string; NOMBRE: string }[]>([]);
  const [vendedorSel, setVendedorSel] = useState('');
  const [buscar, setBuscar] = useState('');
  const [detallesOpen, setDetallesOpen] = useState<Set<number>>(new Set());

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

  const cache = usePaginaCache<ReciboResponse>();
  const reqRef = useRef(0);
  const appliedPrevRef = useRef(applied);

  // Filtros vigentes desde el último "Filtrar": cambiar de página no debe tomar lo que está escrito sin aplicar
  const leerFiltros = () => ({ fechaDesde: fechaDesdeRef.current, fechaHasta: fechaHastaRef.current, vendedor: vendedorRef.current, buscar: buscarRef.current });
  const filtrosRef = useRef(leerFiltros());

  function urlPagina(p: number) {
    const f = filtrosRef.current;
    const params = new URLSearchParams();
    params.set('page', String(p));
    params.set('orden', ordenRef.current.col);
    params.set('dir', ordenRef.current.dir);
    if (f.fechaDesde) params.set('fecha_desde', f.fechaDesde);
    if (f.fechaHasta) params.set('fecha_hasta', f.fechaHasta);
    if (f.vendedor) params.set('vendedor', f.vendedor);
    if (f.buscar) params.set('buscar', f.buscar);
    return `/api/recibos?${params.toString()}`;
  }

  function aplicar(json: ReciboResponse) {
    setData(json.data);
    setTotalPages(json.totalPages);
    setTotal(json.total);
    setResumen(json.resumen ?? { anulados: 0, monto: 0 });
    setLoaded(true);
  }

  // Como DataTables en modo servidor: la tabla se queda en pantalla mientras llega la página,
  // y la anterior/siguiente se precargan para que el cambio sea instantáneo.
  const fetchData = useCallback(async (silencioso = false) => {
    // "Filtrar" (o un cambio de datos) invalida las páginas guardadas
    if (appliedPrevRef.current !== applied) { cache.limpiar(); filtrosRef.current = leerFiltros(); appliedPrevRef.current = applied; }
    const p = pageRef.current;
    const url = urlPagina(p);
    const id = ++reqRef.current;

    const guardado = cache.leer(url);
    if (guardado) {
      aplicar(guardado);
      setLoading(false);
    } else {
      if (!silencioso) setLoading(true);
      try {
        const json = await cache.obtener(url);
        if (id !== reqRef.current) return;
        aplicar(json);
      } catch {
        if (id === reqRef.current) addToast('Error al cargar recibos', 'error');
        return;
      } finally {
        if (id === reqRef.current) setLoading(false);
      }
    }

    const tp = cache.leer(url)?.totalPages ?? 0;
    for (const n of [p + 1, p - 1]) if (n >= 1 && n <= tp) cache.precargar(urlPagina(n));
  }, [applied, page, orden]);

  useEffect(() => { fetchData(); }, [fetchData]);
  const fetchRef = useRef(fetchData);
  fetchRef.current = fetchData;

  useEffect(() => {
    fetch('/api/vendedores').then(r => r.ok ? r.json() : { vendedores: [] }).then(j => setVendedores(j.vendedores ?? [])).catch(() => {});
  }, []);

  // Si hay recibos nuevos, se descarta la caché y se recarga la página actual sin atenuar la tabla
  const lastSigRef = useRef('');
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const check = await fetch('/api/recibos/check');
        if (!check.ok) return;
        const { maxId, total } = await check.json();
        const sig = `${maxId}-${total}`;
        if (sig === lastSigRef.current) return;
        const primera = lastSigRef.current === '';
        lastSigRef.current = sig;
        if (primera) return;
        cache.limpiar();
        fetchRef.current(true);
      } catch { /* ignore */ }
    }, 30000);
    return () => clearInterval(id);
  }, []);

  function handleFilter() { setPage(1); setApplied(n => n + 1); }

  // Cambiar de página vuelve a consultar (fetchData depende de page); la tabla no se desmonta
  // Ordenar aplica de inmediato sobre todos los registros y vuelve a la primera página
  function ordenar(o: Orden) {
    setOrden(o);
    setPage(1);
  }

  function irAPagina(p: number) {
    setPage(p);
  }

  // El reporte (vista y PDF) incluye todos los recibos del filtro aplicado, no solo la página visible
  async function imprimir() {
    setPreparandoImpresion(true);
    try {
      const f = filtrosRef.current;
      const params = new URLSearchParams({ all: '1' });
      if (f.fechaDesde) params.set('fecha_desde', f.fechaDesde);
      if (f.fechaHasta) params.set('fecha_hasta', f.fechaHasta);
      if (f.vendedor) params.set('vendedor', f.vendedor);
      if (f.buscar) params.set('buscar', f.buscar);
      const res = await fetch(`/api/recibos?${params.toString()}`);
      if (!res.ok) throw new Error('Error al cargar recibos');
      const json: { data: Recibo[]; truncado?: boolean; limite?: number } = await res.json();
      if (json.truncado) {
        addToast(`El reporte incluye solo los primeros ${(json.limite ?? 10000).toLocaleString('es-NI')} recibos. Acota el rango de fechas para verlos todos.`, 'error');
      }
      setImprimirData(json.data);
    } catch {
      addToast('No se pudo preparar el reporte', 'error');
    } finally {
      setPreparandoImpresion(false);
    }
  }

  // Abre la vista previa; desde ahí se descarga el Excel
  function exportXLSX() { setShowExport(true); }

  function formatDate(d: string | null | undefined): string {
    if (!d) return '-';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return '-';
    return dt.toLocaleDateString('es-PE', { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  const detailCols = ['FACTURA', 'VALOR FACTURA', 'VALOR N/C', 'RETENCION', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO', 'TIPO'];
  const detailLabels: Record<string, string> = { RETENCION: 'RETENCIÓN' };

  return (
    <div className="space-y-4">
      <ToastContainer />

      <div className="card flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-[240px] flex-1">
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
          <RangoFechas
            idPrefix="recibos-fecha"
            desde={fechaDesde}
            hasta={fechaHasta}
            onChange={({ desde, hasta }) => { setFechaDesde(desde); setFechaHasta(hasta); }}
          />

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
          <button type="button" onClick={imprimir} disabled={preparandoImpresion} aria-busy={preparandoImpresion} className="btn btn-line">
            {preparandoImpresion ? <span className="spinner h-4! w-4! border-2!" aria-hidden="true" /> : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M6 14h12v8H6v-8z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            )}
            Imprimir
          </button>
          <button type="button" onClick={exportXLSX} className="btn btn-line">
            <svg className="h-4 w-4 text-success" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Exportar
          </button>
        </div>
      </div>

      {/* Indicadores del filtro aplicado (todas las páginas, no solo la visible) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-live="polite">
        <div className="card flex items-center gap-3 px-4 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mist text-royal" aria-hidden="true">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" strokeLinejoin="round" /><path d="M9 8h6M9 12h6" strokeLinecap="round" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-soft">Recibos encontrados</p>
            {loaded ? (
              <p className="num text-xl font-bold leading-tight text-navy">
                {total.toLocaleString('es-NI')}
                {resumen.anulados > 0 && (
                  <span className="ml-2 text-xs font-semibold text-danger">{resumen.anulados.toLocaleString('es-NI')} {resumen.anulados === 1 ? 'anulado' : 'anulados'}</span>
                )}
              </p>
            ) : <div className="skeleton mt-1 h-6 w-20" />}
          </div>
        </div>
        <div className="card flex items-center gap-3 px-4 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success-soft text-success" aria-hidden="true">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9.5v5M18 9.5v5" strokeLinecap="round" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-soft">
              Total recibido{resumen.anulados > 0 && <span className="font-normal"> · sin anulados</span>}
            </p>
            {loaded ? (
              <p className="num text-xl font-bold leading-tight text-navy">
                C$ {resumen.monto.toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            ) : <div className="skeleton mt-1 h-6 w-32" />}
          </div>
        </div>
      </div>

      {!loaded ? (
        <SkeletonTable columns={7} rows={10} />
      ) : (
        <div className="card relative overflow-hidden" aria-busy={loading}>
          {loading && (
            <div className="pointer-events-none absolute inset-x-0 top-12 z-10 flex justify-center" role="status">
              <span className="popover inline-flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink shadow-[0_12px_28px_-16px_rgb(9_16_56/0.5)]">
                <span className="spinner h-4! w-4! border-2!" aria-hidden="true" /> Procesando…
              </span>
            </div>
          )}
          <div className={`overflow-x-auto transition-opacity duration-150 ${loading ? 'opacity-50' : ''}`}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">Detalles</span></th>
                  {([
                    ['Núm. recibo', 'recibo'], ['Cliente', 'cliente'], ['Nombre', 'nombre'],
                    ['Fecha', 'fecha'], ['Vendedor', 'vendedor'], ['Total', 'total'],
                  ] as const).map(([h, col]) => (
                    <SortableTh key={col} label={h} col={col} orden={orden} onOrdenar={ordenar} align={col === 'total' ? 'right' : 'left'} />
                  ))}
                  <th scope="col">Acciones</th>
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
                          <button type="button" onClick={() => setRevisarRecibo(r)} className="btn btn-royal btn-icon" title="Ver recibo y adjuntos" aria-label={`Ver recibo ${r.recibo} y adjuntos`}>
                            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" strokeLinecap="round" strokeLinejoin="round"/></svg>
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
                    ];
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} total={total} pageSize={20} onChange={irAPagina} />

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
          rutaFiltro={filtrosRef.current.vendedor}
          vendedorFiltro={vendedores.find(v => v.VENDEDOR === filtrosRef.current.vendedor)?.NOMBRE || filtrosRef.current.vendedor}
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
