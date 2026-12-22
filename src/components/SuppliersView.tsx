import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Medicine, SupplierRecord } from '../types';
import { formatINR } from '../utils/inventory';

interface SuppliersViewProps {
  suppliers: SupplierRecord[];
  medicines: Medicine[];
  onAddSupplier: (supplier: Omit<SupplierRecord, 'id'>) => void;
}

export function SuppliersView({
  suppliers,
  medicines,
  onAddSupplier,
}: SuppliersViewProps) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [city, setCity] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const enriched = useMemo(() => {
    const names = new Set(suppliers.map((s) => s.name.toLowerCase()));
    const merged: SupplierRecord[] = [...suppliers];
    for (const m of medicines) {
      if (m.supplierName && !names.has(m.supplierName.toLowerCase())) {
        names.add(m.supplierName.toLowerCase());
        merged.push({
          id: `auto-${m.supplierName}`,
          name: m.supplierName,
          contact: m.supplierContact,
          city: '—',
          email: '—',
          notes: 'Linked via medicine record',
        });
      }
    }

    return merged.map((sup) => {
      const linked = medicines.filter(
        (m) => m.supplierName.toLowerCase() === sup.name.toLowerCase()
      );
      const units = linked.reduce((s, m) => s + m.quantity, 0);
      const value = linked.reduce((s, m) => s + m.quantity * m.purchasePrice, 0);
      return { sup, medicineCount: linked.length, units, value };
    });
  }, [suppliers, medicines]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddSupplier({
      name: name.trim(),
      contact: contact.trim(),
      city: city.trim() || 'India',
      email: email.trim(),
      notes: notes.trim(),
    });
    setName('');
    setContact('');
    setCity('');
    setEmail('');
    setNotes('');
    setAdding(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Suppliers
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Pharmacy distributors linked to medicine batches (mirrors the SQLite <span className="font-mono">Suppliers</span> table).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer whitespace-nowrap shrink-0"
        >
          {adding ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {adding ? 'Cancel' : 'Add Supplier'}
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-line rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Supplier Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. MedLine Pharma Pvt Ltd"
              className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Contact Number</span>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="+91 98400 12345"
              className="mt-1 w-full px-3 py-2 text-sm font-mono bg-canvas border border-line rounded-lg focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">City</span>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Bengaluru"
              className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="orders@supplier.example"
              className="mt-1 w-full px-3 py-2 text-sm bg-canvas border border-line rounded-lg focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-ink-secondary">Notes</span>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery days, cold-chain support..."
                className="flex-1 px-3 py-2 text-sm bg-canvas border border-line rounded-lg focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-lg cursor-pointer whitespace-nowrap"
              >
                Save
              </button>
            </div>
          </label>
        </form>
      )}

      <section className="bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                <th className="py-2.5 pl-5 pr-3">Supplier</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3">City</th>
                <th className="py-2.5 px-3 text-right">Medicines</th>
                <th className="py-2.5 px-3 text-right">Units</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Purchase Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {enriched.map(({ sup, medicineCount, units, value }) => (
                <tr key={sup.id} className="hover:bg-surface-muted/40 transition-colors">
                  <td className="py-3 pl-5 pr-3">
                    <div className="font-medium text-ink">{sup.name}</div>
                    <div className="text-xs text-ink-muted mt-0.5">{sup.notes || sup.email || '—'}</div>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                    {sup.contact || '—'}
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-secondary whitespace-nowrap">
                    {sup.city || '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                    {medicineCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                    {units.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono text-xs font-semibold text-ink tabular-nums whitespace-nowrap">
                    {formatINR(value)}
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
