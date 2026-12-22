"""SQLite database layer for RxShelf Indian Pharmacy Stock Manager.

Tables (normalized relational design with primary keys & foreign keys):
- Suppliers   (id PK, name UNIQUE, contact, city, email)
- Medicines   (id PK, medicine_id UNIQUE, supplier_id FK -> Suppliers.id, ...)
- Sales       (id PK, invoice_number UNIQUE, sale_date, subtotal, cgst, sgst, grand_total)
- Sale_Items  (id PK, sale_id FK -> Sales.id, medicine_db_id FK -> Medicines.id, ...)

All SQL statements use parameterized placeholders (?) to prevent SQL injection
and run inside transactions for data consistency.
"""

from __future__ import annotations

from pathlib import Path
import shutil
import sqlite3

from utils import make_timestamp_iso


DEFAULT_DB_PATH = Path("pharmacy.db")


class PharmacyDatabase:
    """Manages SQLite connectivity, schema creation, backups, and transactions."""

    def __init__(self, db_path: str | Path = DEFAULT_DB_PATH) -> None:
        self.db_path = str(db_path)
        self.conn = sqlite3.connect(self.db_path)
        self.conn.row_factory = sqlite3.Row
        # Enable SQLite foreign key enforcement
        self.conn.execute("PRAGMA foreign_keys = ON;")
        self.initialize_schema()

    def close(self) -> None:
        """Close the active SQLite connection safely."""
        self.conn.close()

    def initialize_schema(self) -> None:
        """Create normalized tables and indexes if they do not already exist."""
        with self.conn:
            self.conn.execute(
                """
                CREATE TABLE IF NOT EXISTS Suppliers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL UNIQUE,
                    contact TEXT NOT NULL DEFAULT '',
                    city TEXT NOT NULL DEFAULT '',
                    email TEXT NOT NULL DEFAULT ''
                );
                """
            )
            self.conn.execute(
                """
                CREATE TABLE IF NOT EXISTS Medicines (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    medicine_id TEXT NOT NULL UNIQUE,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    batch_number TEXT NOT NULL,
                    manufacturing_date TEXT NOT NULL,
                    expiry_date TEXT NOT NULL,
                    purchase_price REAL NOT NULL CHECK(purchase_price >= 0),
                    selling_price REAL NOT NULL CHECK(selling_price >= 0),
                    quantity INTEGER NOT NULL CHECK(quantity >= 0),
                    min_stock_level INTEGER NOT NULL DEFAULT 10 CHECK(min_stock_level >= 0),
                    supplier_id INTEGER NOT NULL,
                    hsn_code TEXT NOT NULL DEFAULT '30049099',
                    gst_percent REAL NOT NULL DEFAULT 12.0 CHECK(gst_percent >= 0 AND gst_percent <= 28),
                    unit_type TEXT NOT NULL DEFAULT 'Strip',
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (supplier_id) REFERENCES Suppliers(id)
                        ON UPDATE CASCADE ON DELETE RESTRICT
                );
                """
            )
            self.conn.execute(
                """
                CREATE TABLE IF NOT EXISTS Sales (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    invoice_number TEXT NOT NULL UNIQUE,
                    sale_date TEXT NOT NULL,
                    customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
                    customer_phone TEXT NOT NULL DEFAULT '',
                    payment_mode TEXT NOT NULL DEFAULT 'Cash',
                    subtotal REAL NOT NULL CHECK(subtotal >= 0),
                    cgst_amount REAL NOT NULL CHECK(cgst_amount >= 0),
                    sgst_amount REAL NOT NULL CHECK(sgst_amount >= 0),
                    total_gst REAL NOT NULL CHECK(total_gst >= 0),
                    grand_total REAL NOT NULL CHECK(grand_total >= 0)
                );
                """
            )
            self.conn.execute(
                """
                CREATE TABLE IF NOT EXISTS Sale_Items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    sale_id INTEGER NOT NULL,
                    medicine_db_id INTEGER NOT NULL,
                    medicine_id TEXT NOT NULL,
                    medicine_name TEXT NOT NULL,
                    batch_number TEXT NOT NULL,
                    hsn_code TEXT NOT NULL,
                    unit_type TEXT NOT NULL,
                    quantity INTEGER NOT NULL CHECK(quantity > 0),
                    unit_price REAL NOT NULL CHECK(unit_price >= 0),
                    gst_percent REAL NOT NULL CHECK(gst_percent >= 0),
                    line_subtotal REAL NOT NULL CHECK(line_subtotal >= 0),
                    line_gst_amount REAL NOT NULL CHECK(line_gst_amount >= 0),
                    line_total REAL NOT NULL CHECK(line_total >= 0),
                    FOREIGN KEY (sale_id) REFERENCES Sales(id) ON DELETE CASCADE,
                    FOREIGN KEY (medicine_db_id) REFERENCES Medicines(id) ON DELETE RESTRICT
                );
                """
            )
            self.conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_med_name ON Medicines(name);"
            )
            self.conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_med_expiry ON Medicines(expiry_date);"
            )
            self.conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_sales_date ON Sales(sale_date);"
            )

    def get_or_create_supplier(
        self,
        name: str,
        contact: str = "",
        city: str = "",
        email: str = "",
    ) -> int:
        """Return existing supplier ID or insert a new supplier row."""
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Supplier name is required.")

        row = self.conn.execute(
            "SELECT id, contact FROM Suppliers WHERE name = ?;",
            (clean_name,),
        ).fetchone()
        if row:
            if contact.strip() and contact.strip() != row["contact"]:
                with self.conn:
                    self.conn.execute(
                        "UPDATE Suppliers SET contact = ? WHERE id = ?;",
                        (contact.strip(), row["id"]),
                    )
            return int(row["id"])

        with self.conn:
            cursor = self.conn.execute(
                """
                INSERT INTO Suppliers (name, contact, city, email)
                VALUES (?, ?, ?, ?);
                """,
                (clean_name, contact.strip(), city.strip(), email.strip()),
            )
            return int(cursor.lastrowid)

    def list_suppliers(self) -> list[dict[str, object]]:
        """List all suppliers with medicine counts and stock value."""
        rows = self.conn.execute(
            """
            SELECT s.id, s.name, s.contact, s.city, s.email,
                   COUNT(m.id) AS medicine_count,
                   COALESCE(SUM(m.quantity * m.purchase_price), 0.0) AS stock_value
            FROM Suppliers s
            LEFT JOIN Medicines m ON m.supplier_id = s.id
            GROUP BY s.id
            ORDER BY s.name ASC;
            """
        ).fetchall()
        return [dict(row) for row in rows]

    def backup_database(self, backup_path: str | Path) -> Path:
        """Create a consistent SQLite backup file on disk."""
        if self.db_path == ":memory:":
            raise ValueError("Cannot create file backup for an in-memory database.")
        target = Path(backup_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(str(target)) as backup_conn:
            self.conn.backup(backup_conn)
        return target

    def restore_database(self, backup_path: str | Path) -> Path:
        """Restore database contents from an existing SQLite backup file."""
        source = Path(backup_path)
        if not source.exists():
            raise FileNotFoundError(f"Backup file not found: {source}")
        if self.db_path == ":memory:":
            raise ValueError("Cannot restore into an in-memory database.")
        self.conn.close()
        shutil.copy2(source, self.db_path)
        self.conn = sqlite3.connect(self.db_path)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON;")
        return Path(self.db_path)

    def touch_timestamp(self) -> str:
        return make_timestamp_iso()
