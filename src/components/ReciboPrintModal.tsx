import { useState, useEffect } from 'react';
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
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function parseItems(orderList: string): Record<string, string>[] {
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
  const recibos = [...recibosRaw].sort((a, b) => b.recibo.localeCompare(a.recibo));

  const allItems: Record<string, string>[] = recibos.flatMap((r) => {
    const items: Record<string, string>[] = r.order_list ? parseItems(r.order_list) : [];
    return items.map((item) => ({ ...item }));
  });
  const granTotal = allItems.reduce((s, i) => s + (parseFloat(i['VALOR RECIBIDO']) || 0), 0);

  function renderCabecera(doc: jsPDF) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(27, 39, 102);
    doc.text('RECIBOS PAGADOS:', doc.internal.pageSize.getWidth() / 2, 16, { align: 'center' });

    const fechaStr = new Date().toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
    doc.setDrawColor(41, 182, 232);
    doc.setLineWidth(0.8);
    doc.line(14, 20, doc.internal.pageSize.getWidth() - 14, 20);
    doc.setTextColor(21, 32, 79);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('EJECUTIVO:', 14, 26);
    doc.setFont('helvetica', 'normal');
    doc.text(vendedorFiltro || '—', 38, 26);

    doc.setFont('helvetica', 'bold');
    doc.text('FECHA:', doc.internal.pageSize.getWidth() - 50, 26, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.text(fechaStr, doc.internal.pageSize.getWidth() - 14, 26, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text('RUTA:', 14, 33);
    doc.setFont('helvetica', 'normal');
    doc.text(rutaFiltro || '—', 30, 33);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(43, 59, 158);
    doc.text('DETALLE DE RECIBOS DE PAGADOS', doc.internal.pageSize.getWidth() / 2, 44, { align: 'center' });
    doc.setTextColor(21, 32, 79);
  }

  function generarPDF() {
    try {
      const doc = new jsPDF('p', 'mm', 'letter');
      const pageW = doc.internal.pageSize.getWidth();
      const darkHead: [number, number, number] = [43, 59, 158];   // azul rey #2b3b9e
      const whiteText: [number, number, number] = [255, 255, 255];
      const blackHead: [number, number, number] = [41, 182, 232]; // cian #29b6e8
      const navyText: [number, number, number] = [27, 39, 102];   // navy #1b2766
      let y = 52;

      renderCabecera(doc);
      let totalRecibidoGeneral = 0;
      let itemCount = 0;

      for (const r of recibos) {
        itemCount++;
        const items = r.order_list ? parseItems(r.order_list) : [];
        const valorRecibido = items.reduce((s, i) => s + (parseFloat(i['VALOR RECIBIDO']) || 0), 0);
        totalRecibidoGeneral += valorRecibido;

        if (y > 245) { doc.addPage(); y = 15; }

        // — Main recibo row (dark head, white body) —
          autoTable(doc, {
          startY: y,
          tableWidth: pageW - 20,
          margin: { left: 10 },
          head: [['Item', 'Fecha', 'No. de Recibo pago', { content: 'Nombre del cliente', colSpan: 2 }, 'Codigo', 'Total C$']],
          headStyles: { fillColor: darkHead, textColor: whiteText, fontStyle: 'bold', fontSize: 11, halign: 'center', cellPadding: 2.5 },
          body: [[
            { content: String(itemCount), styles: { halign: 'center', fontStyle: 'bold', fontSize: 11, cellPadding: 2.5 } },
            formatDate(r.fecha_recibo),
            r.recibo,
            { content: r.name_cliente, colSpan: 2, styles: { fontSize: 11, cellPadding: 2.5 } },
            r.cod_cliente.replace(/[-\s]+$/g, ''),
            r.order_total || '0.00',
          ]],
          bodyStyles: { fontSize: 11, cellPadding: 2.5 },
          columnStyles: {
            0: { cellWidth: 16, halign: 'center' },
            1: { cellWidth: 24, halign: 'center' },
            2: { cellWidth: 34, halign: 'center' },
            3: { cellWidth: 60 },
            4: { cellWidth: 7 },
            5: { cellWidth: 20, halign: 'center' },
            6: { cellWidth: 30, halign: 'right' },
          },
        });
        y = (doc as any).lastAutoTable.finalY + 2;

        // — Detail sub-table (black head, alternating rows) —
        if (items.length > 0) {
          if (y > 250) { doc.addPage(); y = 20; }

          const detailHead = ['FACTURA', 'VALOR FACTURA', 'VALOR N/C', 'RETENCION', 'DESCUENTO', 'VALOR RECIBIDO', 'SALDO', 'TIPO'];

          autoTable(doc, {
            startY: y,
            tableWidth: pageW - 20,
            margin: { left: 10 },
            head: [detailHead],
            headStyles: { fillColor: blackHead, textColor: navyText, fontStyle: 'bold', fontSize: 8, halign: 'center', cellPadding: 2 },
            body: items.map((item) => detailHead.map((col, ci) => {
              if (ci === 0 || ci === 7) return item[col] || '';
              const num = parseFloat(item[col]);
              return isNaN(num) ? (item[col] || '') : formatCurrency(num);
            })),
            bodyStyles: { fontSize: 8, cellPadding: 2 },
            alternateRowStyles: { fillColor: [242, 245, 250] },
            columnStyles: {
              0: { cellWidth: 25, halign: 'center' },
              1: { cellWidth: 30, halign: 'right' },
              2: { cellWidth: 22, halign: 'right' },
              3: { cellWidth: 22, halign: 'right' },
              4: { cellWidth: 22, halign: 'right' },
              5: { cellWidth: 30, halign: 'right' },
              6: { cellWidth: 27, halign: 'right' },
              7: { cellWidth: 18, halign: 'center' },
            },
          });
          y = (doc as any).lastAutoTable.finalY;

          // — Subtotal row for this recibo —
          autoTable(doc, {
            startY: y,
            tableWidth: pageW - 20,
            margin: { left: 10 },
            body: [['', '', '', '', '', { content: formatCurrency(valorRecibido), styles: { fillColor: [232, 235, 249], textColor: navyText, fontStyle: 'bold' } }, '', '']],
            bodyStyles: { fontSize: 11, cellPadding: 2.5, halign: 'right' },
            columnStyles: {
              0: { cellWidth: 25 },
              1: { cellWidth: 30 },
              2: { cellWidth: 22 },
              3: { cellWidth: 22 },
              4: { cellWidth: 22 },
              5: { cellWidth: 30 },
              6: { cellWidth: 27 },
              7: { cellWidth: 18 },
            },
          });
          y = (doc as any).lastAutoTable.finalY + 4;
        } else {
          y += 4;
        }
      }

      // — Footer —
      if (y > 225) { doc.addPage(); y = 20; }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(27, 39, 102);
      doc.text(`TOTAL RECIBIDO ${formatCurrency(totalRecibidoGeneral)}`, pageW - 14, y + 8, { align: 'right' });

      y += 18;
      doc.setTextColor(21, 32, 79);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('Notas:', 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(nota || '__________________________________', pageW - 28), 14, y + 5);

      y += 18;
      const firmaY = y + 16;
      doc.setFontSize(9);
      doc.text('_____________________________________', 30, firmaY);
      doc.text('_____________________________________', pageW - 30, firmaY, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text('Entregué Conforme:', 30, firmaY + 5);
      doc.text('Recibí Conforme', pageW - 30, firmaY + 5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.text('Ejecutivo de Ventas', 30, firmaY + 10);
      doc.text('Cartera y Cobro', pageW - 30, firmaY + 10, { align: 'right' });

      doc.save('reporte-recibos.pdf');
    } catch (e) { alert('Error al generar PDF: ' + e); }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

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
            <button type="button" onClick={generarPDF} className="btn btn-primary">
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
                      <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
                        <div><dt className="eyebrow mb-0.5 text-[10px]!">Fecha</dt><dd className="num text-[15px] font-semibold text-ink">{formatDate(r.fecha_recibo)}</dd></div>
                        <div>
                          <dt className="eyebrow mb-0.5 text-[10px]!">Núm. recibo</dt>
                          <dd className="flex flex-wrap items-center gap-2">
                            <span className="num text-[15px] font-bold text-navy">{r.recibo}</span>
                            {anulado && <span className="badge badge-bad">Anulado</span>}
                          </dd>
                        </div>
                        <div><dt className="eyebrow mb-0.5 text-[10px]!">Código</dt><dd className="num text-[15px] font-semibold text-ink">{r.cod_cliente.replace(/[-\s]+$/g, '')}</dd></div>
                        <div><dt className="eyebrow mb-0.5 text-[10px]!">Cliente</dt><dd className="break-words font-semibold text-ink" title={r.name_cliente}>{r.name_cliente}</dd></div>
                        <div><dt className="eyebrow mb-0.5 text-[10px]!">Total C$</dt><dd className="num text-[17px] font-bold text-navy">{r.order_total || '0.00'}</dd></div>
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
