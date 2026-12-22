import type {
  ExpiryBucket,
  Medicine,
  MedicineCategory,
  Sale,
  StockHealth,
  UnitType,
} from '../types';

export const MEDICINE_CATEGORIES: MedicineCategory[] = [
  'Tablets',
  'Capsules',
  'Syrups',
  'Injections',
  'Ointments',
  'Other',
];

export const UNIT_TYPES: UnitType[] = ['Strip', 'Box', 'Bottle', 'Piece'];

export const GST_PRESETS: number[] = [0, 5, 12, 18];

/** Format numeric amount in Indian Rupees with lakh/crore grouping (e.g. ₹1,25,000.00). */
export function formatINR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/** Compact INR formatting for chart axis ticks (e.g. ₹12.5k, ₹1.2L). */
export function formatINRCompact(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Math.abs(safe) >= 100000) {
    return `₹${(safe / 100000).toFixed(1)}L`;
  }
  if (Math.abs(safe) >= 1000) {
    return `₹${(safe / 1000).toFixed(1)}k`;
  }
  return `₹${Math.round(safe)}`;
}

/** Convert YYYY-MM-DD or ISO timestamp string into DD/MM/YYYY format. */
export function formatDateIN(value: string): string {
  if (!value) return '—';
  const isoDateMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDateMatch) {
    const [, year, month, day] = isoDateMatch;
    return `${day}/${month}/${year}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Format ISO timestamp as DD/MM/YYYY, HH:MM (24-hour or AM/PM Indian style). */
export function formatDateTimeIN(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const time = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${day}/${month}/${year}, ${time}`;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Real calendar-day difference between expiryDate (YYYY-MM-DD) and today. */
export function daysUntilExpiry(expiryDate: string, referenceDate?: Date): number {
  const today = referenceDate ? new Date(referenceDate) : new Date();
  today.setHours(0, 0, 0, 0);
  const parts = expiryDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return 0;
  }
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getExpiryBucket(expiryDate: string, referenceDate?: Date): ExpiryBucket {
  const days = daysUntilExpiry(expiryDate, referenceDate);
  if (days < 0) return 'expired';
  if (days <= 30) return '30d';
  if (days <= 60) return '60d';
  if (days <= 90) return '90d';
  return 'valid';
}

export function expiryBucketLabel(expiryDate: string, referenceDate?: Date): string {
  const days = daysUntilExpiry(expiryDate, referenceDate);
  if (days < 0) return `Expired (${Math.abs(days)}d ago)`;
  if (days === 0) return 'Expires today';
  if (days <= 30) return `Expiring in ${days}d (≤30d)`;
  if (days <= 60) return `Expiring in ${days}d (≤60d)`;
  if (days <= 90) return `Expiring in ${days}d (≤90d)`;
  return `${days}d remaining`;
}

export function getStockHealth(medicine: Medicine): StockHealth {
  if (medicine.quantity <= 0) return 'out_of_stock';
  if (medicine.quantity <= medicine.minStockLevel) return 'low_stock';
  return 'in_stock';
}

export function stockHealthLabel(health: StockHealth): string {
  switch (health) {
    case 'out_of_stock':
      return 'Out of stock';
    case 'low_stock':
      return 'Low stock';
    case 'in_stock':
      return 'In stock';
  }
}

export interface GstBreakdown {
  subtotal: number;
  cgstAmount: number;
  sgstAmount: number;
  totalGst: number;
  grandTotal: number;
}

export function calculateLineGst(
  unitPrice: number,
  quantity: number,
  gstPercent: number
): { lineSubtotal: number; lineGstAmount: number; lineTotal: number } {
  const lineSubtotal = roundMoney(unitPrice * quantity);
  const lineGstAmount = roundMoney((lineSubtotal * gstPercent) / 100);
  const lineTotal = roundMoney(lineSubtotal + lineGstAmount);
  return { lineSubtotal, lineGstAmount, lineTotal };
}

export function calculateBillTotals(
  items: { lineSubtotal: number; lineGstAmount: number }[]
): GstBreakdown {
  const subtotal = roundMoney(items.reduce((sum, i) => sum + i.lineSubtotal, 0));
  const totalGst = roundMoney(items.reduce((sum, i) => sum + i.lineGstAmount, 0));
  const cgstAmount = roundMoney(totalGst / 2);
  const sgstAmount = roundMoney(totalGst - cgstAmount);
  const grandTotal = roundMoney(subtotal + totalGst);
  return { subtotal, cgstAmount, sgstAmount, totalGst, grandTotal };
}

export function generateInvoiceNumber(existingSales: Sale[]): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const prefix = `INV-${y}${m}${d}-`;

  let maxSeq = 0;
  for (const s of existingSales) {
    if (s.invoiceNumber.startsWith(prefix)) {
      const seqStr = s.invoiceNumber.slice(prefix.length);
      const num = Number.parseInt(seqStr, 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateNextMedicineId(existing: Medicine[]): string {
  let maxNum = 1000;
  for (const m of existing) {
    const match = m.medicineId.match(/(\d+)$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `MED-${maxNum + 1}`;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface DashboardMetrics {
  totalMedicines: number;
  totalUnits: number;
  purchaseStockValue: number;
  sellingStockValue: number;
  todaySales: number;
  todayInvoiceCount: number;
  monthlyRevenue: number;
  monthlyInvoiceCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  expiredCount: number;
  expiring30Count: number;
  expiring60Count: number;
  expiring90Count: number;
  totalExpiringSoon: number;
  alertMedicines: Medicine[];
}

export function isSameLocalDay(isoA: string, refDate: Date = new Date()): boolean {
  const a = new Date(isoA);
  if (Number.isNaN(a.getTime())) return false;
  return (
    a.getFullYear() === refDate.getFullYear() &&
    a.getMonth() === refDate.getMonth() &&
    a.getDate() === refDate.getDate()
  );
}

export function isSameLocalMonth(isoA: string, refDate: Date = new Date()): boolean {
  const a = new Date(isoA);
  if (Number.isNaN(a.getTime())) return false;
  return (
    a.getFullYear() === refDate.getFullYear() &&
    a.getMonth() === refDate.getMonth()
  );
}

export function computeDashboardMetrics(
  medicines: Medicine[],
  sales: Sale[]
): DashboardMetrics {
  const now = new Date();
  let totalUnits = 0;
  let purchaseStockValue = 0;
  let sellingStockValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let expiredCount = 0;
  let expiring30Count = 0;
  let expiring60Count = 0;
  let expiring90Count = 0;

  const alertMedicines: Medicine[] = [];

  for (const med of medicines) {
    totalUnits += med.quantity;
    purchaseStockValue += med.quantity * med.purchasePrice;
    sellingStockValue += med.quantity * med.sellingPrice;

    const stock = getStockHealth(med);
    const expiry = getExpiryBucket(med.expiryDate, now);

    if (stock === 'out_of_stock') outOfStockCount += 1;
    else if (stock === 'low_stock') lowStockCount += 1;

    if (expiry === 'expired') expiredCount += 1;
    else if (expiry === '30d') expiring30Count += 1;
    else if (expiry === '60d') expiring60Count += 1;
    else if (expiry === '90d') expiring90Count += 1;

    if (stock !== 'in_stock' || expiry !== 'valid') {
      alertMedicines.push(med);
    }
  }

  alertMedicines.sort((a, b) => {
    const aExp = getExpiryBucket(a.expiryDate, now) === 'expired' ? 0 : 1;
    const bExp = getExpiryBucket(b.expiryDate, now) === 'expired' ? 0 : 1;
    if (aExp !== bExp) return aExp - bExp;
    const aOut = a.quantity <= 0 ? 0 : 1;
    const bOut = b.quantity <= 0 ? 0 : 1;
    if (aOut !== bOut) return aOut - bOut;
    return daysUntilExpiry(a.expiryDate, now) - daysUntilExpiry(b.expiryDate, now);
  });

  let todaySales = 0;
  let todayInvoiceCount = 0;
  let monthlyRevenue = 0;
  let monthlyInvoiceCount = 0;

  for (const sale of sales) {
    if (isSameLocalDay(sale.date, now)) {
      todaySales += sale.grandTotal;
      todayInvoiceCount += 1;
    }
    if (isSameLocalMonth(sale.date, now)) {
      monthlyRevenue += sale.grandTotal;
      monthlyInvoiceCount += 1;
    }
  }

  return {
    totalMedicines: medicines.length,
    totalUnits,
    purchaseStockValue: roundMoney(purchaseStockValue),
    sellingStockValue: roundMoney(sellingStockValue),
    todaySales: roundMoney(todaySales),
    todayInvoiceCount,
    monthlyRevenue: roundMoney(monthlyRevenue),
    monthlyInvoiceCount,
    lowStockCount,
    outOfStockCount,
    expiredCount,
    expiring30Count,
    expiring60Count,
    expiring90Count,
    totalExpiringSoon: expiring30Count + expiring60Count + expiring90Count,
    alertMedicines,
  };
}

/** Build last 6 months revenue series directly from actual recorded sales. */
export function buildMonthlySalesSeries(
  sales: Sale[],
  monthsCount = 6
): { month: string; revenue: number; gst: number; invoices: number }[] {
  const now = new Date();
  const buckets: {
    year: number;
    monthIdx: number;
    label: string;
    revenue: number;
    gst: number;
    invoices: number;
  }[] = [];

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      year: d.getFullYear(),
      monthIdx: d.getMonth(),
      label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      revenue: 0,
      gst: 0,
      invoices: 0,
    });
  }

  for (const sale of sales) {
    const sd = new Date(sale.date);
    if (Number.isNaN(sd.getTime())) continue;
    const match = buckets.find(
      (b) => b.year === sd.getFullYear() && b.monthIdx === sd.getMonth()
    );
    if (match) {
      match.revenue = roundMoney(match.revenue + sale.grandTotal);
      match.gst = roundMoney(match.gst + sale.totalGst);
      match.invoices += 1;
    }
  }

  return buckets.map((b) => ({
    month: b.label,
    revenue: b.revenue,
    gst: b.gst,
    invoices: b.invoices,
  }));
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildInventoryCsv(medicines: Medicine[]): string {
  const headers = [
    'medicine_id',
    'name',
    'category',
    'batch_number',
    'manufacturing_date',
    'expiry_date',
    'purchase_price',
    'selling_price',
    'quantity',
    'min_stock_level',
    'supplier_name',
    'supplier_contact',
    'hsn_code',
    'gst_percent',
    'unit_type',
  ];

  const rows = medicines.map((m) =>
    [
      m.medicineId,
      m.name,
      m.category,
      m.batchNumber,
      m.manufacturingDate,
      m.expiryDate,
      m.purchasePrice.toFixed(2),
      m.sellingPrice.toFixed(2),
      m.quantity,
      m.minStockLevel,
      m.supplierName,
      m.supplierContact,
      m.hsnCode,
      m.gstPercent.toFixed(2),
      m.unitType,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function buildSalesCsv(sales: Sale[]): string {
  const headers = [
    'invoice_number',
    'date',
    'customer_name',
    'customer_phone',
    'payment_mode',
    'items_count',
    'subtotal_inr',
    'cgst_inr',
    'sgst_inr',
    'total_gst_inr',
    'grand_total_inr',
  ];

  const rows = sales.map((s) =>
    [
      s.invoiceNumber,
      formatDateTimeIN(s.date),
      s.customerName,
      s.customerPhone,
      s.paymentMode,
      s.items.reduce((sum, item) => sum + item.quantity, 0),
      s.subtotal.toFixed(2),
      s.cgstAmount.toFixed(2),
      s.sgstAmount.toFixed(2),
      s.totalGst.toFixed(2),
      s.grandTotal.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

/** Migrate legacy v1 medicine records cleanly without deleting user data. */
export function migrateLegacyV1Medicine(raw: Record<string, unknown>): Medicine | null {
  if (!raw || typeof raw !== 'object') return null;
  const oldName = String(raw.name ?? '').trim();
  if (!oldName) return null;

  const oldCat = String(raw.category ?? '').toLowerCase();
  const oldForm = String(raw.dosageForm ?? '').toLowerCase();
  let category: MedicineCategory = 'Other';
  if (oldForm.includes('tablet') || oldCat.includes('analgesic') || oldCat.includes('cardio')) category = 'Tablets';
  else if (oldForm.includes('capsule') || oldCat.includes('antibiotic')) category = 'Capsules';
  else if (oldForm.includes('syrup')) category = 'Syrups';
  else if (oldForm.includes('inject')) category = 'Injections';
  else if (oldForm.includes('cream') || oldCat.includes('derma')) category = 'Ointments';

  let unitType: UnitType = 'Strip';
  if (oldForm.includes('syrup')) unitType = 'Bottle';
  else if (oldForm.includes('inject') || oldForm.includes('cream')) unitType = 'Piece';
  else if (oldForm.includes('inhaler')) unitType = 'Box';

  const exp = String(raw.expiryDate ?? '2027-12-31');
  const mfgFallback = (() => {
    const parts = exp.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return '2026-01-01';
    return `${parts[0] - 2}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`;
  })();

  return {
    id: String(raw.id ?? generateId('med')),
    medicineId: String(raw.sku ?? raw.medicineId ?? 'MED-1001').replace(/^RX-/i, 'MED-'),
    name: oldName,
    category,
    batchNumber: String(raw.batchNumber ?? 'BCH-001'),
    manufacturingDate: String(raw.manufacturingDate ?? mfgFallback),
    expiryDate: exp,
    purchasePrice: roundMoney(Number(raw.unitCost ?? raw.purchasePrice ?? 10)),
    sellingPrice: roundMoney(Number(raw.unitPrice ?? raw.sellingPrice ?? 15)),
    quantity: Math.max(0, Number(raw.quantity ?? 0)),
    minStockLevel: Math.max(0, Number(raw.reorderLevel ?? raw.minStockLevel ?? 15)),
    supplierName: String(raw.manufacturer ?? raw.supplierName ?? 'MedPlus Distributors'),
    supplierContact: String(raw.supplierContact ?? '+91 98400 10000'),
    hsnCode: String(raw.hsnCode ?? '30049099'),
    gstPercent: Number(raw.gstPercent ?? 12),
    unitType,
    updatedAt: String(raw.updatedAt ?? new Date().toISOString()),
  };
}
