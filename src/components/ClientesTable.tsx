import { useState, useEffect, useCallback, useRef } from 'react';
import SkeletonTable from './SkeletonTable';
import Pagination from './Pagination';
import SortableTh, { type Orden } from './SortableTh';
import ErrorCarga from './ErrorCarga';
import ToastContainer from './Toast';
import ClienteModal from './ClienteModal';
import DescuentoPanel, { type EstadoDescuento } from './DescuentoPanel';
import { usePaginaCache } from '../lib/usePaginaCache';
import { dinero } from '../lib/formato';

export interface ClienteFila {
  codigo: string;
  nombre: string;
  ruc: string | null;
  direccion: string | null;
  vendedor: string;
  moroso: boolean;
  limite: number;
  saldo: number;
  disponible: number;
  moneda: string;
  condicion: string;
  condicionDesc: string;
  contado: boolean;
  nivelPrecio: string | null;
  telefono1: string | null;
  telefono2: string | null;
  solicitudes: { total: number; aprobadas: number; pendientes: number; rechazadas: number; montoAprobado: number; ultima: string | null };
  descuentoCancelacion: number | null;
  excepcionVencidas?: boolean;
}


interface Respuesta {
  data: ClienteFila[];
  page: number;
  totalPages: number;
  total: number;
  per: number;
}

export default function ClientesTable({ role }: { role: string }) {
  const [data, setData] = useState<ClienteFila[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [buscar, setBuscar] = useState('');
  const [buscarAplicado, setBuscarAplicado] = useState('');
  const [vendedor, setVendedor] = useState('');
  const [per, setPer] = useState(25);
  const [orden, setOrden] = useState<Orden>({ col: 'cliente', dir: 'asc' });
  const [vendedores, setVendedores] = useState<{ VENDEDOR: string; NOMBRE: string }[]>([]);
  const [vendedoresError, setVendedoresError] = useState(false);
  const [contadoError, setContadoError] = useState(false);
  const [abierto, setAbierto] = useState<ClienteFila | null>(null);
  const [contado, setContado] = useState<EstadoDescuento | null>(null);
  const [verContado, setVerContado] = useState(false);

  const cargarContado = useCallback(() => {
    fetch('/api/descuentos')
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((j) => { setContado(j); setContadoError(false); })
      .catch(() => setContadoError(true));
  }, []);
  useEffect(() => { cargarContado(); }, [cargarContado]);

  const cache = usePaginaCache<Respuesta>();
  const reqRef = useRef(0);

  // Búsqueda en vivo (como el Cotizador), con una pausa corta para no consultar en cada tecla
  useEffect(() => {
    const t = setTimeout(() => { setBuscarAplicado(buscar.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [buscar]);

  const urlPagina = useCallback((p: number) => {
    const params = new URLSearchParams({ page: String(p), per: String(per), orden: orden.col, dir: orden.dir });
    if (buscarAplicado) params.set('buscar', buscarAplicado);
    if (vendedor) params.set('vendedor', vendedor);
    return `/api/clientes?${params.toString()}`;
  }, [per, orden, buscarAplicado, vendedor]);

  const fetchData = useCallback(async (silencioso = false) => {
    const url = urlPagina(page);
    const id = ++reqRef.current;
    const aplicar = (j: Respuesta) => {
      setData(j.data); setTotalPages(j.totalPages); setTotal(j.total); setLoaded(true); setError(false);
    };
    const guardado = cache.leer(url);
    if (guardado) {
      aplicar(guardado);
      setLoading(false);
    } else {
      if (!silencioso) setLoading(true);
      try {
        const j = await cache.obtener(url);
        if (id !== reqRef.current) return;
        aplicar(j);
      } catch {
        // Sin esto quedaban en pantalla los clientes de la búsqueda anterior
        if (id === reqRef.current) setError(true);
        return;
      } finally {
        if (id === reqRef.current) setLoading(false);
      }
    }
    const tp = cache.leer(url)?.totalPages ?? 0;
    for (const n of [page + 1, page - 1]) if (n >= 1 && n <= tp) cache.precargar(urlPagina(n));
  }, [urlPagina, page]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    fetch('/api/vendedores')
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((j) => setVendedores(j.vendedores ?? []))
      .catch(() => setVendedoresError(true));
  }, []);

  function cambiar<T>(setter: (v: T) => void) {
    return (v: T) => { setter(v); setPage(1); };
  }

  // Tras cambiar un descuento en la ficha: refresca la tabla sin atenuarla
  function onDescuentoCambiado() {
    cache.limpiar();
    fetchData(true);
    cargarContado();
  }

  return (
    <div className="space-y-4">
      <ToastContainer />

      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1">
            <label htmlFor="clientes-buscar" className="field-label">Buscar</label>
            <div className="relative">
              <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                id="clientes-buscar"
                type="search"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
                placeholder="Cliente, código, RUC o teléfono…"
                autoComplete="off"
                spellCheck={false}
                className="input pl-10"
              />
            </div>
          </div>
          <div className="w-full sm:w-60">
            <label htmlFor="clientes-vendedor" className="field-label">Vendedor</label>
            <select id="clientes-vendedor" value={vendedor} onChange={(e) => cambiar(setVendedor)(e.target.value)} className="input">
              <option value="">Todos</option>
              {vendedoresError && <option disabled>No se pudo cargar la lista</option>}
              {vendedores.map((v) => (
                <option key={v.VENDEDOR} value={v.VENDEDOR}>{v.VENDEDOR} · {v.NOMBRE}</option>
              ))}
            </select>
          </div>
          <div className="w-24">
            <label htmlFor="clientes-per" className="field-label">Filas</label>
            <select id="clientes-per" value={per} onChange={(e) => cambiar(setPer)(Number(e.target.value))} className="input num">
              {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          {/* Descuento de contado: global, con vigencia (los cambios no son retroactivos) */}
          <button
            type="button"
            onClick={() => { if (contadoError) cargarContado(); setVerContado(true); }}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line px-3 text-sm text-ink-soft transition-colors hover:border-silver hover:text-ink"
          >
            Descuento de contado
            <span className="num text-lg font-bold text-royal">
              {contado?.vigente ? `${contado.vigente.porcentaje.toLocaleString('es-NI', { maximumFractionDigits: 2 })}%` : contadoError ? 'No disponible' : '…'}
            </span>
            {contado?.programado && <span className="badge badge-pending">Cambio programado</span>}
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </div>

      {verContado && (
        <div className="modal-backdrop flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setVerContado(false)}
          onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('.react-datepicker-wrapper, .cc-dp-popper')) setVerContado(false); }}>
          <div className="sheet w-full max-w-md pb-3" role="dialog" aria-modal="true" aria-label="Descuento de contado">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="eyebrow">Descuento global</p>
              <button type="button" autoFocus onClick={() => setVerContado(false)} className="btn btn-ghost btn-icon" aria-label="Cerrar">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" /></svg>
              </button>
            </div>
            <DescuentoPanel
              titulo="Pago de contado"
              ayuda="Aplica igual a todos los clientes."
              tipo="contado"
              estado={contado}
              puedeEditar={role === 'Admin'}
              onCambio={onDescuentoCambiado}
            />
          </div>
        </div>
      )}

      {error ? (
        <ErrorCarga mensaje="No se pudieron cargar los clientes." onReintentar={() => { cache.limpiar(); fetchData(); }} />
      ) : !loaded ? (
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
                  {([
                    ['Cliente', 'cliente', 'left'], ['Vendedor', 'vendedor', 'left'], ['Condición', 'condicion', 'left'],
                    ['Límite', 'limite', 'right'], ['Saldo', 'saldo', 'right'], ['Disponible', 'disponible', 'right'],
                    ['Desc. cancelación', 'descuento', 'left'],
                  ] as const).map(([h, col, align]) => (
                    <SortableTh key={col} label={h} col={col} orden={orden} onOrdenar={cambiar(setOrden)} align={align} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12! text-center text-sm text-ink-soft!">
                      {buscarAplicado ? `Ningún cliente coincide con "${buscarAplicado}"` : 'No hay clientes'}
                    </td>
                  </tr>
                ) : (
                  data.map((c) => (
                    <tr key={c.codigo} className={`row-link ${c.moroso ? 'bg-danger-soft/50' : ''}`}
                      onClick={() => { if (!window.getSelection()?.toString()) setAbierto(c); }}>
                      <td className="min-w-72">
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" className="row-btn font-semibold leading-snug" onClick={() => setAbierto(c)}
                            aria-label={`Ver historial de ${c.nombre}`}>
                            <span className="num text-[15px] text-ink-soft">{c.codigo}</span> · {c.nombre}
                          </button>
                          {c.moroso && <span className="badge badge-bad">Moroso</span>}
                        </div>
                        {c.ruc && <p className="num mt-0.5 text-[13px] text-ink-soft">RUC {c.ruc}</p>}
                      </td>
                      <td className="whitespace-nowrap"><span className="badge badge-royal">{c.vendedor || '—'}</span></td>
                      <td className="whitespace-nowrap">
                        {c.contado
                          ? <span className="badge badge-info">Contado</span>
                          : <span className="text-sm text-ink-soft">{c.condicionDesc}</span>}
                      </td>
                      <td className="num whitespace-nowrap text-right text-[15px]">{dinero(c.limite, c.moneda)}</td>
                      <td className={`num whitespace-nowrap text-right text-[15px] ${c.saldo > 0 ? 'text-danger!' : ''}`}>{dinero(c.saldo, c.moneda)}</td>
                      <td className={`num whitespace-nowrap text-right text-[15px] font-semibold ${c.disponible > 0 ? 'text-success!' : 'text-ink-soft!'}`}>{dinero(c.disponible, c.moneda)}</td>
                      <td className="whitespace-nowrap">
                        {c.descuentoCancelacion != null
                          ? <span className="badge badge-ok">{c.descuentoCancelacion}%</span>
                          : <span className="text-sm text-ink-soft">Sin asignar</span>}
                        {c.excepcionVencidas && (
                          <span className="badge badge-pending ml-1.5" title="Excepción: el descuento aplica también en facturas vencidas">También vencidas</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!error && <Pagination page={page} totalPages={totalPages} total={total} pageSize={per} onChange={setPage} />}

      {abierto && (
        <ClienteModal
          codigo={abierto.codigo}
          resumen={abierto}
          puedeEditar={role === 'Admin'}
          onClose={() => setAbierto(null)}
          onDescuentoCambiado={onDescuentoCambiado}
        />
      )}
    </div>
  );
}
