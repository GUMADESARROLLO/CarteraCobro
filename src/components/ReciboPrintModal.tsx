import { useState, useEffect, useRef } from 'react';
import { addToast } from './Toast';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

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
  status: string;
}

interface Props {
  recibos: Recibo[];
  rutaFiltro: string;
  vendedorFiltro: string;
  onClose: () => void;
}

function formatCurrency(value: number) {
  return 'C$ ' + new Intl.NumberFormat('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function formatDate(dateStr: string) {
  // 'YYYY-MM-DD' (all=1) se formatea tal cual: new Date() lo tomaría como UTC y restaría un día en Nicaragua
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function parseItems(orderList: string): Record<string, string>[] {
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
      TIPO_RAW: (parts[8] || parts[7]) ?? '',
    };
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

export default function ReciboPrintModal({ recibos: recibosRaw, rutaFiltro, vendedorFiltro, onClose }: Props) {
  const [nota, setNota] = useState('');
  const recibos = [...recibosRaw].sort((a, b) => a.recibo.localeCompare(b.recibo, undefined, { numeric: true }));

  const allItems: Record<string, string>[] = recibos.flatMap((r) => {
    const items: Record<string, string>[] = r.order_list ? parseItems(r.order_list) : [];
    return items.map((item) => ({ ...item }));
  });
  const granTotal = allItems.reduce((s, i) => s + (parseFloat(i['VALOR RECIBIDO']) || 0), 0);

  // Formato del resumen de SAC: escala de grises, A4, cuadrícula común de 8 columnas
  function fechaHora(d: Date) {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function renderCabecera(doc: jsPDF) {
    const pageW = doc.internal.pageSize.getWidth();
    doc.setTextColor(0, 0, 0);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('RECIBOS PAGADOS:', pageW / 2, 20, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('EJECUTIVO:', 14, 30);
    doc.setFont('helvetica', 'normal');
    doc.text(vendedorFiltro || '—', 14 + doc.getTextWidth('EJECUTIVO: ') + 1, 30);

    const xFecha = pageW / 2 + 10;
    doc.setFont('helvetica', 'bold');
    doc.text('FECHA:', xFecha, 30);
    doc.setFont('helvetica', 'normal');
    doc.text(fechaHora(new Date()), xFecha + doc.getTextWidth('FECHA: ') + 1, 30);

    doc.setFont('helvetica', 'bold');
    doc.text('RUTA:', 14, 35);
    doc.setFont('helvetica', 'normal');
    doc.text(rutaFiltro || '—', 14 + doc.getTextWidth('RUTA: ') + 1, 35);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('DETALLE DE RECIBOS DE PAGADOS', pageW / 2, 47, { align: 'center' });
  }

  function generarPDF() {
    try {
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 14;

      const grisCabecera: [number, number, number] = [217, 217, 217];
      const grisFila: [number, number, number] = [242, 242, 242];
      const blanco: [number, number, number] = [255, 255, 255];
      const negro: [number, number, number] = [0, 0, 0];

      const detailHead = ['FACTURA', 'VALOR FACTURA', 'VALOR N/C', 'RETENCION', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO', 'TIPO'];
      const moneyCols = new Set(['VALOR FACTURA', 'VALOR N/C', 'RETENCION', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO']);
      const conPrefijo = (t: string) => (/^C\$/.test(t.trim()) ? t.trim() : `C$ ${t.trim() || '0.00'}`);

      renderCabecera(doc);

      let totalRecibidoGeneral = 0;
      const body: any[] = [];

      recibos.forEach((r, idx) => {
        const items = r.order_list ? parseItems(r.order_list) : [];
        const valorRecibido = items.reduce((s, i) => s + (parseFloat(i['VALOR RECIBIDO']) || 0), 0);
        totalRecibidoGeneral += valorRecibido;
        const anulado = r.status === '4';
        // En los anulados el nombre del cliente no existe: se muestra el motivo de anulación
        const nombre = anulado && r.comment?.trim() ? r.comment.trim() : r.name_cliente;

        const filaRecibo = { fillColor: grisFila, minCellHeight: 12, valign: 'middle' as const };
        body.push([
          { content: String(idx + 1), styles: { ...filaRecibo, fontStyle: 'bold' } },
          { content: formatDate(r.fecha_recibo), styles: filaRecibo },
          { content: r.recibo, styles: filaRecibo },
          { content: nombre, colSpan: 3, styles: { ...filaRecibo, halign: 'left' } },
          { content: r.cod_cliente.replace(/[-\s]+$/g, ''), styles: filaRecibo },
          { content: conPrefijo(r.order_total || '0.00'), styles: filaRecibo },
        ]);

        if (items.length > 0) {
          body.push(detailHead.map((h) => ({
            content: h,
            styles: { fillColor: grisCabecera, fontStyle: 'bold', valign: 'middle' as const },
          })));
          for (const item of items) {
            const n = (k: string) => parseFloat(item[k]) || 0;
            // Igual que SAC: el saldo se calcula a partir de la factura, no se toma el guardado
            const saldo = Math.round((n('VALOR FACTURA') - n('VALOR N/C') - n('RETENCION') - n('DESCUENTO') - n('VALOR RECIBIDO')) * 100) / 100;
            body.push(detailHead.map((col) => {
              if (col === 'TIPO') return item.TIPO_RAW || item.TIPO || '';
              if (col === 'SALDO') return formatCurrency(saldo === 0 ? 0 : saldo);
              if (!moneyCols.has(col)) return item[col] || '';
              const num = parseFloat(item[col]);
              return isNaN(num) ? (item[col] || '') : formatCurrency(num);
            }).map((content) => ({ content, styles: { fillColor: blanco, cellPadding: { top: 0.8, bottom: 0.8, left: 1, right: 1 } } })));
          }
          body.push(detailHead.map((col) => (
            col === 'VALOR RECIBIDO'
              ? { content: formatCurrency(valorRecibido), styles: { fillColor: grisCabecera } }
              : { content: '', styles: { fillColor: blanco } }
          )));
        }

        // Separación entre recibos
        body.push([{ content: '', colSpan: 8, styles: { fillColor: blanco, minCellHeight: 6, cellPadding: 0 } }]);
      });

      autoTable(doc, {
        startY: 53,
        margin: { left: margin, right: margin, top: 14 },
        tableWidth: pageW - margin * 2,
        theme: 'plain',
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        head: [[
          'Item', 'Fecha', 'No. de Recibo pago',
          { content: 'Nombre del cliente', colSpan: 3 },
          'Codigo', 'Total C$',
        ]],
        headStyles: { fillColor: grisCabecera, textColor: negro, fontStyle: 'bold', valign: 'middle' },
        body,
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          textColor: negro,
          halign: 'center',
          cellPadding: 1.6,
          lineColor: blanco,
          lineWidth: { left: 0.5, right: 0.5 },
          overflow: 'linebreak',
        },
        columnStyles: {
          0: { cellWidth: 18 },
          1: { cellWidth: 23 },
          2: { cellWidth: 21 },
          3: { cellWidth: 22 },
          4: { cellWidth: 24 },
          5: { cellWidth: 24 },
          6: { cellWidth: 22 },
          7: { cellWidth: 28 },
        },
      });

      let y = (doc as any).lastAutoTable.finalY + 2;

      // — Pie: notas, total y firmas —
      if (y > pageH - 80) { doc.addPage(); y = 20; }

      const notasW = 100;
      const notasH = 17;
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.3);
      doc.rect(margin, y, notasW, notasH);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('Notas:', margin + notasW / 2, y + 7, { align: 'center' });
      if (nota.trim()) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(doc.splitTextToSize(nota.trim(), notasW - 6).slice(0, 2), margin + 3, y + 12);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      const totalFmt = new Intl.NumberFormat('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(totalRecibidoGeneral);
      doc.text(totalFmt, pageW - margin, y + 7, { align: 'right' });
      doc.text('TOTAL RECIBIDO C$', pageW - margin - 26, y + 7, { align: 'right' });

      const firmaY = y + notasH + 45;
      const xIzq = margin + 50;
      const xDer = pageW - margin - 50;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.2);
      doc.line(xIzq - 32, firmaY, xIzq + 32, firmaY);
      doc.line(xDer - 32, firmaY, xDer + 32, firmaY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('Entregué Conforme:', xIzq, firmaY + 4, { align: 'center' });
      doc.text('Ejecutivo de Ventas', xIzq, firmaY + 9, { align: 'center' });
      doc.text('Recibí Conforme', xDer, firmaY + 4, { align: 'center' });
      doc.text('Cartera y Cobro', xDer, firmaY + 9, { align: 'center' });

      doc.save('Resumen.pdf');
    } catch (e) {
      console.error('Error al generar PDF:', e);
      addToast('No se pudo generar el PDF. Intenta de nuevo.', 'error');
    }
  }

  const imprimirRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Foco al botón Imprimir al abrir; al cerrar vuelve al botón que abrió el reporte
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    imprimirRef.current?.focus();
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onCloseRef.current(); }
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prevFocus?.focus?.(); };
  }, []);

  const numericCols = ['VALOR FACTURA', 'VALOR N/C', 'RETENCION', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO'];
  const headLabels: Record<string, string> = { RETENCION: 'RETENCIÓN' };
  const resumenTipo = (tipo: string) => {
    const list = allItems.filter(i => i.TIPO === tipo);
    return { monto: list.reduce((s, i) => s + (parseFloat(i['VALOR RECIBIDO']) || 0), 0), cantidad: list.length };
  };
  const anulados = resumenTipo('ANULADO');
  const cancelaciones = resumenTipo('CANCELACION');
  const abonos = resumenTipo('ABONO');

  return (
    <div className="modal-backdrop flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recibo-print-title"
        className="sheet flex max-h-[90vh] w-full max-w-5xl flex-col"
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <p className="eyebrow mb-1">Reporte</p>
            <h2 id="recibo-print-title" className="page-title">Resumen de recibos</h2>
          </div>
          <div className="flex items-center gap-2">
            <button ref={imprimirRef} type="button" onClick={generarPDF} className="btn btn-primary">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M6 14h12v8H6v-8z" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Imprimir
            </button>
            <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Cerrar">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" strokeLinecap="round"/></svg>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-mist/50 p-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-line bg-paper px-5 py-4">
            <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <div><dt className="eyebrow mb-0.5 text-[10px]!">Ruta</dt><dd className="font-semibold text-ink">{rutaFiltro || '—'}</dd></div>
              <div><dt className="eyebrow mb-0.5 text-[10px]!">Vendedor</dt><dd className="font-semibold text-ink">{vendedorFiltro || '—'}</dd></div>
              <div><dt className="eyebrow mb-0.5 text-[10px]!">Fecha</dt><dd className="num text-[15px] font-semibold text-ink">{new Date().toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' })}</dd></div>
              <div><dt className="eyebrow mb-0.5 text-[10px]!">Recibos</dt><dd className="num text-[15px] font-semibold text-ink">{recibos.length.toLocaleString('es-NI')}</dd></div>
            </dl>
            <div className="text-right">
              <p className="eyebrow mb-0.5 text-[10px]!">Gran total recibido C$</p>
              <p className="num text-[30px] font-bold leading-none text-royal">{formatCurrency(granTotal)}</p>
            </div>
          </div>

          <div className="mb-2 space-y-3">
            {recibos.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-soft">Sin recibos para mostrar</p>
            ) : (
              recibos.map((r) => {
                const items = r.order_list ? parseItems(r.order_list) : [];
                const anulado = r.status === '4';
                return (
                  <div key={r.id} className={`overflow-hidden rounded-2xl border ${anulado ? 'border-danger/30 bg-danger-soft' : 'border-line bg-paper'}`}>
                    <div className={`border-b px-4 py-3 ${anulado ? 'border-danger/20' : 'border-line bg-mist'}`}>
                      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-[auto_auto_auto_minmax(0,1fr)_auto]">
                        <div><dt className="eyebrow mb-0.5 text-[10px]!">Fecha</dt><dd className="num text-[15px] font-semibold text-ink">{formatDate(r.fecha_recibo)}</dd></div>
                        <div>
                          <dt className="eyebrow mb-0.5 text-[10px]!">Núm. recibo</dt>
                          <dd className="flex flex-wrap items-center gap-2">
                            <span className="num text-[15px] font-bold text-navy">{r.recibo}</span>                          </dd>
                        </div>
                        <div><dt className="eyebrow mb-0.5 text-[10px]!">Código</dt><dd className="num text-[15px] font-semibold text-ink">{r.cod_cliente.replace(/[-\s]+$/g, '')}</dd></div>
                        <div className="col-span-2 sm:col-span-1"><dt className="eyebrow mb-0.5 text-[10px]!">Nombre del cliente</dt><dd className="break-words font-semibold leading-snug text-ink" title={r.name_cliente}>{r.name_cliente}</dd></div>
                        <div className="sm:text-right"><dt className="eyebrow mb-0.5 text-[10px]!">Total C$</dt><dd className="num whitespace-nowrap text-[17px] font-bold text-navy">{r.order_total || '0.00'}</dd></div>
                      </dl>
                    </div>
                    {items.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="data-table text-xs!">
                          <caption className="sr-only">Facturas del recibo {r.recibo}</caption>
                          <thead><tr>
                            {['FACTURA', 'VALOR FACTURA', 'VALOR N/C', 'RETENCION', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO', 'TIPO'].map(h => (
                              <th key={h} scope="col" className={`px-3! py-2! bg-paper! ${numericCols.includes(h) ? 'text-right!' : ''}`}>{headLabels[h] ?? h}</th>
                            ))}
                          </tr></thead>
                          <tbody>
                            {items.map((item, i) => (
                              <tr key={i}>{['FACTURA', ...numericCols, 'TIPO'].map(col => (
                                <td key={col} className={`whitespace-nowrap px-3! py-2! ${numericCols.includes(col) || col === 'FACTURA' ? 'num text-[13px]' : 'text-[11px] font-bold tracking-wide'}${numericCols.includes(col) ? ' text-right' : ''}${col === 'VALOR RECIBIDO' ? ' font-semibold text-navy!' : ''}`}>
                                  {numericCols.includes(col) ? (item[col] ? formatCurrency(parseFloat(item[col])) : '—') : (item[col] || '—')}
                                </td>
                              ))}</tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="shrink-0 space-y-3 border-t border-line px-6 pb-6 pt-4">
          <div>
            <label htmlFor="recibo-print-nota" className="field-label">Nota</label>
            <textarea
              id="recibo-print-nota"
              value={nota} onChange={(e) => setNota(e.target.value)} rows={2}
              className="input min-h-16! resize-none"
              placeholder="Escribe una nota para el reporte…" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <ul className="flex flex-wrap items-center gap-2" aria-label="Totales por tipo">
              <li className="badge badge-bad"><span>Anulado</span><span className="num text-[13px]">{formatCurrency(anulados.monto)} ({anulados.cantidad})</span></li>
              <li className="badge badge-ok"><span>Cancelación</span><span className="num text-[13px]">{formatCurrency(cancelaciones.monto)} ({cancelaciones.cantidad})</span></li>
              <li className="badge badge-info"><span>Abono</span><span className="num text-[13px]">{formatCurrency(abonos.monto)} ({abonos.cantidad})</span></li>
            </ul>
            <button type="button" onClick={onClose} className="btn btn-line shrink-0">Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
