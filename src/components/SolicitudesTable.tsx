import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { DateRangePicker, createStaticRanges } from 'react-date-range';
import 'react-date-range/dist/styles.css';
import 'react-date-range/dist/theme/default.css';
import { es } from 'date-fns/locale';
import { addDays, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import Swal from 'sweetalert2';
import SkeletonTable from './SkeletonTable';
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
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [, setTotal] = useState(0);
  const [estado, setEstado] = useState('');
  const [ruta, setRuta] = useState('');
  const [fechaDesde, setFechaDesde] = useState(fmt(firstOfMonth));
  const [fechaHasta, setFechaHasta] = useState(fmt(today));
  const [showPicker, setShowPicker] = useState(false);
  const [applied, setApplied] = useState(1);
  const [revisarSolicitud, setRevisarSolicitud] = useState<Solicitud | null>(null);
  const [vendedores, setVendedores] = useState<{ VENDEDOR: string; NOMBRE: string }[]>([]);
  const [vendedorSel, setVendedorSel] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);

  const estadoRef = useRef(estado);
  const rutaRef = useRef(ruta);
  const fechaDesdeRef = useRef(fechaDesde);
  const fechaHastaRef = useRef(fechaHasta);
  const vendedorRef = useRef(vendedorSel);
  estadoRef.current = estado;
  rutaRef.current = ruta;
  fechaDesdeRef.current = fechaDesde;
  fechaHastaRef.current = fechaHasta;
  vendedorRef.current = vendedorSel;

  const yearActual = new Date().getFullYear();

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

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const p = pageRef.current;
      const e = estadoRef.current;
      const r = rutaRef.current;
      const fd = fechaDesdeRef.current;
      const fh = fechaHastaRef.current;
      const v = vendedorRef.current;

      const params = new URLSearchParams();
      params.set('page', String(p));
      if (e) params.set('estado', e);
      if (r) params.set('ruta', r);
      if (fd) params.set('fecha_desde', fd);
      if (fh) params.set('fecha_hasta', fh);
      if (v) params.set('vendedor', v);

      const res = await fetch(`/api/solicitudes?${params.toString()}`);
      if (!res.ok) {
        if (res.status === 403) {
          addToast('No tiene permisos para ver solicitudes', 'error');
          return;
        }
        throw new Error('Error al cargar datos');
      }

      const json: SolicitudResponse = await res.json();
      setData(json.data);
      setPage(json.page);
      setTotalPages(json.totalPages);
      setTotal(json.total);
    } catch {
      addToast('Error al cargar solicitudes', 'error');
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const lastSigRef = useRef('');

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const check = await fetch('/api/solicitudes/check');
        if (!check.ok) return;
        const { maxId, total } = await check.json();
        const sig = `${maxId}-${total}`;
        if (sig === lastSigRef.current) return;
        lastSigRef.current = sig;

        const p = pageRef.current;
        const e = estadoRef.current;
        const r = rutaRef.current;
        const fd = fechaDesdeRef.current;
        const fh = fechaHastaRef.current;

        const params = new URLSearchParams();
        params.set('page', String(p));
        if (e) params.set('estado', e);
        if (r) params.set('ruta', r);
        if (fd) params.set('fecha_desde', fd);
        if (fh) params.set('fecha_hasta', fh);

        const res = await fetch(`/api/solicitudes?${params.toString()}`);
        if (!res.ok) return;
        const json: SolicitudResponse = await res.json();
        setData(json.data);
        setPage(json.page);
        setTotalPages(json.totalPages);
        setTotal(json.total);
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

  async function exportCSV() {
    try {
      const params = new URLSearchParams();
      if (estado) params.set('estado', estado);
      if (ruta) params.set('ruta', ruta);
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
      confirmButtonColor: nuevoEstado === 'Aprobado' ? '#2b3b9e' : '#c42b3a',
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
          <div className="min-w-[200px] max-w-md flex-1">
            <label htmlFor="sol-buscar" className="field-label">Buscar</label>
            <input
              id="sol-buscar"
              type="text"
              value={ruta}
              onChange={(e) => { setRuta(e.target.value); }}
              placeholder="Ruta…"
              className="input"
            />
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
                    minDate={new Date(`${yearActual}-05-01`)}
                    maxDate={new Date(`${yearActual}-09-20`)}
                    moveRangeOnFirstSelection={false}
                    rangeColors={['#2b3b9e']}
                    color="#2b3b9e"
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

      {useMemo(() => {
        const counts = { Pendiente: 0, Aprobado: 0, Rechazado: 0 };
        data.forEach((s) => { if (s.estado in counts) counts[s.estado as keyof typeof counts]++; });
        return (
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: 'Total', value: data.length, accent: 'bg-royal', text: 'text-royal' },
              { label: 'Pendientes', value: counts.Pendiente, accent: 'bg-warning', text: 'text-warning' },
              { label: 'Aprobados', value: counts.Aprobado, accent: 'bg-success', text: 'text-success' },
              { label: 'Rechazados', value: counts.Rechazado, accent: 'bg-danger', text: 'text-danger' },
            ].map(({ label, value, accent, text }) => (
              <div key={label} className="card relative overflow-hidden px-5 py-4">
                <span className={`absolute inset-y-0 left-0 w-1 ${accent}`} aria-hidden="true" />
                <p className="eyebrow">{label}</p>
                <p className={`num mt-1 text-3xl font-bold leading-none ${text}`}>{value}</p>
              </div>
            ))}
          </div>
        );
      }, [data])}

      {loading ? (
        <SkeletonTable columns={11} rows={10} />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  {[
                    ['Código', false], ['Ruta', false], ['Cliente', false], ['Cód. cliente', false],
                    ['Monto', true], ['Fecha', false], ['Estado', false], ['Motivo', false],
                    ['Saldo actual', true], ['Límite actual', true], ['Disponible actual', true], ['Acciones', false],
                  ].map(([h, right]) => (
                    <th key={h as string} scope="col" className={right ? 'text-right!' : undefined}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-12! text-center text-sm text-ink-soft!">
                      Sin resultados para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  data.map((s) => (
                    <tr key={s.id}>
                      <td className="num whitespace-nowrap font-semibold text-navy!">{s.codigo}</td>
                      <td className="num whitespace-nowrap text-ink-soft!">{s.ruta}</td>
                      <td className="max-w-40 truncate" title={s.cliente}>{s.cliente}</td>
                      <td className="num whitespace-nowrap text-ink-soft!">{s.cod_cliente.replace(/[-\s]+$/g, '')}</td>
                      <td className="num whitespace-nowrap text-right text-base font-semibold text-navy!">{formatMoney(s.monto)}</td>
                      <td className="num whitespace-nowrap text-ink-soft!">{formatDate(s.fecha)}</td>
                      <td className="whitespace-nowrap">
                        <span className={`badge ${ESTADO_BADGE[s.estado] ?? 'badge-info'}`}>
                          {s.estado}
                        </span>
                      </td>
                      <td className="max-w-32 truncate text-ink-soft!" title={s.motivo ?? ''}>{s.motivo ?? '—'}</td>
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

      {totalPages > 1 && (
        <nav className="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Paginación">
          <span className="text-sm text-ink-soft">
            Página <span className="num font-semibold text-ink">{page}</span> de <span className="num font-semibold text-ink">{totalPages}</span>
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="btn btn-line btn-sm min-h-10!"
            >
              Anterior
            </button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let p: number;
              if (totalPages <= 5) { p = i + 1; }
              else if (page <= 3) { p = i + 1; }
              else if (page >= totalPages - 2) { p = totalPages - 4 + i; }
              else { p = page - 2 + i; }
              return (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPage(p)}
                  aria-label={`Página ${p}`}
                  aria-current={p === page ? 'page' : undefined}
                  className={`btn btn-sm num min-h-10! min-w-10 text-[15px]! ${p === page ? 'btn-royal' : 'btn-line'}`}
                >
                  {p}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="btn btn-line btn-sm min-h-10!"
            >
              Siguiente
            </button>
          </div>
        </nav>
      )}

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
