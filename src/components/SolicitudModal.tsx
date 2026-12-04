import { useEffect, useId, useRef } from 'react';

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

interface Props {
  solicitud: Solicitud;
  onClose: () => void;
  onAprobar: (id: number) => void;
  onRechazar: (id: number) => void;
}

const estadoBadge: Record<string, string> = {
  Pendiente: "badge-pending",
  Aprobado: "badge-ok",
  Rechazado: "badge-bad",
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-NI", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("es-NI", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function SolicitudModal({ solicitud, onClose, onAprobar, onRechazar }: Props) {
  const badge = estadoBadge[solicitud.estado] ?? "badge-info";
  const isPendiente = solicitud.estado === "Pendiente";
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      // SweetAlert2 abierto encima: deja que gestione su propio Escape
      if (e.key === "Escape" && !document.querySelector(".swal2-container")) onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prevFocus?.focus?.();
    };
  }, []);

  const initials = solicitud.cliente
    .split(" ")
    .slice(0, 2)
    .map((w: string) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div
      className="modal-backdrop flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="sheet flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-5">
          <div>
            <p className="eyebrow mb-1">Solicitud de incremento</p>
            <h2 id={titleId} className="num text-xl font-bold leading-none text-royal">
              {solicitud.codigo}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className={`badge ${badge}`}>{solicitud.estado}</span>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-icon"
              aria-label="Cerrar"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          {/* Cliente */}
          <div className="flex items-center gap-3 rounded-2xl bg-mist px-4 py-3">
            <div
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-royal font-display text-sm font-bold text-white"
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold leading-snug text-ink">
                {solicitud.cliente}
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">
                Cód. <span className="num text-[13px]">{solicitud.cod_cliente.replace(/[-\s]+$/g, '')}</span>
                &nbsp;·&nbsp; Ruta <span className="num text-[13px]">{solicitud.ruta}</span>
              </p>
            </div>
          </div>

          {/* Monto solicitado destacado */}
          <div className="flex items-end justify-between gap-3 rounded-2xl border border-line px-4 py-3">
            <div>
              <p className="eyebrow">Monto solicitado</p>
              <p className="mt-1 text-xs text-ink-soft">
                Fecha <span className="num text-[13px] text-ink">{formatDate(solicitud.fecha)}</span>
              </p>
            </div>
            <p className="num text-3xl font-bold leading-none text-navy">
              <span className="mr-1 text-lg font-semibold text-ink-soft">C$</span>
              {formatCurrency(solicitud.monto)}
            </p>
          </div>

          {/* Métricas de crédito */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Saldo actual", value: solicitud.saldo_actual },
              { label: "Límite actual", value: solicitud.limite_actual },
              { label: "Disponible", value: solicitud.disponible_actual },
            ].map(({ label, value }) => (
              <div key={label} className="rounded-xl bg-mist px-3 py-2.5">
                <p className="mb-1 text-[11px] font-semibold text-ink-soft">{label}</p>
                <p className="num text-lg font-semibold leading-tight text-ink">
                  <span className="text-xs text-ink-soft">C$ </span>
                  {formatCurrency(value)}
                </p>
              </div>
            ))}
          </div>

          {/* Motivo y resolución */}
          <div className="overflow-hidden rounded-2xl border border-line text-sm">
            {/* La razón por la que se pide el incremento: siempre visible, antes de la resolución */}
            <div className="border-b border-line bg-info-soft/60 px-4 py-3">
              <p className="eyebrow mb-1.5 flex items-center gap-2">
                <svg className="h-3.5 w-3.5 text-cyan-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" strokeLinecap="round" />
                </svg>
                Motivo de la solicitud
              </p>
              <p className="leading-relaxed text-ink">
                {solicitud.motivo?.trim() || <span className="italic text-ink-soft">Sin motivo registrado</span>}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="eyebrow mb-1.5 flex items-center gap-2">
                <svg className="h-3.5 w-3.5 text-cyan-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M9 12l2 2 4-4M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Resolución
              </p>
              <p className="leading-relaxed text-ink">
                {solicitud.resolucion || <span className="italic text-ink-soft">Sin resolución</span>}
              </p>
            </div>
          </div>
        </div>

        {/* Acciones (pb extra para no pisar el filo de marca) */}
        <div className="flex items-center justify-end gap-2 border-t border-line px-6 pb-6 pt-4">
          {isPendiente ? (
            <>
              <button type="button" onClick={() => onRechazar(solicitud.id)} className="btn btn-danger">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
                Rechazar
              </button>
              <button type="button" onClick={() => onAprobar(solicitud.id)} className="btn btn-success">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Aprobar
              </button>
            </>
          ) : (
            <button type="button" onClick={onClose} className="btn btn-line">
              Cerrar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
