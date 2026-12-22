import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Medicine, MedicineCategory, SupplierRecord, UnitType } from '../types';
import {
  generateNextMedicineId,
  GST_PRESETS,
  MEDICINE_CATEGORIES,
  UNIT_TYPES,
} from '../utils/inventory';

interface MedicineModalProps {
  open: boolean;
  editingMedicine: Medicine | null;
  existingMedicines: Medicine[];
  suppliers: SupplierRecord[];
  onClose: () => void;
  onSave: (data: Omit<Medicine, 'id' | 'updatedAt'>, existingId?: string) => void;
}

function toIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function MedicineModal({
  open,
  editingMedicine,
  existingMedicines,
  suppliers,
  onClose,
  onSave,
}: MedicineModalProps) {
  const [medicineId, setMedicineId] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MedicineCategory>('Tablets');
  const [batchNumber, setBatchNumber] = useState('');
  const [manufacturingDate, setManufacturingDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('45.00');
  const [sellingPrice, setSellingPrice] = useState('68.00');
  const [quantity, setQuantity] = useState('50');
  const [minStockLevel, setMinStockLevel] = useState('15');
  const [supplierName, setSupplierName] = useState('');
  const [supplierContact, setSupplierContact] = useState('');
  const [hsnCode, setHsnCode] = useState('30049099');
  const [gstPercent, setGstPercent] = useState('12');
  const [unitType, setUnitType] = useState<UnitType>('Strip');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (editingMedicine) {
      setMedicineId(editingMedicine.medicineId);
      setName(editingMedicine.name);
      setCategory(editingMedicine.category);
      setBatchNumber(editingMedicine.batchNumber);
      setManufacturingDate(editingMedicine.manufacturingDate);
      setExpiryDate(editingMedicine.expiryDate);
      setPurchasePrice(editingMedicine.purchasePrice.toFixed(2));
      setSellingPrice(editingMedicine.sellingPrice.toFixed(2));
      setQuantity(String(editingMedicine.quantity));
      setMinStockLevel(String(editingMedicine.minStockLevel));
      setSupplierName(editingMedicine.supplierName);
      setSupplierContact(editingMedicine.supplierContact);
      setHsnCode(editingMedicine.hsnCode);
      setGstPercent(String(editingMedicine.gstPercent));
      setUnitType(editingMedicine.unitType);
    } else {
      setMedicineId(generateNextMedicineId(existingMedicines));
      setName('');
      setCategory('Tablets');
      setBatchNumber('');
      setManufacturingDate(toIsoDate(-30));
      setExpiryDate(toIsoDate(365));
      setPurchasePrice('45.00');
      setSellingPrice('68.00');
      setQuantity('50');
      setMinStockLevel('15');
      setSupplierName(suppliers[0]?.name ?? '');
      setSupplierContact(suppliers[0]?.contact ?? '');
      setHsnCode('30049099');
      setGstPercent('12');
      setUnitType('Strip');
    }
  }, [open, editingMedicine, existingMedicines, suppliers]);

  if (!open) return null;

  const handleSupplierPick = (val: string) => {
    setSupplierName(val);
    const matched = suppliers.find(
      (s) => s.name.toLowerCase() === val.trim().toLowerCase()
    );
    if (matched && !supplierContact.trim()) {
      setSupplierContact(matched.contact);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanId = medicineId.trim().toUpperCase().replace(/\s+/g, '-');
    const cleanName = name.trim();
    const cleanBatch = batchNumber.trim().toUpperCase();
    const cleanHsn = hsnCode.trim().replace(/\s+/g, '');
    const cleanSupplier = supplierName.trim();
    const cleanContact = supplierContact.trim();

    const buy = Number.parseFloat(purchasePrice);
    const sell = Number.parseFloat(sellingPrice);
    const qty = Number.parseInt(quantity, 10);
    const minLvl = Number.parseInt(minStockLevel, 10);
    const gst = Number.parseFloat(gstPercent);

    if (!cleanId) {
      setError('Medicine ID is required.');
      return;
    }
    if (
      existingMedicines.some(
        (m) => m.medicineId.toUpperCase() === cleanId && m.id !== editingMedicine?.id
      )
    ) {
      setError(`Medicine ID ${cleanId} already exists.`);
      return;
    }
    if (!cleanName) {
      setError('Medicine name is required.');
      return;
    }
    if (!cleanBatch) {
      setError('Batch number is required.');
      return;
    }
    if (!manufacturingDate || !expiryDate) {
      setError('Manufacturing date and expiry date are required.');
      return;
    }
    if (expiryDate <= manufacturingDate) {
      setError('Expiry date must be later than manufacturing date.');
      return;
    }
    if (Number.isNaN(buy) || buy < 0 || Number.isNaN(sell) || sell < 0) {
      setError('Purchase and selling prices must be 0 or greater.');
      return;
    }
    if (Number.isNaN(qty) || qty < 0 || Number.isNaN(minLvl) || minLvl < 0) {
      setError('Quantity and minimum stock level must be whole numbers ≥ 0.');
      return;
    }
    if (!cleanSupplier) {
      setError('Supplier name is required.');
      return;
    }
    if (cleanContact) {
      const digits = cleanContact.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 13) {
        setError('Supplier contact number should have 10 to 13 digits.');
        return;
      }
    }
    if (!/^\d{4,8}$/.test(cleanHsn)) {
      setError('HSN code must be 4 to 8 numeric digits.');
      return;
    }
    if (Number.isNaN(gst) || gst < 0 || gst > 28) {
      setError('Configurable GST percentage must be between 0 and 28.');
      return;
    }

    onSave(
      {
        medicineId: cleanId,
        name: cleanName,
        category,
        batchNumber: cleanBatch,
        manufacturingDate,
        expiryDate,
        purchasePrice: Math.round(buy * 100) / 100,
        sellingPrice: Math.round(sell * 100) / 100,
        quantity: qty,
        minStockLevel: minLvl,
        supplierName: cleanSupplier,
        supplierContact: cleanContact,
        hsnCode: cleanHsn,
        gstPercent: Math.round(gst * 100) / 100,
        unitType,
      },
      editingMedicine?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="medicine-modal-title"
    >
      <div className="w-full max-w-2xl bg-surface border border-line rounded-xl overflow-hidden shadow-xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <div>
            <h2 id="medicine-modal-title" className="text-lg font-semibold text-ink">
              {editingMedicine ? 'Edit Medicine' : 'Add New Medicine'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              INR pricing, batch dates, supplier contact, configurable HSN &amp; GST.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-ink-muted hover:text-ink rounded-lg hover:bg-surface-muted cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-danger bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Medicine ID</span>
              <input
                type="text"
                value={medicineId}
                onChange={(e) => setMedicineId(e.target.value)}
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-ink-secondary">Medicine Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dolo 650 (Paracetamol)"
                required
                className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MedicineCategory)}
                className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              >
                {MEDICINE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Unit Type</span>
              <select
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as UnitType)}
                className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              >
                {UNIT_TYPES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Batch Number</span>
              <input
                type="text"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="e.g. DL26A14"
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Manufacturing Date</span>
              <input
                type="date"
                value={manufacturingDate}
                onChange={(e) => setManufacturingDate(e.target.value)}
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Expiry Date</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Purchase Price (₹)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Selling Price (₹)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Available Qty</span>
              <input
                type="number"
                min={0}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Min Stock Level</span>
              <input
                type="number"
                min={0}
                step={1}
                value={minStockLevel}
                onChange={(e) => setMinStockLevel(e.target.value)}
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Supplier Name</span>
              <input
                type="text"
                list="supplier-options"
                value={supplierName}
                onChange={(e) => handleSupplierPick(e.target.value)}
                placeholder="e.g. Apollo Health Distributors"
                required
                className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
              <datalist id="supplier-options">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Supplier Contact</span>
              <input
                type="text"
                value={supplierContact}
                onChange={(e) => setSupplierContact(e.target.value)}
                placeholder="+91 98401 22410"
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">HSN Code (Configurable)</span>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="30049099"
                required
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
              />
            </label>
            <div>
              <span className="text-xs font-medium text-ink-secondary block">
                Configurable GST %
              </span>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={28}
                  step="0.5"
                  value={gstPercent}
                  onChange={(e) => setGstPercent(e.target.value)}
                  className="w-24 px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
                />
                <div className="flex items-center gap-1">
                  {GST_PRESETS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setGstPercent(String(rate))}
                      className={`px-2 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                        Number(gstPercent) === rate
                          ? 'bg-accent-soft text-accent border-accent/30 font-semibold'
                          : 'bg-surface text-ink-secondary border-line hover:bg-surface-muted'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-ink-muted">
            Note: HSN and GST rates are configurable for academic/demo use. Always validate applicable tax classifications before production use.
          </p>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-lg cursor-pointer"
            >
              {editingMedicine ? 'Save Changes' : 'Add Medicine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
