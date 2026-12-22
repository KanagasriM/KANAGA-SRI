import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Medicine } from '../types';
import {
  buildInventoryCsv,
  daysUntilExpiry,
  expiryBucketLabel,
  formatDateIN,
  formatINR,
  getExpiryBucket,
  getStockHealth,
  MEDICINE_CATEGORIES,
  stockHealthLabel,
  triggerTextDownload,
} from '../utils/inventory';

type StatusFilter =
  | 'all'
  | 'expired'
  | '30d'
  | '60d'
  | '90d'
  | 'low_stock'
  | 'out_of_stock'
  | 'healthy';

type SortKey = 'name' | 'medicineId' | 'quantity' | 'sellingPrice' | 'expiryDate';

interface InventoryViewProps {
  medicines: Medicine[];
  onAddMedicine: () => void;
  onEditMedicine: (medicine: Medicine) => void;
  onDeleteMedicine: (medicine: Medicine) => void;
  onQuickAction: (medicine: Medicine, mode: 'restock' | 'dispense') => void;
  onImportCsvText: (csvText: string) => { imported: number; error?: string };
  onResetSampleData: () => void;
}

export function InventoryView({
  medicines,
  onAddMedicine,
  onEditMedicine,
  onDeleteMedicine,
  onQuickAction,
  onImportCsvText,
  onResetSampleData,
}: InventoryViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Medicine | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = medicines.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      const stock = getStockHealth(m);
      const bucket = getExpiryBucket(m.expiryDate);

      if (statusFilter === 'expired' && bucket !== 'expired') return false;
      if (statusFilter === '30d' && bucket !== '30d') return false;
      if (statusFilter === '60d' && bucket !== '30d' && bucket !== '60d') return false;
      if (
        statusFilter === '90d' &&
        bucket !== '30d' &&
        bucket !== '60d' &&
        bucket !== '90d'
      ) {
        return false;
      }
      if (statusFilter === 'low_stock' && stock !== 'low_stock') return false;
      if (statusFilter === 'out_of_stock' && stock !== 'out_of_stock') return false;
      if (statusFilter === 'healthy' && (stock !== 'in_stock' || bucket !== 'valid')) {
        return false;
      }

      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.medicineId.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q) ||
        m.supplierName.toLowerCase().includes(q) ||
        m.hsnCode.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'medicineId':
          cmp = a.medicineId.localeCompare(b.medicineId);
          break;
        case 'quantity':
          cmp = a.quantity - b.quantity;
          break;
        case 'sellingPrice':
          cmp = a.sellingPrice - b.sellingPrice;
          break;
        case 'expiryDate':
          cmp = daysUntilExpiry(a.expiryDate) - daysUntilExpiry(b.expiryDate);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [medicines, query, category, statusFilter, sortKey, sortDir]);

  const handleExportCsv = () => {
    const csv = buildInventoryCsv(filtered);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerTextDownload(`rxshelf_inventory_${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    setFeedback(`Exported ${filtered.length} medicines to CSV.`);
  };

  const handleImportFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = onImportCsvText(text);
      if (result.error) {
        setFeedback(`Import failed: ${result.error}`);
      } else {
        setFeedback(`Imported ${result.imported} medicine records from ${file.name}.`);
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const filterButtons: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'expired', label: 'Expired' },
    { id: '30d', label: '≤ 30d' },
    { id: '60d', label: '≤ 60d' },
    { id: '90d', label: '≤ 90d' },
    { id: 'low_stock', label: 'Low stock' },
    { id: 'out_of_stock', label: 'Out' },
    { id: 'healthy', label: 'Healthy' },
  ];

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1" />
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Medicine Inventory
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage batches, HSN/GST settings, suppliers, expiry alerts, and CSV backups in INR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onAddMedicine}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-accent rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Medicine
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 bg-accent-soft border border-accent/20 rounded-lg text-xs text-accent">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-medium hover:underline cursor-pointer whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
        <div className="p-4 border-b border-line space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by medicine name, ID, batch, HSN, or supplier..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-surface"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="px-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
            >
              <option value="all">All categories</option>
              {MEDICINE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-muted rounded-lg">
              {filterButtons.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setStatusFilter(btn.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === btn.id
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs text-ink-muted">
              <span className="tabular-nums">
                Showing {filtered.length} of {medicines.length}
              </span>
              {confirmReset ? (
                <span className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetSampleData();
                      setConfirmReset(false);
                      setFeedback('Reset demo inventory, sales, and suppliers to Indian pharmacy defaults.');
                    }}
                    className="font-medium text-danger hover:underline cursor-pointer"
                  >
                    Confirm reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="text-ink-secondary hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 text-ink-secondary hover:text-ink cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset demo
                </button>
              )}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-sm font-medium text-ink">
              No medicines match your current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
                setStatusFilter('all');
              }}
              className="mt-4 px-3.5 py-1.5 text-xs font-medium text-accent bg-accent-soft rounded-lg hover:bg-accent/15 cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                  <th className="py-2.5 pl-5 pr-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('medicineId')}
                      className="hover:text-ink cursor-pointer whitespace-nowrap"
                    >
                      ID{renderSortIcon('medicineId')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="hover:text-ink cursor-pointer whitespace-nowrap"
                    >
                      Medicine / Batch{renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">HSN / GST</th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('quantity')}
                      className="hover:text-ink cursor-pointer whitespace-nowrap"
                    >
                      Stock{renderSortIcon('quantity')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('sellingPrice')}
                      className="hover:text-ink cursor-pointer whitespace-nowrap"
                    >
                      Price (INR){renderSortIcon('sellingPrice')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('expiryDate')}
                      className="hover:text-ink cursor-pointer whitespace-nowrap"
                    >
                      Mfg / Expiry{renderSortIcon('expiryDate')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Supplier</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {filtered.map((med) => {
                  const stock = getStockHealth(med);
                  const bucket = getExpiryBucket(med.expiryDate);

                  return (
                    <tr
                      key={med.id}
                      className={`transition-colors ${
                        bucket === 'expired'
                          ? 'bg-red-50/40 hover:bg-red-50/70'
                          : 'hover:bg-surface-muted/40'
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                        {med.medicineId}
                      </td>
                      <td className="py-3 px-3 min-w-[210px]">
                        <div className="font-medium text-ink">{med.name}</div>
                        <div className="text-xs text-ink-muted mt-0.5 font-mono tabular-nums">
                          <span className="font-sans">{med.category}</span>
                          <span aria-hidden="true" className="mx-1.5 font-sans">·</span>
                          {med.batchNumber}
                          <span aria-hidden="true" className="mx-1.5 font-sans">·</span>
                          <span className="font-sans">{med.unitType}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-xs tabular-nums">
                        <div className="text-ink">{med.hsnCode}</div>
                        <div className="text-ink-muted">GST {med.gstPercent}%</div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div
                          className={`font-mono text-xs tabular-nums ${
                            stock === 'out_of_stock'
                              ? 'text-danger font-semibold'
                              : stock === 'low_stock'
                                ? 'text-warn font-semibold'
                                : 'text-ink font-medium'
                          }`}
                        >
                          {med.quantity} / {med.minStockLevel}
                        </div>
                        <div
                          className={`text-[11px] ${
                            stock === 'out_of_stock'
                              ? 'text-danger'
                              : stock === 'low_stock'
                                ? 'text-warn'
                                : 'text-ok'
                          }`}
                        >
                          {stockHealthLabel(stock)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <div className="text-ink font-medium">
                          {formatINR(med.sellingPrice)}
                        </div>
                        <div className="text-ink-muted">
                          Buy {formatINR(med.purchasePrice)}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-xs font-mono text-ink tabular-nums">
                          {formatDateIN(med.expiryDate)}
                        </div>
                        <div
                          className={`text-[11px] tabular-nums ${
                            bucket === 'expired'
                              ? 'text-danger font-medium'
                              : bucket !== 'valid'
                                ? 'text-warn'
                                : 'text-ink-muted'
                          }`}
                        >
                          {bucket === 'valid'
                            ? `Mfg ${formatDateIN(med.manufacturingDate)}`
                            : expiryBucketLabel(med.expiryDate)}
                        </div>
                      </td>
                      <td className="py-3 px-3 min-w-[160px]">
                        <div className="text-xs text-ink truncate max-w-[175px]">
                          {med.supplierName}
                        </div>
                        <div className="text-[11px] font-mono text-ink-muted tabular-nums">
                          {med.supplierContact}
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onQuickAction(med, 'restock')}
                            className="text-xs font-medium text-accent hover:text-accent-hover cursor-pointer"
                          >
                            Stock
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditMedicine(med)}
                            aria-label={`Edit ${med.name}`}
                            className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(med)}
                            aria-label={`Delete ${med.name}`}
                            className="p-1 text-ink-muted hover:text-danger cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete confirmation modal (replaces window.confirm) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-surface border border-line rounded-xl p-5 shadow-lg space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Delete Medicine?</h2>
              <p className="mt-1.5 text-sm text-ink-secondary">
                Remove <span className="font-medium text-ink">{deleteTarget.name}</span> ({deleteTarget.medicineId}, Batch {deleteTarget.batchNumber}) from inventory?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteMedicine(deleteTarget);
                  setDeleteTarget(null);
                }}
                className="px-3.5 py-2 text-xs font-medium text-white bg-danger hover:bg-red-800 rounded-lg cursor-pointer"
              >
                Delete Medicine
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
