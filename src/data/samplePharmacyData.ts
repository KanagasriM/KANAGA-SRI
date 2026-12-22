import type {
  Medicine,
  PharmacyProfile,
  Sale,
  StockMovement,
  SupplierRecord,
} from '../types';
import { calculateBillTotals, calculateLineGst } from '../utils/inventory';

export const DEFAULT_PHARMACY_PROFILE: PharmacyProfile = {
  name: 'RxShelf Medical & Pharmacy',
  address: '42, MG Road, Indiranagar, Bengaluru, Karnataka 560038',
  phone: '+91 80 4123 8900',
  gstNote: 'Demo invoice — verify GSTIN, HSN & tax compliance with a chartered accountant before production use.',
};

function offsetDateISO(daysFromNow: number): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + daysFromNow);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function offsetTimestampISO(daysAgo: number, hoursAgo = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(Math.max(9, Math.min(20, d.getHours() - hoursAgo)), (daysAgo * 13) % 55, 0, 0);
  return d.toISOString();
}

export function createSampleSuppliers(): SupplierRecord[] {
  return [
    {
      id: 'sup-01',
      name: 'Apollo Health Distributors',
      contact: '+91 98401 22410',
      city: 'Chennai',
      email: 'orders@apollohealthdist.example',
      notes: 'Primary ethical & tablet distributor — Tue/Fri delivery',
    },
    {
      id: 'sup-02',
      name: 'Kaveri Pharma Agencies',
      contact: '+91 99002 54781',
      city: 'Bengaluru',
      email: 'dispatch@kaveripharma.example',
      notes: 'Cold-chain injections and insulin stockist',
    },
    {
      id: 'sup-03',
      name: 'Sri Murugan Medico Wholesale',
      contact: '+91 94431 88219',
      city: 'Coimbatore',
      email: 'billing@muruganmedico.example',
      notes: 'OTC syrups, ointments, and dermatology supplies',
    },
    {
      id: 'sup-04',
      name: 'Deccan Healthcare Logistics',
      contact: '+91 98660 31904',
      city: 'Hyderabad',
      email: 'supply@deccanhealth.example',
      notes: 'Cardiac, diabetes, and chronic therapy specialist',
    },
  ];
}

export function createSampleMedicines(): Medicine[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'med-001',
      medicineId: 'MED-1001',
      name: 'Dolo 650 (Paracetamol)',
      category: 'Tablets',
      batchNumber: 'DL26A14',
      manufacturingDate: offsetDateISO(-120),
      expiryDate: offsetDateISO(420),
      purchasePrice: 22.5,
      sellingPrice: 30.8,
      quantity: 140,
      minStockLevel: 40,
      supplierName: 'Apollo Health Distributors',
      supplierContact: '+91 98401 22410',
      hsnCode: '30049069',
      gstPercent: 12,
      unitType: 'Strip',
      updatedAt: now,
    },
    {
      id: 'med-002',
      medicineId: 'MED-1002',
      name: 'Augmentin 625 Duo',
      category: 'Tablets',
      batchNumber: 'AG26C09',
      manufacturingDate: offsetDateISO(-190),
      expiryDate: offsetDateISO(180),
      purchasePrice: 148.0,
      sellingPrice: 201.5,
      quantity: 18,
      minStockLevel: 30,
      supplierName: 'Apollo Health Distributors',
      supplierContact: '+91 98401 22410',
      hsnCode: '30041090',
      gstPercent: 12,
      unitType: 'Strip',
      updatedAt: now,
    },
    {
      id: 'med-003',
      medicineId: 'MED-1003',
      name: 'Pan-D Capsule PR',
      category: 'Capsules',
      batchNumber: 'PD25K22',
      manufacturingDate: offsetDateISO(-310),
      expiryDate: offsetDateISO(21),
      purchasePrice: 138.0,
      sellingPrice: 199.0,
      quantity: 42,
      minStockLevel: 25,
      supplierName: 'Deccan Healthcare Logistics',
      supplierContact: '+91 98660 31904',
      hsnCode: '30049099',
      gstPercent: 12,
      unitType: 'Strip',
      updatedAt: now,
    },
    {
      id: 'med-004',
      medicineId: 'MED-1004',
      name: 'Azithral 500 Tablet',
      category: 'Tablets',
      batchNumber: 'AZ24W04',
      manufacturingDate: offsetDateISO(-420),
      expiryDate: offsetDateISO(-12),
      purchasePrice: 92.0,
      sellingPrice: 124.5,
      quantity: 12,
      minStockLevel: 15,
      supplierName: 'Apollo Health Distributors',
      supplierContact: '+91 98401 22410',
      hsnCode: '30042064',
      gstPercent: 12,
      unitType: 'Strip',
      updatedAt: now,
    },
    {
      id: 'med-005',
      medicineId: 'MED-1005',
      name: 'Benadryl Cough Syrup 150ml',
      category: 'Syrups',
      batchNumber: 'BN26B08',
      manufacturingDate: offsetDateISO(-140),
      expiryDate: offsetDateISO(49),
      purchasePrice: 88.0,
      sellingPrice: 128.0,
      quantity: 28,
      minStockLevel: 20,
      supplierName: 'Sri Murugan Medico Wholesale',
      supplierContact: '+91 94431 88219',
      hsnCode: '30049099',
      gstPercent: 12,
      unitType: 'Bottle',
      updatedAt: now,
    },
    {
      id: 'med-006',
      medicineId: 'MED-1006',
      name: 'Glycomet-GP 1 Tablet',
      category: 'Tablets',
      batchNumber: 'GL26E03',
      manufacturingDate: offsetDateISO(-85),
      expiryDate: offsetDateISO(345),
      purchasePrice: 82.0,
      sellingPrice: 118.0,
      quantity: 64,
      minStockLevel: 25,
      supplierName: 'Deccan Healthcare Logistics',
      supplierContact: '+91 98660 31904',
      hsnCode: '30049099',
      gstPercent: 5,
      unitType: 'Strip',
      updatedAt: now,
    },
    {
      id: 'med-007',
      medicineId: 'MED-1007',
      name: 'Lantus SoloStar Insulin Pen',
      category: 'Injections',
      batchNumber: 'LT26D11',
      manufacturingDate: offsetDateISO(-70),
      expiryDate: offsetDateISO(165),
      purchasePrice: 540.0,
      sellingPrice: 685.0,
      quantity: 9,
      minStockLevel: 12,
      supplierName: 'Kaveri Pharma Agencies',
      supplierContact: '+91 99002 54781',
      hsnCode: '30043110',
      gstPercent: 5,
      unitType: 'Piece',
      updatedAt: now,
    },
    {
      id: 'med-008',
      medicineId: 'MED-1008',
      name: 'Betadine Ointment 20g',
      category: 'Ointments',
      batchNumber: 'BT26F19',
      manufacturingDate: offsetDateISO(-95),
      expiryDate: offsetDateISO(290),
      purchasePrice: 78.0,
      sellingPrice: 114.0,
      quantity: 34,
      minStockLevel: 15,
      supplierName: 'Sri Murugan Medico Wholesale',
      supplierContact: '+91 94431 88219',
      hsnCode: '30049099',
      gstPercent: 12,
      unitType: 'Piece',
      updatedAt: now,
    },
    {
      id: 'med-009',
      medicineId: 'MED-1009',
      name: 'Shelcal 500 Calcium',
      category: 'Tablets',
      batchNumber: 'SH26G02',
      manufacturingDate: offsetDateISO(-110),
      expiryDate: offsetDateISO(78),
      purchasePrice: 96.0,
      sellingPrice: 136.0,
      quantity: 52,
      minStockLevel: 20,
      supplierName: 'Deccan Healthcare Logistics',
      supplierContact: '+91 98660 31904',
      hsnCode: '30049099',
      gstPercent: 12,
      unitType: 'Strip',
      updatedAt: now,
    },
    {
      id: 'med-010',
      medicineId: 'MED-1010',
      name: 'Amoxyclav Oral Drops',
      category: 'Syrups',
      batchNumber: 'AX26H15',
      manufacturingDate: offsetDateISO(-60),
      expiryDate: offsetDateISO(240),
      purchasePrice: 44.0,
      sellingPrice: 64.0,
      quantity: 0,
      minStockLevel: 15,
      supplierName: 'Apollo Health Distributors',
      supplierContact: '+91 98401 22410',
      hsnCode: '30041090',
      gstPercent: 12,
      unitType: 'Bottle',
      updatedAt: now,
    },
    {
      id: 'med-011',
      medicineId: 'MED-1011',
      name: 'Becosules Z Capsule',
      category: 'Capsules',
      batchNumber: 'BC26J07',
      manufacturingDate: offsetDateISO(-50),
      expiryDate: offsetDateISO(490),
      purchasePrice: 36.0,
      sellingPrice: 54.5,
      quantity: 95,
      minStockLevel: 30,
      supplierName: 'Apollo Health Distributors',
      supplierContact: '+91 98401 22410',
      hsnCode: '30045010',
      gstPercent: 12,
      unitType: 'Strip',
      updatedAt: now,
    },
    {
      id: 'med-012',
      medicineId: 'MED-1012',
      name: 'Volini Pain Relief Gel 30g',
      category: 'Ointments',
      batchNumber: 'VL26K12',
      manufacturingDate: offsetDateISO(-80),
      expiryDate: offsetDateISO(315),
      purchasePrice: 94.0,
      sellingPrice: 132.0,
      quantity: 22,
      minStockLevel: 18,
      supplierName: 'Sri Murugan Medico Wholesale',
      supplierContact: '+91 94431 88219',
      hsnCode: '30049069',
      gstPercent: 12,
      unitType: 'Piece',
      updatedAt: now,
    },
    {
      id: 'med-013',
      medicineId: 'MED-1013',
      name: 'ORS Electral Powder Box',
      category: 'Other',
      batchNumber: 'EL26L01',
      manufacturingDate: offsetDateISO(-40),
      expiryDate: offsetDateISO(390),
      purchasePrice: 16.5,
      sellingPrice: 22.0,
      quantity: 78,
      minStockLevel: 30,
      supplierName: 'Sri Murugan Medico Wholesale',
      supplierContact: '+91 94431 88219',
      hsnCode: '30049099',
      gstPercent: 5,
      unitType: 'Box',
      updatedAt: now,
    },
    {
      id: 'med-014',
      medicineId: 'MED-1014',
      name: 'Monocef 1g Injection Vial',
      category: 'Injections',
      batchNumber: 'MC26M06',
      manufacturingDate: offsetDateISO(-45),
      expiryDate: offsetDateISO(210),
      purchasePrice: 52.0,
      sellingPrice: 68.5,
      quantity: 38,
      minStockLevel: 20,
      supplierName: 'Kaveri Pharma Agencies',
      supplierContact: '+91 99002 54781',
      hsnCode: '30042019',
      gstPercent: 12,
      unitType: 'Piece',
      updatedAt: now,
    },
  ];
}

function buildSeedSale(
  id: string,
  invoiceNumber: string,
  dateIso: string,
  customerName: string,
  customerPhone: string,
  paymentMode: 'Cash' | 'UPI' | 'Card',
  rawItems: { med: Medicine; qty: number }[]
): Sale {
  const items = rawItems.map(({ med, qty }) => {
    const gst = calculateLineGst(med.sellingPrice, qty, med.gstPercent);
    return {
      medicineRecordId: med.id,
      medicineId: med.medicineId,
      name: med.name,
      batchNumber: med.batchNumber,
      hsnCode: med.hsnCode,
      unitType: med.unitType,
      quantity: qty,
      unitPrice: med.sellingPrice,
      gstPercent: med.gstPercent,
      ...gst,
    };
  });
  const totals = calculateBillTotals(items);
  return {
    id,
    invoiceNumber,
    date: dateIso,
    customerName,
    customerPhone,
    paymentMode,
    ...totals,
    items,
  };
}

export function createSampleSales(medicines: Medicine[]): Sale[] {
  const byId = (mid: string) =>
    medicines.find((m) => m.medicineId === mid) ?? medicines[0];

  if (medicines.length === 0) return [];

  const todayStamp = new Date();
  const y = todayStamp.getFullYear();
  const m = String(todayStamp.getMonth() + 1).padStart(2, '0');
  const d = String(todayStamp.getDate()).padStart(2, '0');

  return [
    buildSeedSale(
      'sale-01',
      `INV-${y}${m}${d}-0001`,
      offsetTimestampISO(0, 2),
      'Ramesh Krishnan',
      '+91 98450 44123',
      'UPI',
      [
        { med: byId('MED-1001'), qty: 4 },
        { med: byId('MED-1011'), qty: 2 },
        { med: byId('MED-1013'), qty: 3 },
      ]
    ),
    buildSeedSale(
      'sale-02',
      `INV-${y}${m}${d}-0002`,
      offsetTimestampISO(0, 0),
      'Priya Sundaram',
      '+91 98860 11290',
      'Card',
      [
        { med: byId('MED-1007'), qty: 2 },
        { med: byId('MED-1006'), qty: 3 },
      ]
    ),
    buildSeedSale(
      'sale-03',
      'INV-HIST-1003',
      offsetTimestampISO(4, 1),
      'Karthik Subramanian',
      '+91 94440 77812',
      'UPI',
      [
        { med: byId('MED-1002'), qty: 5 },
        { med: byId('MED-1005'), qty: 3 },
        { med: byId('MED-1008'), qty: 2 },
      ]
    ),
    buildSeedSale(
      'sale-04',
      'INV-HIST-1004',
      offsetTimestampISO(11, 2),
      'Ananya Nair',
      '+91 97410 55608',
      'Cash',
      [
        { med: byId('MED-1003'), qty: 4 },
        { med: byId('MED-1009'), qty: 4 },
        { med: byId('MED-1012'), qty: 2 },
      ]
    ),
    buildSeedSale(
      'sale-05',
      'INV-HIST-1005',
      offsetTimestampISO(34, 1),
      'Vijayakumar R.',
      '+91 98402 66104',
      'Card',
      [
        { med: byId('MED-1007'), qty: 5 },
        { med: byId('MED-1006'), qty: 6 },
        { med: byId('MED-1001'), qty: 8 },
      ]
    ),
    buildSeedSale(
      'sale-06',
      'INV-HIST-1006',
      offsetTimestampISO(65, 2),
      'Meenakshi Iyer',
      '+91 99001 33489',
      'UPI',
      [
        { med: byId('MED-1002'), qty: 8 },
        { med: byId('MED-1014'), qty: 10 },
        { med: byId('MED-1011'), qty: 6 },
      ]
    ),
    buildSeedSale(
      'sale-07',
      'INV-HIST-1007',
      offsetTimestampISO(96, 1),
      'Arjun Mehta',
      '+91 98200 71240',
      'Card',
      [
        { med: byId('MED-1007'), qty: 6 },
        { med: byId('MED-1003'), qty: 5 },
        { med: byId('MED-1009'), qty: 6 },
      ]
    ),
    buildSeedSale(
      'sale-08',
      'INV-HIST-1008',
      offsetTimestampISO(128, 3),
      'Divya Balasubramanian',
      '+91 94430 98215',
      'Cash',
      [
        { med: byId('MED-1005'), qty: 8 },
        { med: byId('MED-1008'), qty: 6 },
        { med: byId('MED-1012'), qty: 5 },
        { med: byId('MED-1014'), qty: 7 },
      ]
    ),
    buildSeedSale(
      'sale-09',
      'INV-HIST-1009',
      offsetTimestampISO(155, 2),
      'Suresh Babu',
      '+91 98451 20934',
      'UPI',
      [
        { med: byId('MED-1007'), qty: 4 },
        { med: byId('MED-1002'), qty: 6 },
        { med: byId('MED-1001'), qty: 12 },
      ]
    ),
  ];
}

export function createSampleMovements(sales: Sale[]): StockMovement[] {
  const fromSales: StockMovement[] = sales.slice(0, 4).flatMap((sale) =>
    sale.items.map((item, idx) => ({
      id: `mov-${sale.id}-${idx}`,
      timestamp: sale.date,
      type: 'sale' as const,
      medicineRecordId: item.medicineRecordId,
      medicineId: item.medicineId,
      medicineName: item.name,
      batchNumber: item.batchNumber,
      quantityDelta: -item.quantity,
      unitPrice: item.unitPrice,
      totalValue: item.lineTotal,
      reference: sale.invoiceNumber,
      note: `Billed to ${sale.customerName} (${sale.paymentMode})`,
    }))
  );

  return [
    ...fromSales,
    {
      id: 'mov-restock-01',
      timestamp: offsetTimestampISO(1, 3),
      type: 'restock' as const,
      medicineRecordId: 'med-001',
      medicineId: 'MED-1001',
      medicineName: 'Dolo 650 (Paracetamol)',
      batchNumber: 'DL26A14',
      quantityDelta: 80,
      unitPrice: 22.5,
      totalValue: 1800.0,
      reference: 'PO-4012',
      note: 'Apollo Health Distributors delivery',
    },
    {
      id: 'mov-restock-02',
      timestamp: offsetTimestampISO(3, 4),
      type: 'restock' as const,
      medicineRecordId: 'med-011',
      medicineId: 'MED-1011',
      medicineName: 'Becosules Z Capsule',
      batchNumber: 'BC26J07',
      quantityDelta: 50,
      unitPrice: 36.0,
      totalValue: 1800.0,
      reference: 'PO-4009',
      note: 'Weekly replenishment order',
    },
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}
