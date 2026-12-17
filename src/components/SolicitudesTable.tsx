import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import Swal from 'sweetalert2';
import Pagination from './Pagination';
import { RangoFechas } from './DatePickers';
import SortableTh, { type Orden } from './SortableTh';
import { usePaginaCache, HttpError } from '../lib/usePaginaCache';
import ToastContainer, { addToast } from './Toast';
import ErrorCarga from './ErrorCarga';
import SolicitudModal from './SolicitudModal';

interface Solicitud {
  id: number;
  codigo: string;
  ruta: string;
  cliente: string;
  cod_cliente: string;
  ruc: string | null;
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
  '': 'Todos los estados',
  'Pendiente': 'Pendiente',
  'Aprobado': 'Aprobada',
  'Rechazado': 'Rechazada',
};

const ico = (d: string) => (
  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d={d} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ESTADO_INFO: Record<string, { clase: string; label: string; icono: ReactNode }> = {
  Pendiente: { clase: 'badge-pending', label: 'Pendiente', icono: ico('M12 7v5l3 2') },
  Aprobado: { clase: 'badge-ok', label: 'Aprobada', icono: ico('M8 12.5l2.5 2.5L16 9.5') },
  Rechazado: { clase: 'badge-bad', label: 'Rechazada', icono: ico('M9 9l6 6M15 9l-6 6') },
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
  const [error, setError] = useState<string | null>(null);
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
  const [applied, setApplied] = useState(1);
  const [revisarSolicitud, setRevisarSolicitud] = useState<Solicitud | null>(null);
  const [vendedores, setVendedores] = useState<{ VENDEDOR: string; NOMBRE: string }[]>([]);
  const [vendedoresError, setVendedoresError] = useState(false);
  const [vendedorSel, setVendedorSel] = useState('');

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
    setError(null);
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
        // Sin esto quedaban en pantalla las solicitudes del filtro anterior
        setError(err instanceof HttpError && err.status === 403 ? 'No tiene permisos para ver solicitudes.' : 'No se pudieron cargar las solicitudes.');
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
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(j => setVendedores(j.vendedores ?? []))
      .catch(() => setVendedoresError(true));
  }, []);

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

  const money = (n: number) => n.toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // "15 dic 2026" y "16:40" (hora local)
  function fechaHora(d: string) {
    const f = new Date(d);
    const dia = f.toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '').replace(/ de /g, ' ');
    const hora = f.toLocaleTimeString('es-NI', { hour: '2-digit', minute: '2-digit', hour12: false });
    return { dia, hora };
  }

  const nombreVendedor = (ruta: string) => vendedores.find((v) => v.VENDEDOR === ruta)?.NOMBRE?.trim() || null;

  return (
    <div>
      <ToastContainer />

      <div className="card relative overflow-hidden" aria-busy={loading}>
        {/* Filtros — móvil: rejilla de 2 col · md: 4 col · xl+: una sola línea */}
        <div className="border-b border-line p-4 sm:p-5">
          <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-4 xl:flex xl:flex-nowrap">
            <div className="col-span-2 min-w-0 md:col-span-4 xl:flex-1">
              <label htmlFor="sol-buscar" className="field-label">Buscar cliente o código</label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex w-12 items-center justify-center border-r border-line text-ink-soft" aria-hidden="true">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  id="sol-buscar"
                  type="search"
                  value={buscar}
                  onChange={(e) => setBuscar(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleFilter(); }}
                  placeholder="Código, nombre o solicitud (SAC-…, F13-…)"
                  className="input pl-16"
                />
              </div>
            </div>

            <RangoFechas
              idPrefix="sol-fecha"
              desde={fechaDesde}
              hasta={fechaHasta}
              onChange={({ desde, hasta }) => { setFechaDesde(desde); setFechaHasta(hasta); }}
              className="col-span-2 grid grid-cols-2 items-end gap-3 xl:flex xl:shrink-0"
              ancho="min-w-0 xl:w-36 2xl:w-40"
              formato="d MMM yyyy"
            />

            <div className="min-w-0 xl:w-36 xl:shrink-0 2xl:w-44">
              <label htmlFor="sol-estado" className="field-label">Estado</label>
              <select id="sol-estado" value={estado} onChange={(e) => setEstado(e.target.value)} className="input w-full">
                {ESTADOS.map((s) => (
                  <option key={s} value={s}>{ESTADO_LABELS[s]}</option>
                ))}
              </select>
            </div>

            <div className="min-w-0 xl:w-40 xl:shrink-0 2xl:w-48">
              <label htmlFor="sol-vendedor" className="field-label">Solicitante</label>
              <select id="sol-vendedor" value={vendedorSel} onChange={(e) => setVendedorSel(e.target.value)} className="input w-full truncate">
                <option value="">Todos los usuarios</option>
                {vendedoresError && <option disabled>No se pudo cargar la lista</option>}
                {vendedores.map((v) => (
                  <option key={v.VENDEDOR} value={v.VENDEDOR}>{v.VENDEDOR} - {v.NOMBRE}</option>
                ))}
              </select>
            </div>

            <div className="col-span-2 flex gap-3 md:col-span-4 xl:shrink-0">
              <button type="button" onClick={handleFilter} className="btn btn-primary flex-1 xl:min-w-32 xl:flex-none">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
                </svg>
                Filtrar
              </button>
              <button type="button" onClick={exportCSV} className="btn btn-line min-w-11 px-0! xl:flex-none" title="Exportar a Excel" aria-label="Exportar a Excel">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {loading && loaded && (
          <div className="pointer-events-none absolute inset-x-0 top-40 z-10 flex justify-center" role="status">
            <span className="popover inline-flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink shadow-[0_12px_28px_-16px_rgb(9_16_56/0.5)]">
              <span className="spinner h-4! w-4! border-2!" aria-hidden="true" /> Procesando…
            </span>
          </div>
        )}

        <div className={`overflow-x-auto transition-opacity duration-150 ${loading && loaded ? 'opacity-50' : ''}`}>
          <table className="data-table">
            <thead>
              <tr>
                <SortableTh label="Cliente" col="cliente" orden={orden} onOrdenar={ordenar} />
                <SortableTh label="Solicitud y fecha" col="fecha" orden={orden} onOrdenar={ordenar} />
                <SortableTh label="Límite actual" col="limite_actual" orden={orden} onOrdenar={ordenar} />
                <SortableTh label="Nuevo límite e incremento" col="monto" orden={orden} onOrdenar={ordenar} align="right" />
                <SortableTh label="Solicitada por" col="ruta" orden={orden} onOrdenar={ordenar} />
                <SortableTh label="Estado" col="estado" orden={orden} onOrdenar={ordenar} />
                <th scope="col" className="text-right!">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <tr>
                  <td colSpan={7} className="p-0!">
                    <ErrorCarga variante="plano" mensaje={error} detalle={error.includes('permisos') ? 'Pide acceso a un administrador.' : undefined} onReintentar={() => { cache.limpiar(); fetchData(); }} />
                  </td>
                </tr>
              ) : !loaded ? (
                Array.from({ length: 8 }).map((_, r) => (
                  <tr key={r} aria-hidden="true">
                    {Array.from({ length: 7 }).map((_, c) => (
                      <td key={c}><div className="skeleton h-4" style={{ width: `${55 + ((r + c) % 4) * 10}%` }} /></td>
                    ))}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12! text-center text-sm text-ink-soft!">
                    Sin resultados para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                data.map((s) => {
                  const { dia, hora } = fechaHora(s.fecha);
                  const inc = s.monto - s.limite_actual;
                  const pct = s.limite_actual > 0 ? (inc / s.limite_actual) * 100 : null;
                  const solicitante = nombreVendedor(s.ruta);
                  const est = ESTADO_INFO[s.estado];
                  return (
                    <tr key={s.id} className="row-link" onClick={() => { if (!window.getSelection()?.toString()) setRevisarSolicitud(s); }}>
                      <td className="min-w-72">
                        <div className="flex items-center gap-3">
                          <div className="min-w-0">
                            <p className="font-bold leading-snug text-navy">{s.cliente}</p>
                            <p className="num mt-0.5 text-xs text-ink-soft">
                              Cód. {s.cod_cliente}{s.ruc ? ` · RUC ${s.ruc}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="num font-bold text-navy">{s.codigo}</p>
                        <p className="mt-0.5 text-xs text-ink-soft">{dia} · {hora}</p>
                      </td>
                      <td className="num whitespace-nowrap">C$ {money(s.limite_actual)}</td>
                      <td className="whitespace-nowrap text-right">
                        <p className="num text-base font-bold text-navy">C$ {money(s.monto)}</p>
                        <p className={`num mt-0.5 text-xs font-semibold ${inc >= 0 ? 'text-success' : 'text-danger'}`}>
                          {inc >= 0 ? '+' : '−'}C$ {money(Math.abs(inc))}
                          {pct !== null && ` (${inc >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%)`}
                        </p>
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="text-ink">{solicitante ?? s.ruta}</p>
                        {solicitante && <p className="mt-0.5 text-xs font-bold uppercase tracking-wide text-ink-soft">{s.ruta}</p>}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className={`badge ${est?.clase ?? 'badge-info'}`}>
                          {est?.icono}
                          {est?.label ?? s.estado}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-line btn-sm min-h-9! min-w-9 px-0!"
                          onClick={(e) => { e.stopPropagation(); setRevisarSolicitud(s); }}
                          aria-label={`Ver detalle de la solicitud ${s.codigo} de ${s.cliente}`}
                        >
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                            <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!error && <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={20}
          onChange={irAPagina}
          siempre
          flechas
          unidad={total === 1 ? 'solicitud' : 'solicitudes'}
          className="border-t border-line px-4 py-3 sm:px-5"
        />}
      </div>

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
