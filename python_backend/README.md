# RxShelf — Indian Pharmacy Stock Manager (Python + SQLite Backend)

A modular, beginner-friendly Python 3 mini-project for managing Indian pharmacy inventory, batch expiry alerts, supplier links, GST-configurable INR billing, printable invoices, and reports using persistent **SQLite** storage.

> **Important Architecture Note:** The React web dashboard runs as an interactive browser demo backed by `localStorage` so it works instantaneously in any browser preview. This `python_backend/` package is the genuine, standalone **Python + SQLite** backend (`pharmacy.db`) designed for local execution and academic evaluation.

## Features

- Indian Rupee (`₹`) formatting with lakh/crore grouping (`₹1,25,000.00`) and `DD/MM/YYYY` dates
- Full Medicine CRUD with validation, batch tracking, manufacturing/expiry dates, supplier link, unit types (`Strip`, `Box`, `Bottle`, `Piece`), configurable HSN code and GST percentage
- Real calendar-date expiry monitoring (`Expired`, `≤ 30 days`, `≤ 60 days`, `≤ 90 days`) and low-stock alerts
- Atomic multi-item billing with automatic stock deduction, oversell protection, expired-medicine blocking, sequential invoice numbers (`INV-YYYYMMDD-XXXX`), CGST/SGST display split, and printable text invoices
- Daily, weekly, and monthly sales reports, category distribution, and inventory valuation exported to CSV
- SQLite database backup & restore (`backup_database` / `restore_database`)
- Zero third-party dependencies (Python 3.10+ standard library only)

## Project Structure

```text
python_backend/
├── main.py               # Interactive menu loop + argparse CLI commands
├── database.py           # SQLite schema (PK/FK), transactions, backup & restore
├── models.py             # Supplier, Medicine, Sale, SaleItem classes & exceptions
├── inventory.py          # CRUD, search, 30/60/90d expiry tracking, CSV import/export
├── sales.py              # Atomic billing, configurable GST, invoice generation
├── reports.py            # Daily/weekly/monthly sales & valuation CSV reports
├── utils.py              # INR & DD/MM/YYYY formatters, string ops, validation
├── requirements.txt      # Zero external packages (stdlib documentation)
├── tests/
│   └── test_rxshelf.py   # Automated unittest suite (8 test suites)
└── README.md             # Setup, DB schema, Python concepts & viva guide
```

## Database Architecture (`pharmacy.db`)

Four normalized relational tables with primary keys, foreign keys, and constraints:

- **`Suppliers`** — `id (PK)`, `name (UNIQUE)`, `contact`, `city`, `email`
- **`Medicines`** — `id (PK)`, `medicine_id (UNIQUE)`, `supplier_id (FK -> Suppliers.id)`, `name`, `category`, `batch_number`, `manufacturing_date`, `expiry_date`, `purchase_price`, `selling_price`, `quantity`, `min_stock_level`, `hsn_code`, `gst_percent`, `unit_type`, `updated_at`
- **`Sales`** — `id (PK)`, `invoice_number (UNIQUE)`, `sale_date`, `customer_name`, `customer_phone`, `payment_mode`, `subtotal`, `cgst_amount`, `sgst_amount`, `total_gst`, `grand_total`
- **`Sale_Items`** — `id (PK)`, `sale_id (FK -> Sales.id)`, `medicine_db_id (FK -> Medicines.id)`, `medicine_id`, `medicine_name`, `batch_number`, `hsn_code`, `unit_type`, `quantity`, `unit_price`, `gst_percent`, `line_subtotal`, `line_gst_amount`, `line_total`

All queries use parameterized placeholders (`?`) and foreign key enforcement (`PRAGMA foreign_keys = ON`).

## Installation & Execution

```bash
cd python_backend

# 1. Seed starter Indian pharmacy inventory into pharmacy.db
python3 main.py seed

# 2. Launch the interactive menu
python3 main.py

# 3. Direct CLI commands
python3 main.py list
python3 main.py alerts
python3 main.py report
python3 main.py search Dolo
python3 main.py bill --item MED-1001:2 --item MED-1006:1 --customer "Asha Rao" --mode UPI
python3 main.py export stock_backup.csv
python3 main.py backup backups/pharmacy_backup.db
```

## Running Unit Tests

```bash
python3 -m unittest discover -s tests -v
```

## All 14 Python Concepts Demonstrated

1. **Variables & Data Types** — `utils.py` (`format_inr`: `float`, `bool`, `str`), `models.py` (`int`, `float`, `str`)
2. **Arithmetic & Logical Operators** — `utils.py` (`calculate_gst_split`), `models.py` (`validate`, `expiry_status`)
3. **Conditional Statements** — `models.py` (`stock_status`, `expiry_status`), `main.py` (menu dispatch)
4. **`for` and `while` Loops** — `utils.py` (`while` loop for Indian digit grouping & input validation), `inventory.py` / `sales.py` (`for` loops over batches & bill lines)
5. **Functions** — Modular typed helpers across `utils.py`, `inventory.py`, `sales.py`, `reports.py`
6. **Lists** — `inventory.py` (`list_medicines`, `CSV_HEADERS`), `sales.py` (`sale_items`, `line_requests`)
7. **Tuples** — `utils.py` (`VALID_CATEGORIES`, `VALID_UNIT_TYPES`, `PAYMENT_MODES`), `sales.py` (`(med_id, qty)` pairs)
8. **Dictionaries** — `reports.py` (`category_distribution`), `inventory.py` (`get_alerts`, `order_columns`), `sales.py` (`combined`)
9. **Sets** — `utils.py` (`COMMON_GST_SLABS`), `inventory.py` (expiry bucket membership checks)
10. **String Operations (8+)** — `utils.py` (`strip()`, `upper()`, `lower()`, `title()`, `replace()`, `split()`, `startswith()`, `join()`)
11. **Classes & Objects** — `models.py` (`Supplier`, `Medicine`, `SaleItem`, `Sale`), `PharmacyDatabase`, `InventoryService`, `SalesService`, `ReportsService`
12. **Exception Handling** — Custom exceptions in `models.py` + `try / except / finally` in `main.py`, `utils.py`, `database.py`
13. **File Handling** — `csv` import/export (`inventory.py`, `reports.py`), printable invoice `.txt` output (`sales.py`), SQLite backup files (`database.py`)
14. **Database Connectivity** — `sqlite3` normalized tables, foreign keys, parameterized SQL, atomic transactions (`database.py`, `inventory.py`, `sales.py`)

> **Disclaimer:** GST percentage and HSN codes are configurable for educational demonstration purposes. Verify tax rules, GSTIN registration, and drug licensing requirements before using in a real pharmacy.
