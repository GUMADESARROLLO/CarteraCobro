import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ClienteFila } from './ClientesTable';
import DescuentoPanel, { type EstadoDescuento } from './DescuentoPanel';
import { dinero } from '../lib/formato';
import { RangoFechas } from './DatePickers';
import Pagination from './Pagination';
import Swal from 'sweetalert2';
import { addToast } from './Toast';
import SortableTh, { type Orden } from './SortableTh';
import ErrorCarga from './ErrorCarga';

const POR_PAGINA = 10;

interface Incremento {
  id: number;
  codigo: string;
  ruta: string;
  monto: number;
  fecha: string;
  estado: string;
  motivo: string | null;
  resolucion: string | null;
  saldo_actual: number;
  limite_actual: number;
  disponible_actual: number;
}

interface Ficha {
  cliente: ClienteFila;
  descuentos: { contado: EstadoDescuento; cancelacion: EstadoDescuento };
  opcionesCancelacion?: number[];
  excepcionVencidas?: { nota: string | null; creadoPor: string | null; creadoEl: string | null } | null;
  solicitudes: Incremento[];
  totalSinFiltro: number;
}

interface Props {
  codigo: string;
  resumen: ClienteFila;
  puedeEditar: boolean;
  onClose: () => void;
  onDescuentoCambiado: () => void;
}

type Periodo = '12m' | 'anio' | 'todo' | 'rango';
const PERIODOS: [Periodo, string][] = [['12m', 'Últimos 12 meses'], ['anio', 'Este año'], ['todo', 'Todo'], ['rango', 'Rango']];

const estadoBadge: Record<string, string> = { Pendiente: 'badge-pending', Aprobado: 'badge-ok', Rechazado: 'badge-bad' };
const ymd = (d: Date) => d.toLocaleDateString('en-CA');
const fecha = (d: string) => new Date(d).toLocaleDateString('es-NI', { day: '2-digit', month: '2-digit', year: 'numeric' });

function rangoDe(p: Periodo, desde: string, hasta: string): { desde: string; hasta: string } {
  const hoy = new Date();
  if (p === '12m') { const d = new Date(hoy); d.setFullYear(d.getFullYear() - 1); d.setDate(d.getDate() + 1); return { desde: ymd(d), hasta: ymd(hoy) }; }
  if (p === 'anio') return { desde: `${hoy.getFullYear()}-01-01`, hasta: ymd(hoy) };
  if (p === 'rango') return { desde, hasta };
  return { desde: '', hasta: '' };
}

export default function ClienteModal({ codigo, resumen, puedeEditar, onClose, onDescuentoCambiado }: Props) {
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [periodo, setPeriodo] = useState<Periodo>('12m');
  const [rDesde, setRDesde] = useState(() => ymd(new Date(new Date().getFullYear(), 0, 1)));
  const [rHasta, setRHasta] = useState(() => ymd(new Date()));
  const [pagina, setPagina] = useState(1);
  const [orden, setOrden] = useState<Orden>({ col: 'fecha', dir: 'desc' });
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const reqRef = useRef(0);

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Escape dentro de un datepicker solo cierra su calendario, no la ficha
      const t = e.target as HTMLElement | null;
      if (document.querySelector('.cc-dp-popper') || t?.closest('.react-datepicker-wrapper, .cc-dp-popper')) return;
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prevFocus?.focus?.(); };
  }, []);

  const rango = rangoDe(periodo, rDesde, rHasta);
  const rangoInvalido = periodo === 'rango' && (!rDesde || !rHasta || rDesde > rHasta);

  const cargar = useCallback(async () => {
    if (rangoInvalido) return;
    const id = ++reqRef.current;
    setCargando(true);
    const params = new URLSearchParams();
    if (rango.desde) params.set('desde', rango.desde);
    if (rango.hasta) params.set('hasta', rango.hasta);
    try {
      const r = await fetch(`/api/clientes/${encodeURIComponent(codigo)}?${params.toString()}`);
      if (!r.ok) throw new Error();
      const j: Ficha = await r.json();
      if (id === reqRef.current) { setFicha(j); setError(false); }
    } catch {
      if (id === reqRef.current) setError(true);
    } finally {
      if (id === reqRef.current) setCargando(false);
    }
  }, [codigo, rango.desde, rango.hasta, rangoInvalido]);

  useEffect(() => { cargar(); }, [cargar]);

  function descuentoCambiado() {
    cargar();
    onDescuentoCambiado();
  }

  // Excepción a la regla de vencimientos: el descuento por cancelación aplica también en facturas vencidas
  const [guardandoExc, setGuardandoExc] = useState(false);
  async function cambiarExcepcion(activar: boolean) {
    const r = await Swal.fire({
      title: activar ? '¿Aplicar descuento en facturas vencidas?' : '¿Quitar la excepción?',
      html: activar
        ? 'El descuento por cancelación de este cliente se respetará también en facturas ya vencidas.'
        : 'El cliente vuelve a la regla normal: sin descuento en facturas vencidas.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: activar ? 'Sí, aplicar' : 'Sí, quitar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--band-bg)',
      cancelButtonColor: '#4a5878',
      ...(activar ? { input: 'text' as const, inputPlaceholder: 'Nota (opcional)' } : {}),
    });
    if (!r.isConfirmed) return;
    setGuardandoExc(true);
    try {
      const res = await fetch(`/api/clientes/${encodeURIComponent(codigo)}/excepcion`, {
        method: activar ? 'PUT' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: activar ? JSON.stringify({ nota: r.value || null }) : undefined,
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Error al guardar');
      addToast(activar ? 'Excepción aplicada: descuento también en vencidas' : 'Excepción quitada', 'success');
      descuentoCambiado();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Error al guardar', 'error');
    } finally {
      setGuardandoExc(false);
    }
  }

  const c = ficha?.cliente ?? resumen;
  const exc = ficha?.excepcionVencidas ?? null;
  const incrementos = ficha?.solicitudes ?? [];
  const aprobados = incrementos.filter((s) => s.estado === 'Aprobado');

  // Tabla del historial: orden y paginación en el navegador (la ficha ya trae todo el periodo)
  const ordenados = useMemo(() => {
    const k = orden.col as 'fecha' | 'codigo' | 'estado' | 'monto';
    const f = orden.dir === 'asc' ? 1 : -1;
    return [...incrementos].sort((a, b) => {
      const x = a[k], y = b[k];
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * f;
      return String(x).localeCompare(String(y), 'es', { numeric: true }) * f;
    });
  }, [incrementos, orden]);
  const totalPaginas = Math.max(1, Math.ceil(ordenados.length / POR_PAGINA));
  const paginaVisible = Math.min(pagina, totalPaginas);
  const filas = ordenados.slice((paginaVisible - 1) * POR_PAGINA, paginaVisible * POR_PAGINA);
  useEffect(() => { setPagina(1); }, [ficha, orden]);

  return (
    <div className="modal-backdrop flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-5">
          <div className="min-w-0">
            <p className="eyebrow mb-1">Cliente <span className="num text-[13px]">{c.codigo}</span></p>
            <h2 id={titleId} className="font-display text-xl font-extrabold leading-tight tracking-tight text-navy">{c.nombre}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
              {c.moroso && <span className="badge badge-bad">Moroso</span>}
              <span className="badge badge-royal">{c.vendedor || '—'}</span>
              {c.contado ? <span className="badge badge-info">Contado</span> : <span>{c.condicionDesc}</span>}
              {c.ruc && <span className="num text-[14px]">RUC {c.ruc}</span>}
              {c.nivelPrecio && (
                <span>
                  <abbr title="Nivel de precio" className="no-underline">Nv. Precio</abbr>:{' '}
                  <span className="text-ink">{c.nivelPrecio.charAt(0).toUpperCase() + c.nivelPrecio.slice(1).toLowerCase()}</span>
                </span>
              )}
            </div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="btn btn-ghost btn-icon shrink-0" aria-label="Cerrar">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" /></svg>
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5 pb-8">
          {/* Crédito actual (Softland) */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Límite de crédito', value: c.limite, cls: 'text-ink' },
              { label: 'Saldo', value: c.saldo, cls: c.saldo > 0 ? 'text-danger' : 'text-ink' },
              { label: 'Disponible', value: c.disponible, cls: c.disponible > 0 ? 'text-success' : 'text-ink-soft' },
            ].map(({ label, value, cls }) => (
              <div key={label} className="rounded-xl bg-mist px-3 py-2.5">
                <p className="mb-1 text-[11px] font-semibold text-ink-soft">{label}</p>
                <p className={`num text-lg font-semibold leading-tight ${cls}`}>{dinero(value, c.moneda)}</p>
              </div>
            ))}
          </div>

          {/* Descuentos: contado (global, solo lectura) y cancelación (propio del cliente) */}
          <section aria-label="Descuentos" className="grid gap-2 sm:grid-cols-2">
            <DescuentoPanel
              compacto
              titulo="Desc. contado"
              ayuda="global"
              tipo="contado"
              estado={ficha?.descuentos.contado ?? null}
              puedeEditar={false}
              onCambio={descuentoCambiado}
            />
            <DescuentoPanel
              compacto
              titulo="Desc. cancelación"
              ayuda=""
              tipo="cancelacion"
              codigo={codigo}
              estado={ficha?.descuentos.cancelacion ?? null}
              opciones={ficha?.opcionesCancelacion ?? [5, 10]}
              puedeEditar={puedeEditar}
              onCambio={descuentoCambiado}
              extra={ficha && (
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
                  <p className="min-w-0 text-xs text-ink-soft" title={exc ? [exc.creadoPor && `Por ${exc.creadoPor}`, exc.creadoEl && `el ${exc.creadoEl.split('-').reverse().join('/')}`, exc.nota].filter(Boolean).join(' · ') : undefined}>
                    {exc
                      ? <span className="font-semibold text-warning">También en facturas vencidas</span>
                      : 'No aplica en facturas vencidas'}
                    {exc?.nota && <span className="block truncate">{exc.nota}</span>}
                  </p>
                  {puedeEditar && (
                    <button type="button" role="switch" aria-checked={!!exc} disabled={guardandoExc}
                      aria-label="Aplicar descuento en facturas vencidas"
                      onClick={() => cambiarExcepcion(!exc)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50 ${exc ? 'bg-royal' : 'bg-silver'}`}>
                      <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${exc ? 'translate-x-5' : ''}`} />
                    </button>
                  )}
                </div>
              )}
            />
          </section>

          {/* Historial de incrementos, filtrable por fecha */}
          <section aria-labelledby={`${titleId}-hist`} aria-busy={cargando}>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <h3 id={`${titleId}-hist`} className={periodo === 'rango' ? 'sr-only' : 'font-display text-base font-extrabold text-navy'}>Historial de incrementos</h3>
              {/* Con "Rango", el selector de fechas ocupa el lugar del título */}
              {periodo === 'rango' && (
                <RangoFechas
                  idPrefix={`${titleId}-rango`}
                  desde={rDesde}
                  hasta={rHasta}
                  onChange={({ desde, hasta }) => { setRDesde(desde); setRHasta(hasta); }}
                  ancho="w-36"
                  abrirAlMostrar
                />
              )}
              <div className="seg ml-auto" role="group" aria-label="Periodo del historial">
                {PERIODOS.map(([p, texto]) => (
                  <button key={p} type="button" className="seg-btn min-h-9!" aria-pressed={periodo === p}
                    onClick={() => setPeriodo(p)}>{texto}</button>
                ))}
              </div>
            </div>

            {ficha && (
              <p className="mb-2 text-sm text-ink-soft">
                <span className="num font-semibold text-ink">{incrementos.length}</span>
                {incrementos.length !== ficha.totalSinFiltro && <> de <span className="num font-semibold text-ink">{ficha.totalSinFiltro}</span></>} solicitudes
                {incrementos.length > 0 && (
                  <> · <span className="num font-semibold text-success">{aprobados.length}</span> aprobadas · aprobado{' '}
                    <span className="num font-semibold text-ink">{dinero(aprobados.reduce((s, x) => s + x.monto, 0))}</span></>
                )}
              </p>
            )}

            {error ? (
              <ErrorCarga variante="compacto" mensaje="No se pudo cargar el historial del cliente." onReintentar={cargar} />
            ) : !ficha ? (
              <div className="space-y-2" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-10 w-full" />)}</div>
            ) : incrementos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-soft">
                {ficha.totalSinFiltro > 0 ? 'No hay solicitudes en este periodo.' : 'Este cliente no tiene solicitudes de incremento.'}
              </p>
            ) : (
              <div className={`transition-opacity duration-150 ${cargando ? 'opacity-50' : ''}`}>
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {([
                          ['Fecha', 'fecha', 'left'], ['Solicitud', 'codigo', 'left'],
                          ['Monto solicitado', 'monto', 'right'], ['Estado', 'estado', 'left'],
                        ] as const).map(([h, col, align]) => (
                          <SortableTh key={col} label={h} col={col} orden={orden} onOrdenar={setOrden} align={align} />
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((s) => {
                        return (
                          <tr key={s.id}>
                            <td className="num whitespace-nowrap text-ink-soft!">{fecha(s.fecha)}</td>
                            <td className="num whitespace-nowrap font-semibold text-ink!">{s.codigo}</td>
                            <td className="num whitespace-nowrap text-right font-semibold text-navy!">{dinero(s.monto)}</td>
                            <td className="whitespace-nowrap"><span className={`badge ${estadoBadge[s.estado] ?? 'badge-info'}`}>{s.estado}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination page={paginaVisible} totalPages={totalPaginas} total={ordenados.length} pageSize={POR_PAGINA} onChange={setPagina} />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
