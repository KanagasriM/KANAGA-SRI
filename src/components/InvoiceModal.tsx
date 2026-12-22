import { Printer, X } from 'lucide-react';
import type { PharmacyProfile, Sale } from '../types';
import { formatDateTimeIN, formatINR } from '../utils/inventory';

interface InvoiceModalProps {
  sale: Sale | null;
  pharmacy: PharmacyProfile;
  onClose: () => void;
}

export function InvoiceModal({ sale, pharmacy, onClose }: InvoiceModalProps) {
  if (!sale) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px] print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
    >
      <div className="w-full max-w-2xl bg-surface border border-line rounded-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col print-surface">
        {/* Modal toolbar (hidden on print) */}
        <div className="no-print flex items-center justify-between px-6 py-3.5 border-b border-line bg-surface-muted/50">
          <span className="text-xs font-medium text-ink-secondary">
            Invoice Preview · {sale.invoiceNumber}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Invoice
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-1.5 text-ink-muted hover:text-ink rounded-lg hover:bg-surface-muted cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable invoice body */}
        <div className="overflow-y-auto p-6 sm:p-8 space-y-6 text-ink">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-line pb-5">
            <div>
              <h2 id="invoice-modal-title" className="text-xl font-bold text-ink">
                {pharmacy.name}
              </h2>
              <p className="text-xs text-ink-secondary mt-1 max-w-xs">
                {pharmacy.address}
              </p>
              <p className="text-xs font-mono text-ink-secondary mt-0.5 tabular-nums">
                Phone: {pharmacy.phone}
              </p>
            </div>
            <div className="sm:text-right">
              <div className="text-xs font-medium text-ink-muted">Invoice Number</div>
              <div className="font-mono text-base font-semibold text-ink tabular-nums">
                {sale.invoiceNumber}
              </div>
              <div className="text-xs text-ink-secondary mt-1 tabular-nums">
                Date: {formatDateTimeIN(sale.date)}
              </div>
              <div className="text-xs text-ink-secondary">
                Payment: {sale.paymentMode}
              </div>
            </div>
          </div>

          <div className="text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-surface-muted/60 border border-line rounded-lg px-4 py-3">
            <div>
              <span className="text-ink-muted">Customer: </span>
              <span className="font-medium text-ink">{sale.customerName}</span>
            </div>
            <div className="font-mono text-ink-secondary tabular-nums">
              {sale.customerPhone || 'No contact provided'}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted font-medium">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 px-2">Medicine</th>
                  <th className="py-2 px-2">Batch / HSN</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 px-2 text-right">Rate (₹)</th>
                  <th className="py-2 px-2 text-right">GST%</th>
                  <th className="py-2 pl-2 text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sale.items.map((item, idx) => (
                  <tr key={`${item.medicineId}-${idx}`}>
                    <td className="py-2.5 pr-2 font-mono text-ink-muted tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2 font-medium text-ink">
                      {item.name}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-ink-secondary tabular-nums">
                      {item.batchNumber}
                      <div className="text-[10px] text-ink-muted">HSN {item.hsnCode}</div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {item.quantity} {item.unitType}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatINR(item.unitPrice)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {item.gstPercent}%
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-medium text-ink tabular-nums">
                      {formatINR(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end border-t border-line pt-4">
            <div className="w-full max-w-xs space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-secondary">Subtotal</span>
                <span className="font-mono tabular-nums text-ink">{formatINR(sale.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">CGST (configurable split)</span>
                <span className="font-mono tabular-nums text-ink">{formatINR(sale.cgstAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">SGST (configurable split)</span>
                <span className="font-mono tabular-nums text-ink">{formatINR(sale.sgstAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Total GST</span>
                <span className="font-mono tabular-nums text-ink">{formatINR(sale.totalGst)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-line text-sm font-semibold text-ink">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatINR(sale.grandTotal)}</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-ink-muted border-t border-line pt-4">
            {pharmacy.gstNote}
          </p>
        </div>
      </div>
    </div>
  );
}
