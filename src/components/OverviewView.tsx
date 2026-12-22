import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  FileCode2,
  IndianRupee,
  Package,
  Plus,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Medicine, NavSection, Sale } from '../types';
import {
  buildMonthlySalesSeries,
  computeDashboardMetrics,
  expiryBucketLabel,
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  formatINRCompact,
  getExpiryBucket,
  getStockHealth,
  stockHealthLabel,
} from '../utils/inventory';

interface OverviewViewProps {
  medicines: Medicine[];
  sales: Sale[];
  onNavigate: (section: NavSection) => void;
  onAddMedicine: () => void;
  onQuickAction: (medicine: Medicine, mode: 'restock' | 'dispense') => void;
  onWriteOffExpired: (medicine: Medicine) => void;
  onViewInvoice: (sale: Sale) => void;
}

const PIE_COLORS = ['#15803d', '#0d9488', '#2563eb', '#d97706', '#64748b', '#94a3b8'];

export function OverviewView({
  medicines,
  sales,
  onNavigate,
  onAddMedicine,
  onQuickAction,
  onWriteOffExpired,
  onViewInvoice,
}: OverviewViewProps) {
  const metrics = computeDashboardMetrics(medicines, sales);
  const monthlySeries = buildMonthlySalesSeries(sales, 6);

  const categoryTotals = new Map<string, { count: number; value: number }>();
  for (const med of medicines) {
    const prev = categoryTotals.get(med.category) ?? { count: 0, value: 0 };
    categoryTotals.set(med.category, {
      count: prev.count + med.quantity,
      value: prev.value + med.quantity * med.sellingPrice,
    });
  }
  const categoryData = Array.from(categoryTotals.entries())
    .map(([name, stats]) => ({
      name,
      units: stats.count,
      value: Math.round(stats.value * 100) / 100,
    }))
    .sort((a, b) => b.value - a.value);

  const recentSales = [...sales]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Pharmacy Dashboard
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Live Indian Rupee inventory valuation, sales performance, and batch expiry monitoring.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ReceiptText className="w-4 h-4" />
            New Bill
          </button>
          <button
            type="button"
            onClick={() => onNavigate('python')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" />
            Python Backend
          </button>
          <button
            type="button"
            onClick={onAddMedicine}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Medicine
          </button>
        </div>
      </div>

      {/* 6 KPI cards */}
      <section
        aria-label="Key pharmacy metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4"
      >
        <div className="bg-surface border border-line rounded-xl p-4 shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Total Medicines</span>
            <Package className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {metrics.totalMedicines}
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums">
            {metrics.totalUnits.toLocaleString('en-IN')} units
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Stock Value</span>
            <IndianRupee className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-2 font-mono text-lg font-semibold text-ink tabular-nums truncate" title={formatINR(metrics.sellingStockValue)}>
            {formatINR(metrics.sellingStockValue)}
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums truncate">
            Cost {formatINRCompact(metrics.purchaseStockValue)}
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Today&apos;s Sales</span>
            <ReceiptText className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-2 font-mono text-lg font-semibold text-ink tabular-nums truncate" title={formatINR(metrics.todaySales)}>
            {formatINR(metrics.todaySales)}
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums">
            {metrics.todayInvoiceCount} invoice{metrics.todayInvoiceCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Monthly Revenue</span>
            <TrendingUp className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-2 font-mono text-lg font-semibold text-ink tabular-nums truncate" title={formatINR(metrics.monthlyRevenue)}>
            {formatINR(metrics.monthlyRevenue)}
          </div>
          <div className="mt-1 text-xs text-ink-secondary tabular-nums">
            {metrics.monthlyInvoiceCount} bill{metrics.monthlyInvoiceCount === 1 ? '' : 's'} this month
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Low Stock</span>
            <AlertTriangle className="w-4 h-4 text-warn" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {metrics.lowStockCount + metrics.outOfStockCount}
          </div>
          <div className="mt-1 text-xs tabular-nums">
            <span className={metrics.outOfStockCount > 0 ? 'text-danger font-medium' : 'text-ink-secondary'}>
              {metrics.outOfStockCount} out
            </span>
            <span aria-hidden="true" className="mx-1 text-line-strong">·</span>
            <span className={metrics.lowStockCount > 0 ? 'text-warn font-medium' : 'text-ink-secondary'}>
              {metrics.lowStockCount} low
            </span>
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Expiring</span>
            <CalendarClock className="w-4 h-4 text-danger" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {metrics.expiredCount + metrics.totalExpiringSoon}
          </div>
          <div className="mt-1 text-xs tabular-nums">
            <span className={metrics.expiredCount > 0 ? 'text-danger font-medium' : 'text-ink-secondary'}>
              {metrics.expiredCount} exp
            </span>
            <span aria-hidden="true" className="mx-1 text-line-strong">·</span>
            <span className="text-warn font-medium">
              {metrics.expiring30Count}/{metrics.expiring60Count}/{metrics.expiring90Count}
            </span>
          </div>
        </div>
      </section>

      {/* Charts row: Monthly Sales + Category Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 bg-surface border border-line rounded-xl p-5 shadow-[0_1px_2px_rgba(15,31,24,0.03)] flex flex-col">
          <div className="flex items-baseline justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Monthly Sales Revenue
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Last 6 months calculated live from recorded billing invoices (INR).
              </p>
            </div>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              {sales.length} total bills
            </span>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e4" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#60756b', fontSize: 12 }}
                  axisLine={{ stroke: '#e2e8e4' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => formatINRCompact(v)}
                  tick={{ fill: '#60756b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: '#f0f4f2' }}
                  formatter={(value: unknown) => [formatINR(Number(value ?? 0)), 'Revenue']}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e2e8e4',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#0f1f18',
                  }}
                />
                <Bar dataKey="revenue" fill="#15803d" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-5 bg-surface border border-line rounded-xl p-5 shadow-[0_1px_2px_rgba(15,31,24,0.03)] flex flex-col">
          <div className="flex items-baseline justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Category Distribution
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Current on-shelf stock value grouped by Indian pharmacy category.
              </p>
            </div>
          </div>

          {categoryData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-ink-muted">
              No inventory categories available.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1">
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown) => [formatINR(Number(value ?? 0)), 'Stock Value']}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#e2e8e4',
                        borderRadius: 10,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 text-xs">
                {categoryData.map((entry, idx) => (
                  <div key={entry.name} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="text-ink truncate">{entry.name}</span>
                    </span>
                    <span className="font-mono text-ink-secondary tabular-nums shrink-0">
                      {formatINRCompact(entry.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom split: Expiry & Low Stock Alerts + Recent Transactions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-line">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Expiry &amp; Low-Stock Alerts
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Real calendar checks: expired, 30 / 60 / 90 days to expiry, or below minimum stock.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage stock
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {metrics.alertMedicines.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-ink-muted">
              All batches are healthy and safely within shelf life.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                    <th className="py-2.5 pl-5 pr-3">Medicine</th>
                    <th className="py-2.5 px-3 text-right">Qty / Min</th>
                    <th className="py-2.5 px-3">Expiry</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {metrics.alertMedicines.map((med) => {
                    const stock = getStockHealth(med);
                    const bucket = getExpiryBucket(med.expiryDate);
                    const isCritical = bucket === 'expired' || stock === 'out_of_stock';
                    return (
                      <tr key={med.id} className="hover:bg-surface-muted/40 transition-colors">
                        <td className="py-3 pl-5 pr-3">
                          <div className="font-medium text-ink">{med.name}</div>
                          <div className="text-xs text-ink-muted font-mono tabular-nums mt-0.5">
                            {med.medicineId} · Batch {med.batchNumber}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <span className={stock === 'out_of_stock' ? 'text-danger font-semibold' : stock === 'low_stock' ? 'text-warn font-semibold' : 'text-ink font-medium'}>
                            {med.quantity}
                          </span>
                          <span className="text-ink-muted"> / {med.minStockLevel}</span>
                          <div className={`text-[11px] font-sans ${isCritical && stock !== 'in_stock' ? 'text-danger' : stock === 'low_stock' ? 'text-warn' : 'text-ink-muted'}`}>
                            {stockHealthLabel(stock)}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-xs font-mono text-ink tabular-nums">
                            {formatDateIN(med.expiryDate)}
                          </div>
                          <div className={`text-xs ${bucket === 'expired' ? 'text-danger font-medium' : bucket === 'valid' ? 'text-ink-muted' : 'text-warn'}`}>
                            {expiryBucketLabel(med.expiryDate)}
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          {bucket === 'expired' && med.quantity > 0 ? (
                            <button
                              type="button"
                              onClick={() => onWriteOffExpired(med)}
                              className="text-xs font-medium text-danger hover:underline cursor-pointer"
                            >
                              Write off
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onQuickAction(med, 'restock')}
                              className="text-xs font-medium text-accent hover:text-accent-hover hover:underline cursor-pointer"
                            >
                              Restock
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="xl:col-span-5 bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-line">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Recent Transactions
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Latest invoices generated from the billing desk.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              Billing
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentSales.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-ink-muted">
              No sales recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {recentSales.map((sale) => (
                <div
                  key={sale.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-muted/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <button
                        type="button"
                        onClick={() => onViewInvoice(sale)}
                        className="font-mono text-xs font-medium text-accent hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {sale.invoiceNumber}
                      </button>
                      <span className="text-xs text-ink-muted">{sale.paymentMode}</span>
                    </div>
                    <div className="text-xs text-ink truncate mt-0.5">
                      {sale.customerName}
                    </div>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      {formatDateTimeIN(sale.date)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {formatINR(sale.grandTotal)}
                    </div>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      GST {formatINR(sale.totalGst)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
