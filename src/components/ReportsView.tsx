import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import type { Medicine, Sale } from '../types';
import {
  buildInventoryCsv,
  buildSalesCsv,
  computeDashboardMetrics,
  expiryBucketLabel,
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  getExpiryBucket,
  getStockHealth,
  isSameLocalDay,
  isSameLocalMonth,
  roundMoney,
  triggerTextDownload,
} from '../utils/inventory';

type ReportTab =
  | 'daily_sales'
  | 'weekly_sales'
  | 'monthly_sales'
  | 'inventory'
  | 'low_stock'
  | 'expired'
  | 'expiring';

interface ReportsViewProps {
  medicines: Medicine[];
  sales: Sale[];
}

export function ReportsView({ medicines, sales }: ReportsViewProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>('monthly_sales');
  const metrics = useMemo(() => computeDashboardMetrics(medicines, sales), [medicines, sales]);

  const now = new Date();
  const weekCutoff = new Date();
  weekCutoff.setDate(weekCutoff.getDate() - 6);
  weekCutoff.setHours(0, 0, 0, 0);

  const dailySales = sales.filter((s) => isSameLocalDay(s.date, now));
  const weeklySales = sales.filter((s) => new Date(s.date) >= weekCutoff);
  const monthlySales = sales.filter((s) => isSameLocalMonth(s.date, now));

  const lowStockMeds = medicines.filter((m) => getStockHealth(m) !== 'in_stock');
  const expiredMeds = medicines.filter((m) => getExpiryBucket(m.expiryDate) === 'expired');
  const expiringMeds = medicines.filter((m) => {
    const b = getExpiryBucket(m.expiryDate);
    return b === '30d' || b === '60d' || b === '90d';
  });

  const isSalesTab =
    activeTab === 'daily_sales' ||
    activeTab === 'weekly_sales' ||
    activeTab === 'monthly_sales';

  const currentSales =
    activeTab === 'daily_sales'
      ? dailySales
      : activeTab === 'weekly_sales'
        ? weeklySales
        : monthlySales;

  const currentMeds =
    activeTab === 'low_stock'
      ? lowStockMeds
      : activeTab === 'expired'
        ? expiredMeds
        : activeTab === 'expiring'
          ? expiringMeds
          : medicines;

  const salesTotals = useMemo(() => {
    const subtotal = roundMoney(currentSales.reduce((s, x) => s + x.subtotal, 0));
    const gst = roundMoney(currentSales.reduce((s, x) => s + x.totalGst, 0));
    const revenue = roundMoney(currentSales.reduce((s, x) => s + x.grandTotal, 0));
    return { subtotal, gst, revenue };
  }, [currentSales]);

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (isSalesTab) {
      triggerTextDownload(
        `rxshelf_${activeTab}_${stamp}.csv`,
        buildSalesCsv(currentSales),
        'text/csv;charset=utf-8'
      );
    } else {
      triggerTextDownload(
        `rxshelf_${activeTab}_${stamp}.csv`,
        buildInventoryCsv(currentMeds),
        'text/csv;charset=utf-8'
      );
    }
  };

  const tabs: { id: ReportTab; label: string }[] = [
    { id: 'daily_sales', label: 'Daily Sales' },
    { id: 'weekly_sales', label: 'Weekly Sales' },
    { id: 'monthly_sales', label: 'Monthly Sales' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'low_stock', label: 'Low Stock' },
    { id: 'expired', label: 'Expired' },
    { id: 'expiring', label: 'Expiring (≤90d)' },
  ];

  const totalAllRevenue = roundMoney(sales.reduce((s, x) => s + x.grandTotal, 0));
  const totalAllGst = roundMoney(sales.reduce((s, x) => s + x.totalGst, 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Live reports generated strictly from your current medicines and sales invoices.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Valuation & Revenue summary cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-line rounded-xl p-4">
          <div className="text-xs font-medium text-ink-muted">Inventory Purchase Value</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
            {formatINR(metrics.purchaseStockValue)}
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums">
            {metrics.totalUnits.toLocaleString('en-IN')} units across {metrics.totalMedicines} SKUs
          </div>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <div className="text-xs font-medium text-ink-muted">Inventory Selling Value</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
            {formatINR(metrics.sellingStockValue)}
          </div>
          <div className="mt-1 text-xs text-ok font-medium tabular-nums">
            Est. margin {formatINR(metrics.sellingStockValue - metrics.purchaseStockValue)}
          </div>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <div className="text-xs font-medium text-ink-muted">All-Time Sales Revenue</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
            {formatINR(totalAllRevenue)}
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums">
            {sales.length} invoices recorded
          </div>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <div className="text-xs font-medium text-ink-muted">GST Collected (Demo)</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
            {formatINR(totalAllGst)}
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums">
            CGST / SGST split 50:50
          </div>
        </div>
      </section>

      <section className="bg-surface border border-line rounded-xl overflow-hidden print-surface">
        <div className="p-4 border-b border-line no-print">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-muted rounded-lg w-fit">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2 bg-surface-muted/40 text-xs">
          <span className="font-semibold text-ink">
            {tabs.find((t) => t.id === activeTab)?.label} Report
          </span>
          {isSalesTab ? (
            <span className="font-mono text-ink-secondary tabular-nums">
              {currentSales.length} bills · Subtotal {formatINR(salesTotals.subtotal)} · GST {formatINR(salesTotals.gst)} · Total {formatINR(salesTotals.revenue)}
            </span>
          ) : (
            <span className="font-mono text-ink-secondary tabular-nums">
              {currentMeds.length} medicines · Stock Value {formatINR(currentMeds.reduce((s, m) => s + m.quantity * m.sellingPrice, 0))}
            </span>
          )}
        </div>

        {isSalesTab ? (
          currentSales.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-ink-muted">
              No sales invoices recorded in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                    <th className="py-2.5 pl-5 pr-3">Invoice</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Payment</th>
                    <th className="py-2.5 px-3 text-right">Subtotal</th>
                    <th className="py-2.5 px-3 text-right">GST</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Grand Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {currentSales.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pl-5 pr-3 font-mono text-xs text-ink tabular-nums whitespace-nowrap">
                        {s.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                        {formatDateTimeIN(s.date)}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-ink">{s.customerName}</td>
                      <td className="py-2.5 px-3 text-xs text-ink-secondary">{s.paymentMode}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                        {formatINR(s.subtotal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                        {formatINR(s.totalGst)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatINR(s.grandTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : currentMeds.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-ink-muted">
            No medicines fall into this report category.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                  <th className="py-2.5 pl-5 pr-3">ID</th>
                  <th className="py-2.5 px-3">Medicine</th>
                  <th className="py-2.5 px-3">Category / Batch</th>
                  <th className="py-2.5 px-3 text-right">Qty / Min</th>
                  <th className="py-2.5 px-3">Expiry</th>
                  <th className="py-2.5 px-3 text-right">Rate (₹)</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Value (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {currentMeds.map((m) => {
                  const bucket = getExpiryBucket(m.expiryDate);
                  return (
                    <tr key={m.id}>
                      <td className="py-2.5 pl-5 pr-3 font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                        {m.medicineId}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-ink">{m.name}</td>
                      <td className="py-2.5 px-3 text-xs text-ink-secondary">
                        {m.category} · <span className="font-mono">{m.batchNumber}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                        {m.quantity} / {m.minStockLevel}
                      </td>
                      <td className="py-2.5 px-3 text-xs tabular-nums whitespace-nowrap">
                        <span className={bucket === 'expired' ? 'text-danger font-medium' : bucket !== 'valid' ? 'text-warn' : 'text-ink-secondary'}>
                          {formatDateIN(m.expiryDate)} · {expiryBucketLabel(m.expiryDate)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                        {formatINR(m.sellingPrice)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatINR(m.quantity * m.sellingPrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
