import { useId, useState, type ReactNode } from 'react';
import Swal from 'sweetalert2';
import { addToast } from './Toast';
import { FechaPicker } from './DatePickers';

export interface Vigencia {
  id: number;
  porcentaje: number;
  vigenteDesde: string;
  nota: string | null;
  creadoPor: string | null;
  creadoEl: string | null;
}

export interface EstadoDescuento {
  vigente: Vigencia | null;
  programado: Vigencia | null;
  historial: Vigencia[]; // más reciente primero
}

interface Props {
  titulo: string;
  ayuda: string;
  tipo: 'contado' | 'cancelacion';
  codigo?: string;
  estado: EstadoDescuento | null;
  puedeEditar: boolean;
  onCambio: () => void;
  /** Lista cerrada (cancelación): se elige uno y aplica desde hoy, sin programar fechas. */
  opciones?: readonly number[];
  /** Tarjeta compacta (ficha del cliente): valor + selector, sin textos de ayuda ni formulario. */
  compacto?: boolean;
  /** Contenido extra al pie de la tarjeta compacta (p. ej. la excepción de vencidas) */
  extra?: ReactNode;
}

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Managua' });
/** 'YYYY-MM-DD' → 'DD/MM/YYYY' sin pasar por Date (evita el desfase UTC). */
export const fechaCorta = (ymd: string) => ymd.split('-').reverse().join('/');
const pct = (n: number) => `${n.toLocaleString('es-NI', { maximumFractionDigits: 2 })}%`;
const diaAntes = (ymd: string) => {
  const d = new Date(`${ymd}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('en-CA');
};

/**
 * Descuento con vigencia: muestra el porcentaje vigente, el cambio programado y el historial.
 * Un cambio nunca reemplaza al anterior: se registra con su fecha "vigente desde" (hoy o futura),
 * así lo ya ocurrido conserva el porcentaje que tenía.
 */
export default function DescuentoPanel({ titulo, ayuda, tipo, codigo, estado, puedeEditar, onCambio, opciones, compacto, extra }: Props) {
  const id = useId();
  const [editando, setEditando] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);
  const [porcentaje, setPorcentaje] = useState('');
  const [desde, setDesde] = useState(hoy());
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);

  const historial = estado?.historial ?? [];
  const vigente = estado?.vigente ?? null;
  const programado = estado?.programado ?? null;

  async function guardar(e: { preventDefault: () => void }) {
    e.preventDefault();
    const valor = Number(porcentaje);
    if (porcentaje.trim() === '' || !Number.isFinite(valor) || valor < 0 || valor > 100) {
      addToast('Indica un porcentaje entre 0 y 100', 'error');
      return;
    }
    setGuardando(true);
    try {
      const r = await fetch('/api/descuentos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, codigo, porcentaje: Math.round(valor * 100) / 100, vigenteDesde: desde, nota }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo guardar');
      addToast(desde === hoy() ? `${titulo}: ${pct(valor)} desde hoy` : `${titulo}: ${pct(valor)} programado para el ${fechaCorta(desde)}`, 'success');
      setEditando(false);
      setPorcentaje(''); setNota(''); setDesde(hoy());
      onCambio();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'No se pudo guardar', 'error');
    } finally {
      setGuardando(false);
    }
  }

  /** Lista cerrada: confirma, pide nota opcional y registra el cambio desde hoy. */
  async function elegirOpcion(valor: number) {
    if (guardando || valor === vigente?.porcentaje) return;
    const r = await Swal.fire({
      title: `¿Cambiar a ${pct(valor)}?`,
      html: `Queda asignado al cliente sin vencimiento, hasta que se vuelva a cambiar.${vigente ? `<br>Las facturas ya hechas conservan el ${pct(vigente.porcentaje)}.` : ''}`,
      input: 'text',
      inputPlaceholder: 'Nota (opcional): motivo o quién lo autorizó',
      inputAttributes: { maxlength: '255', 'aria-label': 'Nota opcional' },
      showCancelButton: true,
      confirmButtonText: 'Sí, cambiar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      focusCancel: true,
    });
    if (!r.isConfirmed) return;
    setGuardando(true);
    try {
      const resp = await fetch('/api/descuentos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, codigo, porcentaje: valor, nota: String(r.value ?? '').trim() }),
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || 'No se pudo guardar');
      addToast(`${titulo}: ${pct(valor)} asignado`, 'success');
      onCambio();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'No se pudo guardar', 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function cancelarProgramado(v: Vigencia) {
    try {
      const r = await fetch(`/api/descuentos/${v.id}`, { method: 'DELETE' });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo cancelar');
      addToast('Cambio programado cancelado', 'success');
      onCambio();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'No se pudo cancelar', 'error');
    }
  }

  // "Hasta": el día antes de que empiece la siguiente vigencia (el historial viene del más reciente)
  const hastaDe = (i: number) => (i > 0 ? fechaCorta(diaAntes(historial[i - 1].vigenteDesde)) : null);

  const listaHistorial = verHistorial && (
    <ol className="mt-2 space-y-1 text-xs">
      {historial.map((v, i) => {
        const futuro = v.vigenteDesde > hoy();
        const hasta = hastaDe(i);
        return (
          <li key={v.id} className="flex flex-wrap items-baseline gap-x-2">
            <span className="num text-[14px] font-bold text-ink">{pct(v.porcentaje)}</span>
            <span className="num text-[13px] text-ink-soft">
              {opciones
                ? <>asignado {fechaCorta(v.vigenteDesde)}{i === 0 ? ' · actual' : ` · cambiado ${fechaCorta(historial[i - 1].vigenteDesde)}`}</>
                : <>{fechaCorta(v.vigenteDesde)} → {futuro ? 'programado' : hasta ?? 'actual'}</>}
            </span>
            {v.creadoPor && <span className="text-ink-soft">· {v.creadoPor}</span>}
            {v.nota && <span className="basis-full text-ink-soft">{v.nota}</span>}
          </li>
        );
      })}
    </ol>
  );

  if (compacto) {
    const editable = !!opciones && puedeEditar && !!estado;
    return (
      <div className="rounded-xl bg-mist px-3 py-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] font-semibold text-ink-soft">{titulo}</p>
          {historial.length > 0 && (
            <button type="button" onClick={() => setVerHistorial((v) => !v)} aria-expanded={verHistorial}
              className="text-[11px] font-semibold text-royal hover:underline">
              {verHistorial ? 'Ocultar' : 'Historial'}
            </button>
          )}
        </div>
        <div className="mt-1 flex min-h-8 flex-wrap items-center justify-between gap-2">
          {!estado ? (
            <span className="skeleton h-6 w-14" aria-hidden="true" />
          ) : (
            <p className="num text-lg font-semibold leading-tight text-ink">
              {vigente ? pct(vigente.porcentaje) : <span className="font-body text-sm font-medium text-ink-soft">Sin asignar</span>}
              {ayuda && <span className="ml-1.5 font-body text-xs font-medium text-ink-soft">{ayuda}</span>}
            </p>
          )}
          {editable && (
            <div className="seg p-0.5!" role="group" aria-label={`Asignar ${titulo.toLowerCase()}`}>
              {opciones!.map((o) => (
                <button key={o} type="button" className="seg-btn num min-h-7! px-2.5! text-[12px]!" disabled={guardando}
                  aria-pressed={vigente?.porcentaje === o} onClick={() => elegirOpcion(o)}>
                  {pct(o)}
                </button>
              ))}
            </div>
          )}
        </div>
        {programado && (
          <p className="mt-1 text-xs text-warning">
            Pasa a <span className="num font-semibold">{pct(programado.porcentaje)}</span> el <span className="num">{fechaCorta(programado.vigenteDesde)}</span>
          </p>
        )}
        {extra}
        {listaHistorial}
      </div>
    );
  }

  return (
    <div className="px-4 py-3">
      <p className="text-sm font-semibold text-ink">{titulo}</p>
      {estado ? (
        <>
          <p className="num mt-1 text-3xl font-bold leading-none text-royal">
            {vigente ? pct(vigente.porcentaje) : <span className="font-body text-base font-semibold text-ink-soft">Sin asignar</span>}
          </p>
          <p className="mt-1.5 text-xs text-ink-soft">
            {vigente ? <>{opciones ? 'Asignado el' : 'Vigente desde'} <span className="num text-[13px]">{fechaCorta(vigente.vigenteDesde)}</span>{opciones && vigente.creadoPor ? <> por {vigente.creadoPor}</> : null} · </> : null}{ayuda}
          </p>
        </>
      ) : (
        <div className="skeleton mt-2 h-8 w-24" aria-hidden="true" />
      )}

      {programado && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
          <span>
            Pasa a <strong className="num text-[15px]">{pct(programado.porcentaje)}</strong> el{' '}
            <strong className="num text-[15px]">{fechaCorta(programado.vigenteDesde)}</strong>
          </span>
          {puedeEditar && (
            <button type="button" onClick={() => cancelarProgramado(programado)} className="btn btn-ghost btn-sm ml-auto min-h-8! text-warning! hover:bg-warning/10!">
              Cancelar cambio
            </button>
          )}
        </div>
      )}

      {opciones && puedeEditar && estado && (
        <div className="mt-3">
          <p id={`${id}-op`} className="field-label">Asignar</p>
          <div className="seg" role="group" aria-labelledby={`${id}-op`}>
            {opciones.map((o) => (
              <button key={o} type="button" className="seg-btn num" disabled={guardando}
                aria-pressed={vigente?.porcentaje === o} onClick={() => elegirOpcion(o)}>
                {pct(o)}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-ink-soft">No vence: queda asignado hasta que se cambie.</p>
        </div>
      )}

      {!opciones && puedeEditar && !editando && estado && (
        <button type="button" onClick={() => setEditando(true)} className="btn btn-line btn-sm mt-3">
          Programar cambio
        </button>
      )}

      {editando && (
        <form onSubmit={guardar} className="mt-3 space-y-3 rounded-xl border border-line bg-mist/60 p-3">
          <div>
            <label htmlFor={`${id}-pct`} className="field-label">Nuevo porcentaje</label>
            <div className="relative">
              <input id={`${id}-pct`} type="number" inputMode="decimal" min={0} max={100} step={0.01}
                value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} placeholder="0.00"
                className="input num pr-8" required />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-soft">%</span>
            </div>
          </div>
          <div>
            <label id={`${id}-desde-label`} htmlFor={`${id}-desde`} className="field-label">Vigente desde</label>
            <FechaPicker id={`${id}-desde`} value={desde} onChange={setDesde} minDate={hoy()} required />
          </div>
          <div>
            <label htmlFor={`${id}-nota`} className="field-label">Nota <span className="font-normal text-ink-soft">(opcional)</span></label>
            <input id={`${id}-nota`} type="text" maxLength={255} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Motivo del cambio" className="input" />
          </div>
          <p className="text-xs text-ink-soft">No es retroactivo: lo anterior a esa fecha conserva el porcentaje que tenía.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditando(false)} className="btn btn-ghost btn-sm">Cancelar</button>
            <button type="submit" disabled={guardando} className="btn btn-primary btn-sm">{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      )}

      {historial.length > 0 && (
        <div className="mt-3">
          <button type="button" onClick={() => setVerHistorial((v) => !v)} aria-expanded={verHistorial}
            className="text-xs font-semibold text-royal hover:underline">
            {verHistorial ? 'Ocultar historial' : `Ver historial (${historial.length})`}
          </button>
          {verHistorial && (
            <ol className="mt-2 space-y-1.5 text-xs">
              {historial.map((v, i) => {
                const futuro = v.vigenteDesde > hoy();
                const hasta = hastaDe(i);
                return (
                  <li key={v.id} className="flex flex-wrap items-baseline gap-x-2 rounded-lg bg-mist px-2.5 py-1.5">
                    <span className="num text-[15px] font-bold text-ink">{pct(v.porcentaje)}</span>
                    <span className="num text-[13px] text-ink-soft">
                      {opciones
                        ? <>asignado {fechaCorta(v.vigenteDesde)}{i === 0 ? ' · actual' : ` · cambiado ${fechaCorta(historial[i - 1].vigenteDesde)}`}</>
                        : <>{fechaCorta(v.vigenteDesde)} → {futuro ? 'programado' : hasta ?? 'actual'}</>}
                    </span>
                    {v.creadoPor && <span className="text-ink-soft">· {v.creadoPor}</span>}
                    {v.nota && <span className="basis-full text-ink-soft">{v.nota}</span>}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
