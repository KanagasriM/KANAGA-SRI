import readmeRaw from '../../python_backend/README.md?raw';
import mainRaw from '../../python_backend/main.py?raw';
import databaseRaw from '../../python_backend/database.py?raw';
import modelsRaw from '../../python_backend/models.py?raw';
import inventoryRaw from '../../python_backend/inventory.py?raw';
import salesRaw from '../../python_backend/sales.py?raw';
import reportsRaw from '../../python_backend/reports.py?raw';
import utilsRaw from '../../python_backend/utils.py?raw';
import requirementsRaw from '../../python_backend/requirements.txt?raw';
import testRaw from '../../python_backend/tests/test_rxshelf.py?raw';

import type { Medicine, PythonProjectFile } from '../types';
import { buildInventoryCsv } from '../utils/inventory';

/** Single source of truth: reads the real /python_backend/ files on disk via Vite ?raw imports. */
export function buildPythonProjectFiles(medicines: Medicine[]): PythonProjectFile[] {
  const csvContent = buildInventoryCsv(medicines);

  return [
    {
      path: 'python_backend/README.md',
      name: 'README.md',
      language: 'markdown',
      summary: 'Setup guide, SQLite schema, 14 Python concepts & viva instructions',
      content: readmeRaw,
    },
    {
      path: 'python_backend/main.py',
      name: 'main.py',
      language: 'python',
      summary: 'Interactive CLI menu loop and argparse subcommands',
      content: mainRaw,
    },
    {
      path: 'python_backend/database.py',
      name: 'database.py',
      language: 'python',
      summary: 'SQLite schema (Suppliers, Medicines, Sales, Sale_Items), FKs & backup/restore',
      content: databaseRaw,
    },
    {
      path: 'python_backend/models.py',
      name: 'models.py',
      language: 'python',
      summary: 'Supplier, Medicine, Sale & SaleItem classes + custom exceptions',
      content: modelsRaw,
    },
    {
      path: 'python_backend/inventory.py',
      name: 'inventory.py',
      language: 'python',
      summary: 'CRUD, search, 30/60/90d expiry tracking, low-stock alerts & CSV sync',
      content: inventoryRaw,
    },
    {
      path: 'python_backend/sales.py',
      name: 'sales.py',
      language: 'python',
      summary: 'Atomic billing, configurable GST/CGST/SGST & printable invoices',
      content: salesRaw,
    },
    {
      path: 'python_backend/reports.py',
      name: 'reports.py',
      language: 'python',
      summary: 'Daily/weekly/monthly sales reports, valuation & CSV exports',
      content: reportsRaw,
    },
    {
      path: 'python_backend/utils.py',
      name: 'utils.py',
      language: 'python',
      summary: 'INR lakh/crore formatting, DD/MM/YYYY dates & 8+ string operations',
      content: utilsRaw,
    },
    {
      path: 'python_backend/tests/test_rxshelf.py',
      name: 'tests/test_rxshelf.py',
      language: 'python',
      summary: 'Automated unittest suite covering core pharmacy & DB operations',
      content: testRaw,
    },
    {
      path: 'python_backend/requirements.txt',
      name: 'requirements.txt',
      language: 'text',
      summary: 'Python 3.10+ stdlib only — zero external packages required',
      content: requirementsRaw,
    },
    {
      path: 'python_backend/sample_stock.csv',
      name: 'sample_stock.csv',
      language: 'csv',
      summary: 'Live CSV snapshot of your current RxShelf web inventory',
      content: csvContent,
    },
  ];
}

export interface VivaConceptItem {
  number: number;
  concept: string;
  file: string;
  location: string;
  explanation: string;
}

export const PYTHON_VIVA_CONCEPTS: VivaConceptItem[] = [
  {
    number: 1,
    concept: 'Variables & data types',
    file: 'utils.py',
    location: 'format_inr(), models.py',
    explanation: 'Uses str, int, float, and bool across pricing, quantities, and expiry flags.',
  },
  {
    number: 2,
    concept: 'Arithmetic & logical operators',
    file: 'utils.py',
    location: 'calculate_gst_split()',
    explanation: 'Computes subtotal, GST%, CGST/SGST split, and boundary validation with and/or.',
  },
  {
    number: 3,
    concept: 'Conditional statements',
    file: 'models.py',
    location: 'expiry_status(), stock_status()',
    explanation: 'if / elif / else classifies expired, 30/60/90-day expiry, low-stock, and out-of-stock states.',
  },
  {
    number: 4,
    concept: 'For loops & while loops',
    file: 'utils.py',
    location: 'format_inr(), prompt_int(), main.py',
    explanation: 'while loops handle Indian digit grouping and CLI menu/validation; for loops iterate records.',
  },
  {
    number: 5,
    concept: 'Functions',
    file: 'utils.py',
    location: 'All modules',
    explanation: 'Modular, single-responsibility functions with type hints and clear return values.',
  },
  {
    number: 6,
    concept: 'Lists',
    file: 'inventory.py',
    location: 'list_medicines(), CSV_HEADERS',
    explanation: 'Stores query results, CSV headers, and sale line-item collections.',
  },
  {
    number: 7,
    concept: 'Tuples',
    file: 'utils.py',
    location: 'VALID_CATEGORIES, VALID_UNIT_TYPES',
    explanation: 'Immutable constants for categories, units, payment modes, and (med_id, qty) bill requests.',
  },
  {
    number: 8,
    concept: 'Dictionaries',
    file: 'reports.py',
    location: 'category_distribution(), get_alerts()',
    explanation: 'Groups alert buckets, category totals, GST breakdown, and SQL ORDER BY allow-lists.',
  },
  {
    number: 9,
    concept: 'Sets',
    file: 'utils.py',
    location: 'COMMON_GST_SLABS',
    explanation: 'Fast O(1) membership lookup for GST slab presets and expiry bucket checks.',
  },
  {
    number: 10,
    concept: 'String operations (8+)',
    file: 'utils.py',
    location: 'normalize_medicine_id(), format_inr()',
    explanation: 'Demonstrates strip(), upper(), lower(), title(), replace(), split(), startswith(), and join().',
  },
  {
    number: 11,
    concept: 'Classes & objects',
    file: 'models.py',
    location: 'Supplier, Medicine, Sale, SaleItem',
    explanation: 'Encapsulates domain records and validation alongside service classes for DB, inventory, and sales.',
  },
  {
    number: 12,
    concept: 'Exception handling',
    file: 'models.py',
    location: 'PharmacyError hierarchy, main.py',
    explanation: 'Custom exceptions for duplicates, missing records, expired stock, and overselling inside try/except/finally.',
  },
  {
    number: 13,
    concept: 'File handling',
    file: 'inventory.py',
    location: 'export_csv(), import_csv(), sales.py',
    explanation: 'Reads/writes CSV files, saves printable .txt invoices, and backs up SQLite .db files.',
  },
  {
    number: 14,
    concept: 'Database connectivity',
    file: 'database.py',
    location: 'PharmacyDatabase',
    explanation: 'Normalized SQLite tables with PKs, FKs, parameterized SQL (?), transactions, backup & restore.',
  },
];
