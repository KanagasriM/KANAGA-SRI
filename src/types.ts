export type MedicineCategory =
  | 'Tablets'
  | 'Capsules'
  | 'Syrups'
  | 'Injections'
  | 'Ointments'
  | 'Other';

export type UnitType = 'Strip' | 'Box' | 'Bottle' | 'Piece';

export interface Medicine {
  id: string;
  medicineId: string; // e.g. MED-1001
  name: string;
  category: MedicineCategory;
  batchNumber: string;
  manufacturingDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  purchasePrice: number; // INR
  sellingPrice: number; // INR (before GST)
  quantity: number;
  minStockLevel: number;
  supplierName: string;
  supplierContact: string;
  hsnCode: string; // configurable
  gstPercent: number; // configurable (e.g. 0, 5, 12, 18)
  unitType: UnitType;
  updatedAt: string; // ISO timestamp
}

export interface SupplierRecord {
  id: string;
  name: string;
  contact: string;
  city: string;
  email: string;
  notes: string;
}

export interface SaleItem {
  medicineRecordId: string;
  medicineId: string;
  name: string;
  batchNumber: string;
  hsnCode: string;
  unitType: UnitType;
  quantity: number;
  unitPrice: number; // INR before GST
  gstPercent: number;
  lineSubtotal: number;
  lineGstAmount: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string; // INV-YYYYMMDD-XXXX
  date: string; // ISO timestamp
  customerName: string;
  customerPhone: string;
  paymentMode: 'Cash' | 'UPI' | 'Card';
  subtotal: number;
  cgstAmount: number;
  sgstAmount: number;
  totalGst: number;
  grandTotal: number;
  items: SaleItem[];
}

export type MovementType =
  | 'sale'
  | 'restock'
  | 'adjustment'
  | 'expired_removal';

export interface StockMovement {
  id: string;
  timestamp: string; // ISO string
  type: MovementType;
  medicineRecordId: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  quantityDelta: number;
  unitPrice: number;
  totalValue: number;
  reference: string;
  note: string;
}

export type StockHealth = 'in_stock' | 'low_stock' | 'out_of_stock';
export type ExpiryBucket = 'expired' | '30d' | '60d' | '90d' | 'valid';

export type NavSection =
  | 'dashboard'
  | 'inventory'
  | 'billing'
  | 'reports'
  | 'suppliers'
  | 'python';

export interface PharmacyProfile {
  name: string;
  address: string;
  phone: string;
  gstNote: string;
}

export interface PythonProjectFile {
  path: string;
  name: string;
  language: 'python' | 'markdown' | 'csv' | 'text';
  summary: string;
  content: string;
}
