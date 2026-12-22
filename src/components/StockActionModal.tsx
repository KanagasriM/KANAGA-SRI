import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Medicine } from '../types';
import { formatINR, getExpiryBucket } from '../utils/inventory';

interface StockActionModalProps {
  medicine: Medicine | null;
  mode: 'dispense' | 'restock';
  onClose: () => void;
  onConfirm: (payload: {
    medicine: Medicine;
    mode: 'dispense' | 'restock';
    quantity: number;
    note: string;
    newBatch?: string;
    newExpiry?: string;
  }) => void;
}

export function StockActionModal({
  medicine,
  mode,
  onClose,
  onConfirm,
}: StockActionModalProps) {
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [newBatch, setNewBatch] = useState('');
  const [newExpiry, setNewExpiry] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!medicine) return;
    setError(null);
    setQuantity(mode === 'restock' ? String(Math.max(20, medicine.minStockLevel)) : '1');
    setNote('');
    setNewBatch(medicine.batchNumber);
    setNewExpiry(medicine.expiryDate);
  }, [medicine, mode]);

  if (!medicine) return null;

  const isExpired = getExpiryBucket(medicine.expiryDate) === 'expired';
  const qtyNum = Number.parseInt(quantity, 10) || 0;
  const projected = mode === 'restock' ? medicine.quantity + qtyNum : medicine.quantity - qtyNum;
  const unitVal = mode === 'restock' ? medicine.purchasePrice : medicine.sellingPrice;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (qtyNum <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (mode === 'dispense') {
      if (isExpired) {
        setError('Cannot dispense an expired batch. Restock with a new batch or write it off.');
        return;
      }
      if (qtyNum > medicine.quantity) {
        setError(`Only ${medicine.quantity} ${medicine.unitType}(s) available.`);
        return;
      }
    }
    onConfirm({
      medicine,
      mode,
      quantity: qtyNum,
      note: note.trim(),
      newBatch: mode === 'restock' && newBatch.trim() ? newBatch.trim().toUpperCase() : undefined,
      newExpiry: mode === 'restock' && newExpiry ? newExpiry : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-surface border border-line rounded-xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {mode === 'restock' ? 'Update / Restock Batch' : 'Dispense Stock'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 font-mono">
              {medicine.medicineId} · {medicine.name}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 text-xs font-medium text-danger bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 py-3 px-3.5 bg-canvas border border-line rounded-lg text-xs">
            <div>
              <div className="text-ink-muted">Current</div>
              <div className="font-mono font-semibold text-ink text-sm mt-0.5 tabular-nums">
                {medicine.quantity}
              </div>
            </div>
            <div>
              <div className="text-ink-muted">After Update</div>
              <div
                className={`font-mono font-semibold text-sm mt-0.5 tabular-nums ${
                  projected < 0 ? 'text-danger' : projected <= medicine.minStockLevel ? 'text-warn' : 'text-ok'
                }`}
              >
                {projected}
              </div>
            </div>
            <div>
              <div className="text-ink-muted">Value (INR)</div>
              <div className="font-mono font-semibold text-ink text-sm mt-0.5 tabular-nums">
                {formatINR(Math.max(0, qtyNum) * unitVal)}
              </div>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">
              {mode === 'restock' ? `Quantity Received (${medicine.unitType})` : `Quantity to Dispense (${medicine.unitType})`}
            </span>
            <input
              type="number"
              min={1}
              max={mode === 'dispense' ? medicine.quantity : undefined}
              step={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              autoFocus
              className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
            />
          </label>

          {mode === 'restock' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-ink-secondary">Batch Number</span>
                <input
                  type="text"
                  value={newBatch}
                  onChange={(e) => setNewBatch(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-ink-secondary">Expiry Date</span>
                <input
                  type="date"
                  value={newExpiry}
                  onChange={(e) => setNewExpiry(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
                />
              </label>
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Reference Note (optional)</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={mode === 'restock' ? 'e.g. Supplier bill #AP-441' : 'e.g. Walk-in customer'}
              className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg text-ink focus:outline-none focus:border-accent focus:bg-surface"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-surface-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-lg cursor-pointer"
            >
              {mode === 'restock' ? 'Update Stock' : 'Confirm Dispense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
