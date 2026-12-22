import { useEffect, useState } from 'react';
import {
  BarChart3,
  FileCode2,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  ReceiptText,
  Truck,
  X,
} from 'lucide-react';
import { BillingView } from './components/BillingView';
import { InventoryView } from './components/InventoryView';
import { InvoiceModal } from './components/InvoiceModal';
import { MedicineModal } from './components/MedicineModal';
import { OverviewView } from './components/OverviewView';
import { PythonProjectView } from './components/PythonProjectView';
import { ReportsView } from './components/ReportsView';
import { StockActionModal } from './components/StockActionModal';
import { SuppliersView } from './components/SuppliersView';
import {
  createSampleMedicines,
  createSampleMovements,
  createSampleSales,
  createSampleSuppliers,
  DEFAULT_PHARMACY_PROFILE,
} from './data/samplePharmacyData';
import type {
  Medicine,
  MedicineCategory,
  NavSection,
  Sale,
  SaleItem,
  StockMovement,
  SupplierRecord,
  UnitType,
} from './types';
import {
  calculateBillTotals,
  calculateLineGst,
  computeDashboardMetrics,
  generateId,
  generateInvoiceNumber,
  getExpiryBucket,
  MEDICINE_CATEGORIES,
  migrateLegacyV1Medicine,
  parseCsvLine,
  roundMoney,
  UNIT_TYPES,
} from './utils/inventory';

const STORAGE_KEYS = {
  medicinesV2: 'rxshelf_medicines_v2',
  medicinesLegacyV1: 'rxshelf_medicines_v1',
  suppliersV2: 'rxshelf_suppliers_v2',
  salesV2: 'rxshelf_sales_v2',
  movementsV2: 'rxshelf_movements_v2',
};

function loadMedicines(): Medicine[] {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEYS.medicinesV2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Medicine[];
      }
    }
    // Preserve any existing v1 browser data by migrating non-destructively
    const rawV1 = localStorage.getItem(STORAGE_KEYS.medicinesLegacyV1);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      if (Array.isArray(parsedV1) && parsedV1.length > 0) {
        const migrated = parsedV1
          .map((item) => migrateLegacyV1Medicine(item as Record<string, unknown>))
          .filter((item): item is Medicine => item !== null);
        if (migrated.length > 0) {
          return migrated;
        }
      }
    }
  } catch {
    // Fallback to Indian starter dataset
  }
  return createSampleMedicines();
}

function loadSuppliers(): SupplierRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.suppliersV2);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as SupplierRecord[];
    }
  } catch {
    // ignore
  }
  return createSampleSuppliers();
}

function loadSales(initialMedicines: Medicine[]): Sale[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.salesV2);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Sale[];
    }
  } catch {
    // ignore
  }
  return createSampleSales(initialMedicines);
}

function loadMovements(initialSales: Sale[]): StockMovement[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.movementsV2);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StockMovement[];
    }
  } catch {
    // ignore
  }
  return createSampleMovements(initialSales);
}

export default function App() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [medicines, setMedicines] = useState<Medicine[]>(loadMedicines);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>(loadSuppliers);
  const [sales, setSales] = useState<Sale[]>(() => loadSales(loadMedicines()));
  const [movements, setMovements] = useState<StockMovement[]>(() =>
    loadMovements(loadSales(loadMedicines()))
  );

  const [medicineModalOpen, setMedicineModalOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [stockTarget, setStockTarget] = useState<{
    medicine: Medicine;
    mode: 'dispense' | 'restock';
  } | null>(null);
  const [activeInvoice, setActiveInvoice] = useState<Sale | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.medicinesV2, JSON.stringify(medicines));
    } catch {
      // ignore storage errors
    }
  }, [medicines]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.suppliersV2, JSON.stringify(suppliers));
    } catch {
      // ignore
    }
  }, [suppliers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.salesV2, JSON.stringify(sales));
    } catch {
      // ignore
    }
  }, [sales]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.movementsV2, JSON.stringify(movements));
    } catch {
      // ignore
    }
  }, [movements]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const metrics = computeDashboardMetrics(medicines, sales);
  const showNotice = (message: string) => setToast(message);

  const handleOpenAdd = () => {
    setEditingMedicine(null);
    setMedicineModalOpen(true);
  };

  const handleOpenEdit = (medicine: Medicine) => {
    setEditingMedicine(medicine);
    setMedicineModalOpen(true);
  };

  const handleSaveMedicine = (
    data: Omit<Medicine, 'id' | 'updatedAt'>,
    existingId?: string
  ) => {
    const now = new Date().toISOString();

    // Ensure supplier link stays synchronized
    if (
      data.supplierName &&
      !suppliers.some((s) => s.name.toLowerCase() === data.supplierName.toLowerCase())
    ) {
      setSuppliers((prev) => [
        ...prev,
        {
          id: generateId('sup'),
          name: data.supplierName,
          contact: data.supplierContact,
          city: 'India',
          email: '',
          notes: 'Added via medicine form',
        },
      ]);
    }

    if (existingId) {
      setMedicines((prev) =>
        prev.map((m) =>
          m.id === existingId ? { ...data, id: existingId, updatedAt: now } : m
        )
      );
      showNotice(`Updated ${data.name} (${data.medicineId}).`);
    } else {
      const id = generateId('med');
      setMedicines((prev) => [{ ...data, id, updatedAt: now }, ...prev]);
      if (data.quantity > 0) {
        setMovements((prev) => [
          {
            id: generateId('mov'),
            timestamp: now,
            type: 'restock',
            medicineRecordId: id,
            medicineId: data.medicineId,
            medicineName: data.name,
            batchNumber: data.batchNumber,
            quantityDelta: data.quantity,
            unitPrice: data.purchasePrice,
            totalValue: roundMoney(data.quantity * data.purchasePrice),
            reference: 'OPEN-STK',
            note: 'Opening stock recorded',
          },
          ...prev,
        ]);
      }
      showNotice(`Added ${data.name} (${data.medicineId}) to inventory.`);
    }
  };

  const handleDeleteMedicine = (medicine: Medicine) => {
    setMedicines((prev) => prev.filter((m) => m.id !== medicine.id));
    showNotice(`Deleted ${medicine.name} (${medicine.medicineId}).`);
  };

  const handleConfirmStockAction = ({
    medicine,
    mode,
    quantity,
    note,
    newBatch,
    newExpiry,
  }: {
    medicine: Medicine;
    mode: 'dispense' | 'restock';
    quantity: number;
    note: string;
    newBatch?: string;
    newExpiry?: string;
  }) => {
    const now = new Date().toISOString();
    const delta = mode === 'restock' ? quantity : -quantity;
    const unitVal = mode === 'restock' ? medicine.purchasePrice : medicine.sellingPrice;
    const batch = newBatch ?? medicine.batchNumber;
    const expiry = newExpiry ?? medicine.expiryDate;

    setMedicines((prev) =>
      prev.map((m) =>
        m.id === medicine.id
          ? {
              ...m,
              quantity: Math.max(0, m.quantity + delta),
              batchNumber: batch,
              expiryDate: expiry,
              updatedAt: now,
            }
          : m
      )
    );

    setMovements((prev) => [
      {
        id: generateId('mov'),
        timestamp: now,
        type: mode === 'restock' ? 'restock' : 'sale',
        medicineRecordId: medicine.id,
        medicineId: medicine.medicineId,
        medicineName: medicine.name,
        batchNumber: batch,
        quantityDelta: delta,
        unitPrice: unitVal,
        totalValue: roundMoney(quantity * unitVal),
        reference: mode === 'restock' ? `PO-${Date.now().toString().slice(-4)}` : `ADJ-${Date.now().toString().slice(-4)}`,
        note: note || (mode === 'restock' ? 'Batch stock updated' : 'Manual dispense'),
      },
      ...prev,
    ]);

    showNotice(
      mode === 'restock'
        ? `Updated ${medicine.name} (+${quantity} ${medicine.unitType}).`
        : `Dispensed ${quantity} ${medicine.unitType} of ${medicine.name}.`
    );
  };

  const handleWriteOffExpired = (medicine: Medicine) => {
    if (medicine.quantity <= 0) return;
    const now = new Date().toISOString();
    const qty = medicine.quantity;
    setMedicines((prev) =>
      prev.map((m) => (m.id === medicine.id ? { ...m, quantity: 0, updatedAt: now } : m))
    );
    setMovements((prev) => [
      {
        id: generateId('mov'),
        timestamp: now,
        type: 'expired_removal',
        medicineRecordId: medicine.id,
        medicineId: medicine.medicineId,
        medicineName: medicine.name,
        batchNumber: medicine.batchNumber,
        quantityDelta: -qty,
        unitPrice: medicine.purchasePrice,
        totalValue: roundMoney(qty * medicine.purchasePrice),
        reference: `EXP-${Date.now().toString().slice(-4)}`,
        note: `Expired batch ${medicine.batchNumber} written off`,
      },
      ...prev,
    ]);
    showNotice(`Wrote off ${qty} expired ${medicine.unitType}(s) of ${medicine.name}.`);
  };

  const handleCreateSale = ({
    lines,
    customerName,
    customerPhone,
    paymentMode,
  }: {
    lines: { medicineRecordId: string; quantity: number; gstPercent: number }[];
    customerName: string;
    customerPhone: string;
    paymentMode: 'Cash' | 'UPI' | 'Card';
  }): { sale: Sale | null; error?: string } => {
    const now = new Date().toISOString();
    const saleItems: SaleItem[] = [];

    for (const line of lines) {
      const med = medicines.find((m) => m.id === line.medicineRecordId);
      if (!med) return { sale: null, error: 'A selected medicine no longer exists.' };
      if (getExpiryBucket(med.expiryDate) === 'expired') {
        return { sale: null, error: `Cannot bill expired medicine: ${med.name}.` };
      }
      if (line.quantity <= 0 || line.quantity > med.quantity) {
        return {
          sale: null,
          error: `Insufficient stock for ${med.name}: available ${med.quantity}.`,
        };
      }
      const gst = calculateLineGst(med.sellingPrice, line.quantity, line.gstPercent);
      saleItems.push({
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
      });
    }

    const totals = calculateBillTotals(saleItems);
    const invoiceNumber = generateInvoiceNumber(sales);
    const sale: Sale = {
      id: generateId('sale'),
      invoiceNumber,
      date: now,
      customerName,
      customerPhone,
      paymentMode,
      ...totals,
      items: saleItems,
    };

    const deductMap = new Map(lines.map((l) => [l.medicineRecordId, l.quantity]));
    setMedicines((prev) =>
      prev.map((m) => {
        const deduct = deductMap.get(m.id);
        return deduct ? { ...m, quantity: m.quantity - deduct, updatedAt: now } : m;
      })
    );
    setSales((prev) => [sale, ...prev]);
    setMovements((prev) => [
      ...saleItems.map((item, idx) => ({
        id: generateId(`mov${idx}`),
        timestamp: now,
        type: 'sale' as const,
        medicineRecordId: item.medicineRecordId,
        medicineId: item.medicineId,
        medicineName: item.name,
        batchNumber: item.batchNumber,
        quantityDelta: -item.quantity,
        unitPrice: item.unitPrice,
        totalValue: item.lineTotal,
        reference: invoiceNumber,
        note: `Billed to ${customerName} (${paymentMode})`,
      })),
      ...prev,
    ]);

    showNotice(`Generated invoice ${invoiceNumber} and updated stock.`);
    return { sale };
  };

  const handleImportCsvText = (csvText: string): { imported: number; error?: string } => {
    const rawLines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.length < 2) {
      return { imported: 0, error: 'CSV must contain a header row and at least one medicine row.' };
    }
    const headers = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase());
    const idx = (key: string) => headers.indexOf(key);
    const idCol = idx('medicine_id') !== -1 ? idx('medicine_id') : idx('sku');
    if (idCol === -1 || idx('name') === -1 || idx('quantity') === -1) {
      return {
        imported: 0,
        error: 'CSV requires at least medicine_id (or sku), name, and quantity columns.',
      };
    }

    const now = new Date().toISOString();
    const nextList = [...medicines];
    let imported = 0;

    for (let i = 1; i < rawLines.length; i += 1) {
      const cells = parseCsvLine(rawLines[i]);
      const medId = (cells[idCol] ?? '').trim().toUpperCase();
      const name = (cells[idx('name')] ?? '').trim();
      if (!medId || !name) continue;

      const rawCat = (cells[idx('category')] ?? '').trim();
      const category: MedicineCategory = MEDICINE_CATEGORIES.includes(rawCat as MedicineCategory)
        ? (rawCat as MedicineCategory)
        : 'Other';

      const rawUnit = (cells[idx('unit_type')] ?? '').trim();
      const unitType: UnitType = UNIT_TYPES.includes(rawUnit as UnitType)
        ? (rawUnit as UnitType)
        : 'Strip';

      const existingIdx = nextList.findIndex((m) => m.medicineId.toUpperCase() === medId);
      const record: Medicine = {
        id: existingIdx >= 0 ? nextList[existingIdx].id : generateId('med'),
        medicineId: medId,
        name,
        category,
        batchNumber: (cells[idx('batch_number')] ?? '').trim() || 'IMP-01',
        manufacturingDate:
          /^\d{4}-\d{2}-\d{2}$/.test((cells[idx('manufacturing_date')] ?? '').trim())
            ? cells[idx('manufacturing_date')].trim()
            : '2026-01-01',
        expiryDate:
          /^\d{4}-\d{2}-\d{2}$/.test((cells[idx('expiry_date')] ?? '').trim())
            ? cells[idx('expiry_date')].trim()
            : '2027-12-31',
        purchasePrice: Math.max(
          0,
          Number.parseFloat(cells[idx('purchase_price') !== -1 ? idx('purchase_price') : idx('unit_cost')] ?? '0') || 0
        ),
        sellingPrice: Math.max(
          0,
          Number.parseFloat(cells[idx('selling_price') !== -1 ? idx('selling_price') : idx('unit_price')] ?? '0') || 0
        ),
        quantity: Math.max(0, Number.parseInt(cells[idx('quantity')] ?? '0', 10) || 0),
        minStockLevel: Math.max(
          0,
          Number.parseInt(cells[idx('min_stock_level') !== -1 ? idx('min_stock_level') : idx('reorder_level')] ?? '15', 10) || 15
        ),
        supplierName:
          (cells[idx('supplier_name') !== -1 ? idx('supplier_name') : idx('manufacturer')] ?? '').trim() ||
          'Apollo Health Distributors',
        supplierContact: (cells[idx('supplier_contact')] ?? '').trim() || '+91 98401 22410',
        hsnCode: (cells[idx('hsn_code')] ?? '').trim() || '30049099',
        gstPercent: Math.min(28, Math.max(0, Number.parseFloat(cells[idx('gst_percent')] ?? '12') || 12)),
        unitType,
        updatedAt: now,
      };

      if (existingIdx >= 0) nextList[existingIdx] = record;
      else nextList.push(record);
      imported += 1;
    }

    if (imported === 0) return { imported: 0, error: 'No valid medicine rows found.' };
    setMedicines(nextList);
    return { imported };
  };

  const handleResetSampleData = () => {
    const freshMeds = createSampleMedicines();
    const freshSales = createSampleSales(freshMeds);
    setMedicines(freshMeds);
    setSuppliers(createSampleSuppliers());
    setSales(freshSales);
    setMovements(createSampleMovements(freshSales));
  };

  const handleAddSupplier = (sup: Omit<SupplierRecord, 'id'>) => {
    setSuppliers((prev) => [...prev, { ...sup, id: generateId('sup') }]);
    showNotice(`Added supplier ${sup.name}.`);
  };

  const navItems: {
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      count: metrics.alertMedicines.length || undefined,
    },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'billing', label: 'Billing & Sales', icon: ReceiptText },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'suppliers', label: 'Suppliers', icon: Truck },
    { id: 'python', label: 'Python Backend', icon: FileCode2 },
  ];

  const sectionTitleMap: Record<NavSection, string> = {
    dashboard: 'Dashboard',
    inventory: 'Inventory',
    billing: 'Billing & Sales',
    reports: 'Reports',
    suppliers: 'Suppliers',
    python: 'Python Backend',
  };

  const navigate = (target: NavSection) => {
    setSection(target);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-surface border-r border-line sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-line">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            RxShelf
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-muted'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="font-mono text-xs tabular-nums text-warn font-semibold">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-line text-[11px] text-ink-muted leading-relaxed">
          Web demo uses <span className="font-mono">localStorage</span> (INR). Download the standalone Python + SQLite backend in <span className="font-medium text-ink-secondary">Python Backend</span>.
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-ink/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-surface h-full flex flex-col border-r border-line">
            <div className="h-16 px-5 flex items-center justify-between border-b border-line">
              <span className="font-display text-lg font-bold tracking-tight text-ink">RxShelf</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-accent-soft text-accent'
                        : 'text-ink-secondary hover:text-ink hover:bg-surface-muted'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span className="font-mono text-xs tabular-nums text-warn">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print h-16 bg-surface border-b border-line px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-ink-secondary hover:text-ink rounded-lg hover:bg-surface-muted cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-ink-muted whitespace-nowrap shrink-0 hidden sm:inline">
                RxShelf India
              </span>
              <span aria-hidden="true" className="text-line-strong hidden sm:inline">
                /
              </span>
              <span className="font-medium text-ink truncate">
                {sectionTitleMap[section]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-accent rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Medicine
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto">
          {section === 'dashboard' && (
            <OverviewView
              medicines={medicines}
              sales={sales}
              onNavigate={navigate}
              onAddMedicine={handleOpenAdd}
              onQuickAction={(medicine, mode) => setStockTarget({ medicine, mode })}
              onWriteOffExpired={handleWriteOffExpired}
              onViewInvoice={(sale) => setActiveInvoice(sale)}
            />
          )}

          {section === 'inventory' && (
            <InventoryView
              medicines={medicines}
              onAddMedicine={handleOpenAdd}
              onEditMedicine={handleOpenEdit}
              onDeleteMedicine={handleDeleteMedicine}
              onQuickAction={(medicine, mode) => setStockTarget({ medicine, mode })}
              onImportCsvText={handleImportCsvText}
              onResetSampleData={handleResetSampleData}
            />
          )}

          {section === 'billing' && (
            <BillingView
              medicines={medicines}
              sales={sales}
              onCreateSale={handleCreateSale}
              onViewInvoice={(sale) => setActiveInvoice(sale)}
            />
          )}

          {section === 'reports' && (
            <ReportsView medicines={medicines} sales={sales} />
          )}

          {section === 'suppliers' && (
            <SuppliersView
              suppliers={suppliers}
              medicines={medicines}
              onAddSupplier={handleAddSupplier}
            />
          )}

          {section === 'python' && (
            <PythonProjectView medicines={medicines} sales={sales} />
          )}
        </main>
      </div>

      {/* Modals */}
      <MedicineModal
        open={medicineModalOpen}
        editingMedicine={editingMedicine}
        existingMedicines={medicines}
        suppliers={suppliers}
        onClose={() => setMedicineModalOpen(false)}
        onSave={handleSaveMedicine}
      />

      <StockActionModal
        medicine={stockTarget?.medicine ?? null}
        mode={stockTarget?.mode ?? 'restock'}
        onClose={() => setStockTarget(null)}
        onConfirm={handleConfirmStockAction}
      />

      <InvoiceModal
        sale={activeInvoice}
        pharmacy={DEFAULT_PHARMACY_PROFILE}
        onClose={() => setActiveInvoice(null)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-ink text-white text-xs font-medium rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
