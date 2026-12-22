import { useMemo, useState } from 'react';
import { Minus, Plus, Printer, Search, Trash2 } from 'lucide-react';
import type { Medicine, Sale, SaleItem } from '../types';
import {
  calculateBillTotals,
  calculateLineGst,
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  getExpiryBucket,
} from '../utils/inventory';

interface BillLine {
  medicineRecordId: string;
  quantity: number;
  gstPercent: number;
}

interface BillingViewProps {
  medicines: Medicine[];
  sales: Sale[];
  onCreateSale: (payload: {
    lines: { medicineRecordId: string; quantity: number; gstPercent: number }[];
    customerName: string;
    customerPhone: string;
    paymentMode: 'Cash' | 'UPI' | 'Card';
  }) => { sale: Sale | null; error?: string };
  onViewInvoice: (sale: Sale) => void;
}

export function BillingView({
  medicines,
  sales,
  onCreateSale,
  onViewInvoice,
}: BillingViewProps) {
  const [search, setSearch] = useState('');
  const [billLines, setBillLines] = useState<BillLine[]>([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | 'Card'>('UPI');
  const [error, setError] = useState<string | null>(null);

  const searchableMedicines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.medicineId.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q)
      );
    });
  }, [medicines, search]);

  const addMedicineToBill = (med: Medicine) => {
    setError(null);
    const bucket = getExpiryBucket(med.expiryDate);
    if (bucket === 'expired') {
      setError(`Blocked: ${med.name} (Batch ${med.batchNumber}) expired on ${formatDateIN(med.expiryDate)}.`);
      return;
    }
    if (med.quantity <= 0) {
      setError(`Blocked: ${med.name} is out of stock.`);
      return;
    }
    setBillLines((prev) => {
      const existing = prev.find((l) => l.medicineRecordId === med.id);
      if (existing) {
        if (existing.quantity >= med.quantity) {
          setError(`Only ${med.quantity} ${med.unitType}(s) of ${med.name} are available.`);
          return prev;
        }
        return prev.map((l) =>
          l.medicineRecordId === med.id
            ? { ...l, quantity: l.quantity + 1 }
            : l
        );
      }
      return [
        ...prev,
        { medicineRecordId: med.id, quantity: 1, gstPercent: med.gstPercent },
      ];
    });
  };

  const updateQty = (medId: string, nextQty: number) => {
    const med = medicines.find((m) => m.id === medId);
    if (!med) return;
    setError(null);
    if (nextQty <= 0) {
      setBillLines((prev) => prev.filter((l) => l.medicineRecordId !== medId));
      return;
    }
    if (nextQty > med.quantity) {
      setError(`Maximum available stock for ${med.name} is ${med.quantity}.`);
      return;
    }
    setBillLines((prev) =>
      prev.map((l) =>
        l.medicineRecordId === medId ? { ...l, quantity: nextQty } : l
      )
    );
  };

  const updateGst = (medId: string, rawGst: string) => {
    const parsed = Number.parseFloat(rawGst);
    const safeGst = Number.isNaN(parsed) ? 0 : Math.min(28, Math.max(0, parsed));
    setBillLines((prev) =>
      prev.map((l) =>
        l.medicineRecordId === medId ? { ...l, gstPercent: safeGst } : l
      )
    );
  };

  const computedItems: SaleItem[] = useMemo(() => {
    return billLines
      .map((line) => {
        const med = medicines.find((m) => m.id === line.medicineRecordId);
        if (!med) return null;
        const gst = calculateLineGst(med.sellingPrice, line.quantity, line.gstPercent);
        return {
          medicineRecordId: med.id,
          medicineId: med.medicineId,
          name: med.name,
          batchNumber: med.batchNumber,
          hsnCode: med.hsnCode,
          unitType: med.unitType,
          quantity: line.quantity,
          unitPrice: med.sellingPrice,
          gstPercent: line.gstPercent,
          ...gst,
        };
      })
      .filter((item): item is SaleItem => item !== null);
  }, [billLines, medicines]);

  const totals = calculateBillTotals(computedItems);

  const handleCheckout = () => {
    setError(null);
    if (computedItems.length === 0) {
      setError('Add at least one medicine to generate a bill.');
      return;
    }
    const res = onCreateSale({
      lines: billLines,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim(),
      paymentMode,
    });
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.sale) {
      setBillLines([]);
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      onViewInvoice(res.sale);
    }
  };

  const sortedSales = useMemo(
    () => [...sales].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [sales]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Sales &amp; Billing
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Create multi-item INR bills with configurable GST breakdown, automatic stock deduction, and printable invoices.
        </p>
      </div>

      {error && (
        <div className="px-4 py-2.5 text-xs font-medium text-danger bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Medicine Selector */}
        <section className="xl:col-span-6 bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="p-4 border-b border-line">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medicine by name, ID, or batch..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-surface"
              />
            </div>
          </div>

          <div className="divide-y divide-line max-h-[500px] overflow-y-auto">
            {searchableMedicines.map((med) => {
              const bucket = getExpiryBucket(med.expiryDate);
              const isExpired = bucket === 'expired';
              const outOfStock = med.quantity <= 0;
              const disabled = isExpired || outOfStock;

              return (
                <div
                  key={med.id}
                  className={`px-5 py-3 flex items-center justify-between gap-4 ${
                    isExpired ? 'bg-red-50/40' : 'hover:bg-surface-muted/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-ink truncate">
                      {med.name}
                    </div>
                    <div className="text-xs text-ink-muted font-mono tabular-nums mt-0.5">
                      {med.medicineId} · {med.batchNumber} · GST {med.gstPercent}%
                    </div>
                    <div className="text-[11px] mt-0.5 tabular-nums">
                      {isExpired ? (
                        <span className="text-danger font-medium">
                          Expired {formatDateIN(med.expiryDate)} — blocked
                        </span>
                      ) : outOfStock ? (
                        <span className="text-danger font-medium">Out of stock</span>
                      ) : (
                        <span className={bucket !== 'valid' ? 'text-warn' : 'text-ink-muted'}>
                          {med.quantity} {med.unitType} left · Exp {formatDateIN(med.expiryDate)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-medium text-ink tabular-nums">
                      {formatINR(med.sellingPrice)}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => addMedicineToBill(med)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft rounded-lg hover:bg-accent/15 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Current Bill Builder */}
        <section className="xl:col-span-6 bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="px-5 py-4 border-b border-line flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">Current Bill</h2>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              {computedItems.length} line item{computedItems.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-ink-secondary">Customer Name</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-ink-secondary">Phone (optional)</span>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="mt-1 w-full px-3 py-1.5 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-ink-secondary">Payment Mode</span>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as 'Cash' | 'UPI' | 'Card')}
                  className="mt-1 w-full px-3 py-1.5 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
              </label>
            </div>

            {computedItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-ink-muted border border-dashed border-line rounded-lg">
                Select unexpired medicines from the left panel to add them to this bill.
              </div>
            ) : (
              <div className="divide-y divide-line border-t border-b border-line">
                {computedItems.map((item) => {
                  const med = medicines.find((m) => m.id === item.medicineRecordId);
                  return (
                    <div key={item.medicineRecordId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-ink truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-ink-muted font-mono tabular-nums">
                          {formatINR(item.unitPrice)} / {item.unitType} · Batch {item.batchNumber}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center border border-line rounded-lg bg-canvas">
                          <button
                            type="button"
                            onClick={() => updateQty(item.medicineRecordId, item.quantity - 1)}
                            className="p-1.5 text-ink-secondary hover:text-ink cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-8 text-center font-mono text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={med ? item.quantity >= med.quantity : false}
                            onClick={() => updateQty(item.medicineRecordId, item.quantity + 1)}
                            className="p-1.5 text-ink-secondary hover:text-ink disabled:opacity-35 cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <label className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                          GST
                          <input
                            type="number"
                            min={0}
                            max={28}
                            step="1"
                            value={item.gstPercent}
                            onChange={(e) => updateGst(item.medicineRecordId, e.target.value)}
                            className="w-12 px-1.5 py-1 text-xs font-mono tabular-nums text-ink bg-canvas border border-line rounded-md text-right"
                          />
                          %
                        </label>

                        <span className="w-20 text-right font-mono text-xs font-semibold text-ink tabular-nums">
                          {formatINR(item.lineTotal)}
                        </span>

                        <button
                          type="button"
                          onClick={() => updateQty(item.medicineRecordId, 0)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1 text-ink-muted hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5 text-xs pt-1">
              <div className="flex justify-between text-ink-secondary">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>CGST (configurable split)</span>
                <span className="font-mono tabular-nums">{formatINR(totals.cgstAmount)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>SGST (configurable split)</span>
                <span className="font-mono tabular-nums">{formatINR(totals.sgstAmount)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-ink pt-2 border-t border-line">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              disabled={computedItems.length === 0}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-accent hover:bg-accent-hover disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
            >
              Generate Invoice &amp; Deduct Stock
            </button>

            <p className="text-[11px] text-ink-muted">
              GST breakdown is configurable for demonstration and is not certified as GST-compliant invoicing.
            </p>
          </div>
        </section>
      </div>

      {/* Complete Sales History */}
      <section className="bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Sales &amp; Invoice History</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Click any invoice to preview or print it.
            </p>
          </div>
          <span className="text-xs font-mono text-ink-muted tabular-nums">
            {sortedSales.length} invoices
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                <th className="py-2.5 pl-5 pr-3">Invoice</th>
                <th className="py-2.5 px-3">Date &amp; Time</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Payment</th>
                <th className="py-2.5 px-3 text-right">Subtotal</th>
                <th className="py-2.5 px-3 text-right">GST</th>
                <th className="py-2.5 px-3 text-right">Grand Total</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Print</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {sortedSales.map((sale) => (
                <tr key={sale.id} className="hover:bg-surface-muted/40 transition-colors">
                  <td className="py-3 pl-5 pr-3 font-mono text-xs font-medium text-accent tabular-nums whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onViewInvoice(sale)}
                      className="hover:underline cursor-pointer"
                    >
                      {sale.invoiceNumber}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                    {formatDateTimeIN(sale.date)}
                  </td>
                  <td className="py-3 px-3">
                    <div className="text-xs font-medium text-ink">{sale.customerName}</div>
                    <div className="text-[11px] font-mono text-ink-muted tabular-nums">
                      {sale.items.length} item{sale.items.length === 1 ? '' : 's'}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-secondary whitespace-nowrap">
                    {sale.paymentMode}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                    {formatINR(sale.subtotal)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                    {formatINR(sale.totalGst)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-ink tabular-nums whitespace-nowrap">
                    {formatINR(sale.grandTotal)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onViewInvoice(sale)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Invoice
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
