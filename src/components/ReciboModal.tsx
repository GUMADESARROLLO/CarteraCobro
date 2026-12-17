import { useState, useEffect, useCallback, useRef } from 'react';
import ErrorCarga from './ErrorCarga';

interface Recibo {
  id: number;
  recibo: string;
  cod_cliente: string;
  name_cliente: string;
  fecha_recibo: string;
  ruta: string;
  order_total: string;
  order_list: string;
  comment?: string | null;
}

interface Props {
  recibo: Recibo;
  onClose: () => void;
  onSave: (id: number, comment: string) => Promise<void>;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('es-NI', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function parseItems(orderList: string): Record<string, string>[] {
  const parseLine = (line: string) => {
    const parts = line.replace(/^\[|\]$/g, '').split(';').map(s => s.replace(/^[\[\],\s]+|[\[\],\s]+$/g, ''));
    return { FACTURA: parts[0] ?? '', 'VALOR FACTURA': parts[1] ?? '', 'VALOR N/C': parts[2] ?? '', RETENCION: parts[3] ?? '', DESCUENTO: parts[4] ?? '', 'VALOR RECIBIDO': parts[5] ?? '', SALDO: parts[6] ?? '', TIPO: ((parts[8] || parts[7]) ?? '').toUpperCase() };
  };
  try {
    const parsed = JSON.parse(orderList);
    return (Array.isArray(parsed) ? parsed : [parsed]).map((entry: string) => parseLine(String(entry)));
  } catch {
    if (orderList.includes('],[')) return orderList.split('],[').map(parseLine);
    if (orderList.includes('[') && orderList.includes(']')) return [parseLine(orderList)];
    if (orderList.includes(';')) return orderList.split(',').map(parseLine);
    return [];
  }
}

/**
 * Fecha de subida del adjunto, sacada del nombre ("22019 - 1680011381-14814.png": segundos Unix).
 * Los adjuntos se ligan solo por número de recibo y ese número se repite entre rutas, así que un
 * adjunto anterior a la fecha del recibo casi seguro es de otro recibo con el mismo número.
 */
function fechaAdjunto(nombre: string): Date | null {
  const m = nombre.match(/(\d{10})-\d+\.\w+$/);
  return m ? new Date(Number(m[1]) * 1000) : null;
}

function fmtMoney(val: string) {
  const num = parseFloat(val.replace(/,/g, ''));
  return isNaN(num) ? val : `C$ ${formatCurrency(num)}`;
}

export default function ReciboModal({ recibo, onClose }: Props) {
  const items = recibo.order_list ? parseItems(recibo.order_list) : [];
  const [imagenes, setImagenes] = useState<{ url: string; name: string }[]>([]);
  const [imgIndex, setImgIndex] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [lightbox, setLightbox] = useState(false);
  const [errorImagenes, setErrorImagenes] = useState(false);
  // Índices de imágenes cuya URL no cargó (archivo inexistente o enlace vencido)
  const [rotas, setRotas] = useState<Set<number>>(new Set());
  const closeRef = useRef<HTMLButtonElement>(null);

  const cargarImagenes = useCallback(() => {
    setCargando(true);
    setErrorImagenes(false);
    setRotas(new Set());
    fetch(`/api/imagenes?id_recibo=${encodeURIComponent(recibo.recibo)}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => {
        setImagenes(data.imagenes || []);
        setImgIndex(0);
      })
      // Antes una falla se mostraba como "Sin imágenes"
      .catch(() => { setImagenes([]); setErrorImagenes(true); })
      .finally(() => setCargando(false));
  }, [recibo.recibo]);

  useEffect(() => { cargarImagenes(); }, [cargarImagenes]);

  // Foco al botón Cerrar al abrir y de vuelta al botón que abrió el recibo al cerrar
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => prevFocus?.focus?.();
  }, []);

  const actual = imagenes[imgIndex];
  const fechaImg = actual ? fechaAdjunto(actual.name) : null;
  const fechaRecibo = new Date(recibo.fecha_recibo);
  const adjuntoAnterior = !!fechaImg && !isNaN(fechaRecibo.getTime()) && fechaImg.getTime() < fechaRecibo.getTime() - 24 * 60 * 60 * 1000;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (lightbox) setLightbox(false);
      else onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightbox, onClose]);

  const titleId = `recibo-modal-title-${recibo.id}`;
  const detailHeads = ['FACTURA', 'VALOR FACTURA', 'VALOR N/C', 'RETENCIÓN', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO', 'TIPO'];

  return (
    <div className="modal-backdrop flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet flex max-h-[90vh] w-full max-w-5xl flex-col"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <p className="eyebrow mb-1">Recibo</p>
            <h2 id={titleId} className="num text-[28px] font-bold leading-none text-royal">{recibo.recibo}</h2>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Cerrar">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" strokeLinecap="round"/></svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-mist/50 p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper px-4 py-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-royal font-display text-sm font-bold text-white" aria-hidden="true">
                  {recibo.name_cliente.split(' ').slice(0,2).map(w => w[0]).join('').toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="break-words font-display text-[15px] font-bold leading-tight text-navy">{recibo.name_cliente}</p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Cód. <span className="num text-[13px]">{recibo.cod_cliente.replace(/[-\s]+$/g, '')}</span> &nbsp;·&nbsp; {recibo.ruta}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-line bg-paper px-4 py-3">
                  <p className="eyebrow mb-1">Total</p>
                  <p className="num text-[26px] font-bold leading-none text-navy">C$ {recibo.order_total || '0.00'}</p>
                </div>
                <div className="rounded-2xl border border-line bg-paper px-4 py-3">
                  <p className="eyebrow mb-1">Fecha</p>
                  <p className="num text-[22px] font-semibold leading-none text-ink">{formatDate(recibo.fecha_recibo)}</p>
                </div>
              </div>

              {recibo.comment?.trim() && (
                <div className="rounded-2xl border border-line bg-mist px-4 py-3">
                  <p className="eyebrow mb-1">En concepto de</p>
                  <p className="text-[15px] font-semibold text-ink">{recibo.comment.trim()}</p>
                </div>
              )}

              {items.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
                  <table className="data-table text-xs!">
                    <caption className="sr-only">Detalle de facturas</caption>
                    <thead>
                      <tr>
                        {detailHeads.map((h, i) => (
                          <th key={h} scope="col" className={`px-3! py-2! ${i === 0 ? '' : i === 7 ? 'text-center!' : 'text-right!'}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, i) => (
                        <tr key={i}>
                          <td className="num whitespace-nowrap px-3! py-2! text-[13px] font-semibold">{item.FACTURA}</td>
                          <td className="num whitespace-nowrap px-3! py-2! text-right text-[13px]">{fmtMoney(item['VALOR FACTURA'])}</td>
                          <td className="num whitespace-nowrap px-3! py-2! text-right text-[13px]">{fmtMoney(item['VALOR N/C'])}</td>
                          <td className="num whitespace-nowrap px-3! py-2! text-right text-[13px]">{fmtMoney(item['RETENCION'])}</td>
                          <td className="num whitespace-nowrap px-3! py-2! text-right text-[13px]">{fmtMoney(item['DESCUENTO'])}</td>
                          <td className="num whitespace-nowrap px-3! py-2! text-right text-[13px] font-semibold text-navy!">{fmtMoney(item['VALOR RECIBIDO'])}</td>
                          <td className="num whitespace-nowrap px-3! py-2! text-right text-[13px]">{fmtMoney(item['SALDO'])}</td>
                          <td className="whitespace-nowrap px-3! py-2! text-center text-[11px] font-bold tracking-wide">{item.TIPO}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {items.length === 0 && (
                <div className="rounded-2xl border border-line bg-paper px-4 py-3">
                  <p className="eyebrow mb-2">Detalle de facturas</p>
                  <p className="text-sm text-ink-soft">Sin datos</p>
                </div>
              )}
            </div>

            <div>
              <p className="eyebrow mb-2">Imágenes del recibo</p>
              <div className="overflow-hidden rounded-2xl border border-line bg-paper" style={{ minHeight: 300 }}>
                {cargando ? (
                  <div className="flex items-center justify-center" style={{ height: 300 }} role="status" aria-live="polite">
                    <div className="spinner h-8! w-8!" aria-hidden="true"></div>
                    <span className="sr-only">Cargando imágenes…</span>
                  </div>
                ) : errorImagenes ? (
                  <div className="flex items-center justify-center p-4" style={{ minHeight: 300 }}>
                    <ErrorCarga variante="plano" mensaje="No se pudieron cargar las imágenes del recibo." onReintentar={cargarImagenes} />
                  </div>
                ) : imagenes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 text-sm text-ink-soft" style={{ height: 300 }}>
                    <svg className="h-8 w-8 text-silver" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    Sin imágenes
                  </div>
                ) : (
                  <div className="flex flex-col" style={{ height: 400 }}>
                    <div className="relative flex min-h-0 flex-1 items-center justify-center bg-mist">
                      {rotas.has(imgIndex) ? (
                        <div className="flex flex-col items-center gap-2 px-6 text-center text-sm text-ink-soft" role="alert">
                          <svg className="h-8 w-8 text-danger" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 4l18 16" strokeLinecap="round" /></svg>
                          <p className="font-semibold text-ink">No se pudo mostrar esta imagen.</p>
                          <p>El archivo no está en el almacenamiento o el enlace venció.</p>
                          <button type="button" onClick={cargarImagenes} className="btn btn-line btn-sm mt-1">Reintentar</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setLightbox(true)}
                          className="flex h-full w-full cursor-zoom-in items-center justify-center"
                          aria-label={`Ampliar imagen ${imgIndex + 1} de ${imagenes.length}`}
                        >
                          <img
                            src={actual.url}
                            alt={actual.name}
                            onError={() => setRotas(prev => new Set(prev).add(imgIndex))}
                            className="max-h-full max-w-full object-contain"
                          />
                        </button>
                      )}
                      {imagenes.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setImgIndex(i => (i - 1 + imagenes.length) % imagenes.length); }}
                            className="absolute left-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-paper/90 text-royal shadow-md transition-colors duration-200 ease-[var(--ease-fluid)] hover:bg-paper hover:text-navy"
                            aria-label="Imagen anterior"
                          >
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setImgIndex(i => (i + 1) % imagenes.length); }}
                            className="absolute right-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-paper/90 text-royal shadow-md transition-colors duration-200 ease-[var(--ease-fluid)] hover:bg-paper hover:text-navy"
                            aria-label="Imagen siguiente"
                          >
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                          </button>
                        </>
                      )}
                    </div>
                    {adjuntoAnterior && fechaImg && (
                      <p className="border-t border-line bg-warning-soft px-3 py-2 text-xs font-medium text-ink" role="note">
                        Esta imagen se subió el <span className="num text-[13px] font-semibold">{formatDate(fechaImg.toISOString())}</span>, antes que el recibo. Puede ser de otro recibo con el mismo número en otra ruta.
                      </p>
                    )}
                    <div className="flex items-center justify-between border-t border-line bg-paper px-3 py-2">
                      <span className="truncate text-xs text-ink-soft">{imagenes[imgIndex].name}</span>
                      <span className="num ml-2 shrink-0 text-sm font-semibold text-royal">{imgIndex + 1} / {imagenes.length}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-6 pb-6 pt-4">
          <button type="button" onClick={onClose} className="btn btn-line">Cerrar</button>
        </div>
      </div>
      {lightbox && !rotas.has(imgIndex) && (
        <div
          className="fixed inset-0 z-[60] flex cursor-zoom-out items-center justify-center bg-[#1b2766]/95 dark:bg-[#03061a]/95 p-4 [animation:fade-only_200ms_ease_both]"
          onClick={() => setLightbox(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Imagen ampliada: ${imagenes[imgIndex].name}`}
        >
          <button
            type="button"
            onClick={() => setLightbox(false)}
            className="btn btn-icon absolute right-4 top-4 bg-white/10 text-white hover:bg-white/20"
            aria-label="Cerrar imagen ampliada"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" strokeLinecap="round"/></svg>
          </button>
          <img
            src={imagenes[imgIndex].url}
            alt={imagenes[imgIndex].name}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      )}
    </div>
  );
}
