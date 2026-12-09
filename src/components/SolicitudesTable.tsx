import { useState, useEffect, useCallback, useRef } from 'react';
import { DateRangePicker, createStaticRanges } from 'react-date-range';
import 'react-date-range/dist/styles.css';
import 'react-date-range/dist/theme/default.css';
import { es } from 'date-fns/locale';
import { addDays, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import Swal from 'sweetalert2';
import SkeletonTable from './SkeletonTable';
import Pagination from './Pagination';
import SortableTh, { type Orden } from './SortableTh';
import { usePaginaCache, HttpError } from '../lib/usePaginaCache';
import ToastContainer, { addToast } from './Toast';
import SolicitudModal from './SolicitudModal';

interface Solicitud {
  id: number;
  codigo: string;
  ruta: string;
  cliente: string;
  cod_cliente: string;
  monto: number;
  fecha: string;
  estado: string;
  motivo: string | null;
  resolucion: string | null;
  saldo_actual: number;
  limite_actual: number;
  disponible_actual: number;
}

interface SolicitudResponse {
  data: Solicitud[];
  page: number;
  totalPages: number;
  total: number;
}

const ESTADOS = ['', 'Pendiente', 'Aprobado', 'Rechazado'];
const ESTADO_LABELS: Record<string, string> = {
  '': 'Todos',
  'Pendiente': 'Pendiente',
  'Aprobado': 'Aprobado',
  'Rechazado': 'Rechazado',
};

const ESTADO_BADGE: Record<string, string> = {
  Pendiente: 'badge-pending',
  Aprobado: 'badge-ok',
  Rechazado: 'badge-bad',
};

export default function SolicitudesTable() {
  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const [data, setData] = useState<Solicitud[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [orden, setOrden] = useState<Orden>({ col: 'fecha', dir: 'desc' });
  const ordenRef = useRef(orden);
  ordenRef.current = orden;
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [estado, setEstado] = useState('');
  const [buscar, setBuscar] = useState('');
  const [fechaDesde, setFechaDesde] = useState(fmt(firstOfMonth));
  const [fechaHasta, setFechaHasta] = useState(fmt(today));
  const [showPicker, setShowPicker] = useState(false);
  const [applied, setApplied] = useState(1);
  const [revisarSolicitud, setRevisarSolicitud] = useState<Solicitud | null>(null);
  const [vendedores, setVendedores] = useState<{ VENDEDOR: string; NOMBRE: string }[]>([]);
  const [vendedorSel, setVendedorSel] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);

  const estadoRef = useRef(estado);
  const buscarRef = useRef(buscar);
  const fechaDesdeRef = useRef(fechaDesde);
  const fechaHastaRef = useRef(fechaHasta);
  const vendedorRef = useRef(vendedorSel);
  estadoRef.current = estado;
  buscarRef.current = buscar;
  fechaDesdeRef.current = fechaDesde;
  fechaHastaRef.current = fechaHasta;
  vendedorRef.current = vendedorSel;

  const [selectionRange, setSelectionRange] = useState({
    startDate: firstOfMonth,
    endDate: today,
    key: 'selection',
  });

  const staticRanges = createStaticRanges([
    {
      label: 'Hoy',
      range: () => ({ startDate: new Date(), endDate: new Date() }),
    },
    {
      label: 'Últimos 7 días',
      range: () => ({ startDate: addDays(new Date(), -6), endDate: new Date() }),
    },
    {
      label: 'Últimos 30 días',
      range: () => ({ startDate: addDays(new Date(), -29), endDate: new Date() }),
    },
    {
      label: 'Este mes',
      range: () => ({ startDate: startOfMonth(new Date()), endDate: new Date() }),
    },
    {
      label: 'Mes anterior',
      range: () => ({
        startDate: startOfMonth(subMonths(new Date(), 1)),
        endDate: endOfMonth(subMonths(new Date(), 1)),
      }),
    },
  ]);

  const pageRef = useRef(page);
  pageRef.current = page;

  const cache = usePaginaCache<SolicitudResponse>();
  const reqRef = useRef(0);
  const appliedPrevRef = useRef(applied);

  // Filtros vigentes desde el último "Filtrar": cambiar de página no debe tomar lo que está escrito sin aplicar
  const leerFiltros = () => ({ estado: estadoRef.current, buscar: buscarRef.current, fechaDesde: fechaDesdeRef.current, fechaHasta: fechaHastaRef.current, vendedor: vendedorRef.current });
  const filtrosRef = useRef(leerFiltros());

  function urlPagina(p: number) {
    const f = filtrosRef.current;
    const params = new URLSearchParams();
    params.set('page', String(p));
    params.set('orden', ordenRef.current.col);
    params.set('dir', ordenRef.current.dir);
    if (f.estado) params.set('estado', f.estado);
    if (f.buscar) params.set('buscar', f.buscar);
    if (f.fechaDesde) params.set('fecha_desde', f.fechaDesde);
    if (f.fechaHasta) params.set('fecha_hasta', f.fechaHasta);
    if (f.vendedor) params.set('vendedor', f.vendedor);
    return `/api/solicitudes?${params.toString()}`;
  }

  function aplicar(json: SolicitudResponse) {
    setData(json.data);
    setTotalPages(json.totalPages);
    setTotal(json.total);
    setLoaded(true);
  }

  // Como DataTables en modo servidor: la tabla se queda en pantalla mientras llega la página,
  // y la anterior/siguiente se precargan para que el cambio sea instantáneo.
  const fetchData = useCallback(async (silencioso = false) => {
    // "Filtrar", aprobar o rechazar invalidan las páginas guardadas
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
      } catch (err) {
        if (id !== reqRef.current) return;
        if (err instanceof HttpError && err.status === 403) addToast('No tiene permisos para ver solicitudes', 'error');
        else addToast('Error al cargar solicitudes', 'error');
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

  // Si hay solicitudes nuevas, se descarta la caché y se recarga la página actual sin atenuar la tabla
  const lastSigRef = useRef('');
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const check = await fetch('/api/solicitudes/check');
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

  useEffect(() => {
    fetch('/api/vendedores')
      .then(r => r.ok ? r.json() : { vendedores: [] })
      .then(j => setVendedores(j.vendedores ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPicker(false);
      }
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
    if (!fechaDesde || !fechaHasta) return 'Seleccionar rango…';
    const d1 = new Date(fechaDesde + 'T00:00:00');
    const d2 = new Date(fechaHasta + 'T00:00:00');
    return d1.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
      + ' - '
      + d2.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function handleFilter() {
    setPage(1);
    setApplied(n => n + 1);
  }

  // Cambiar de página vuelve a consultar (fetchData depende de page); la tabla no se desmonta
  // Ordenar aplica de inmediato sobre todos los registros y vuelve a la primera página
  function ordenar(o: Orden) {
    setOrden(o);
    setPage(1);
  }

  function irAPagina(p: number) {
    setPage(p);
  }

  async function exportCSV() {
    try {
      const params = new URLSearchParams();
      if (estado) params.set('estado', estado);
      if (buscar) params.set('buscar', buscar);
      if (fechaDesde) params.set('fecha_desde', fechaDesde);
      if (fechaHasta) params.set('fecha_hasta', fechaHasta);
      if (vendedorSel) params.set('vendedor', vendedorSel);

      const res = await fetch(`/api/solicitudes?export=csv&${params.toString()}`);
      if (!res.ok) throw new Error('Error al exportar');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'solicitudes.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      addToast('Exportado correctamente', 'success');
    } catch {
      addToast('Error al exportar', 'error');
    }
  }

  async function confirmAction(id: number, nuevoEstado: 'Aprobado' | 'Rechazado'): Promise<boolean> {
    const result = await Swal.fire({
      title: nuevoEstado === 'Aprobado' ? 'Aprobar solicitud' : 'Rechazar solicitud',
      icon: nuevoEstado === 'Aprobado' ? 'success' : 'warning',
      input: 'textarea',
      inputPlaceholder: nuevoEstado === 'Aprobado' ? 'Motivo (opcional)' : 'Motivo del rechazo',
      showCancelButton: true,
      confirmButtonText: nuevoEstado === 'Aprobado' ? 'Sí, aprobar' : 'Sí, rechazar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: nuevoEstado === 'Aprobado' ? 'var(--band-bg)' : 'var(--btn-danger-bg)',
      cancelButtonColor: '#4a5878',
      showLoaderOnConfirm: true,
      allowOutsideClick: false,
      preConfirm: async (inputValue) => {
        if (nuevoEstado === 'Rechazado' && !inputValue?.trim()) {
          Swal.showValidationMessage('Debe ingresar un motivo para rechazar');
          return false;
        }
        try {
          const res = await fetch(`/api/solicitudes/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: nuevoEstado, resolucion: inputValue?.trim() || null }),
          });
          if (!res.ok) {
            const err = await res.json();
            Swal.showValidationMessage(err.error || 'Error al actualizar');
            return false;
          }
          return true;
        } catch {
          Swal.showValidationMessage('Error de conexión');
          return false;
        }
      },
    });

    if (!result.isConfirmed) return false;

    addToast(`Solicitud ${nuevoEstado.toLowerCase()} exitosamente`, 'success');
    setPage(1);
    setApplied(n => n + 1);
    return true;
  }

  function formatMoney(n: number): string {
    return n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDate(d: string): string {
    return new Date(d).toLocaleDateString('es-PE', {
      year: 'numeric', month: '2-digit', day: '2-digit',
    });
  }

  return (
    <div>
      <ToastContainer />

      <div className="card mb-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[240px] flex-1">
            <label htmlFor="sol-buscar" className="field-label">Buscar</label>
            <div className="relative">
              <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                id="sol-buscar"
                type="search"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
                placeholder="Código de solicitud o cliente…"
                className="input pl-10"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="relative" ref={pickerRef}>
              <label htmlFor="sol-rango" className="field-label">Rango de fechas</label>
              <input
                id="sol-rango"
                type="text"
                readOnly
                value={formatDateRange()}
                onClick={() => setShowPicker(!showPicker)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowPicker(!showPicker); }
                  if (e.key === 'Escape') setShowPicker(false);
                }}
                aria-haspopup="dialog"
                aria-expanded={showPicker}
                className="input num w-64 cursor-pointer"
              />
              {showPicker && (
                <div
                  className="brand-picker popover absolute left-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_24px_48px_-24px_rgb(9_16_56/0.45)]"
                  onKeyDown={(e) => { if (e.key === 'Escape') setShowPicker(false); }}
                >
                  <DateRangePicker
                    ranges={[selectionRange]}
                    onChange={handleRangeChange}
                    locale={es}
                    months={1}
                    direction="vertical"
                    staticRanges={staticRanges}
                    inputRanges={[]}
                    moveRangeOnFirstSelection={false}
                    rangeColors={['var(--picker-range)']}
                    color="var(--picker-range)"
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="sol-estado" className="field-label">Estado</label>
              <select
                id="sol-estado"
                value={estado}
                onChange={(e) => { setEstado(e.target.value); }}
                className="input w-36"
              >
                {ESTADOS.map((s) => (
                  <option key={s} value={s}>{ESTADO_LABELS[s]}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sol-vendedor" className="field-label">Vendedor</label>
              <select
                id="sol-vendedor"
                value={vendedorSel}
                onChange={(e) => { setVendedorSel(e.target.value); }}
                className="input w-48"
              >
                <option value="">Todos</option>
                {vendedores.map((v) => (
                  <option key={v.VENDEDOR} value={v.VENDEDOR}>{v.VENDEDOR} - {v.NOMBRE}</option>
                ))}
              </select>
            </div>

            <button type="button" onClick={handleFilter} className="btn btn-primary">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M3 5h18l-7 8v6l-4 2v-8L3 5z" strokeLinejoin="round" />
              </svg>
              Filtrar
            </button>

            <button type="button" onClick={exportCSV} className="btn btn-line">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Exportar
            </button>
          </div>
        </div>
      </div>

      {!loaded ? (
        <SkeletonTable columns={10} rows={10} />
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
                  {([
                    ['Código', 'codigo', false], ['Ruta', 'ruta', false], ['Cliente', 'cliente', false], ['Cód. cliente', 'cod_cliente', false],
                    ['Monto', 'monto', true], ['Fecha', 'fecha', false], ['Estado', 'estado', false],
                    ['Saldo actual', 'saldo_actual', true], ['Límite actual', 'limite_actual', true], ['Disponible actual', 'disponible_actual', true],
                  ] as const).map(([h, col, right]) => (
                    <SortableTh key={col} label={h} col={col} orden={orden} onOrdenar={ordenar} align={right ? 'right' : 'left'} />
                  ))}
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {data.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12! text-center text-sm text-ink-soft!">
                      Sin resultados para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  data.map((s) => (
                    <tr key={s.id}>
                      <td className="num whitespace-nowrap font-semibold text-navy!">{s.codigo}</td>
                      <td className="num whitespace-nowrap text-ink-soft!">{s.ruta}</td>
                      <td className="min-w-64 whitespace-normal break-words leading-snug">{s.cliente}</td>
                      <td className="num whitespace-nowrap text-ink-soft!">{s.cod_cliente.replace(/[-\s]+$/g, '')}</td>
                      <td className="num whitespace-nowrap text-right text-base font-semibold text-navy!">{formatMoney(s.monto)}</td>
                      <td className="num whitespace-nowrap text-ink-soft!">{formatDate(s.fecha)}</td>
                      <td className="whitespace-nowrap">
                        <span className={`badge ${ESTADO_BADGE[s.estado] ?? 'badge-info'}`}>
                          {s.estado}
                        </span>
                      </td>
                      <td className="num whitespace-nowrap text-right">{formatMoney(s.saldo_actual)}</td>
                      <td className="num whitespace-nowrap text-right">{formatMoney(s.limite_actual)}</td>
                      <td className="num whitespace-nowrap text-right">{formatMoney(s.disponible_actual)}</td>
                      <td className="whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setRevisarSolicitud(s)}
                          className="btn btn-royal btn-sm min-h-10!"
                          aria-label={`Revisar solicitud ${s.codigo}`}
                        >
                          Revisar
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} total={total} pageSize={20} onChange={irAPagina} />

      {revisarSolicitud && (
        <SolicitudModal
          solicitud={revisarSolicitud}
          onClose={() => setRevisarSolicitud(null)}
          onAprobar={async (id) => {
            const ok = await confirmAction(id, 'Aprobado');
            if (ok) setRevisarSolicitud(null);
          }}
          onRechazar={async (id) => {
            const ok = await confirmAction(id, 'Rechazado');
            if (ok) setRevisarSolicitud(null);
          }}
        />
      )}
    </div>
  );
}
