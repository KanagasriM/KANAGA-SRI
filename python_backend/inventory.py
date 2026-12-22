"""Inventory CRUD, search, expiry monitoring, and CSV sync for RxShelf."""

from __future__ import annotations

import csv
from datetime import date, timedelta
from pathlib import Path
import sqlite3

from database import PharmacyDatabase
from models import (
    DuplicateRecordError,
    Medicine,
    RecordNotFoundError,
)
from utils import (
    make_timestamp_iso,
    normalize_medicine_id,
    sanitize_search_query,
)


CSV_HEADERS: list[str] = [
    "medicine_id",
    "name",
    "category",
    "batch_number",
    "manufacturing_date",
    "expiry_date",
    "purchase_price",
    "selling_price",
    "quantity",
    "min_stock_level",
    "supplier_name",
    "supplier_contact",
    "hsn_code",
    "gst_percent",
    "unit_type",
]


class InventoryService:
    """Business logic layer for medicines, stock alerts, and CSV import/export."""

    def __init__(self, db: PharmacyDatabase) -> None:
        self.db = db

    @staticmethod
    def _row_to_medicine(row: sqlite3.Row) -> Medicine:
        return Medicine(
            id=int(row["id"]),
            medicine_id=str(row["medicine_id"]),
            name=str(row["name"]),
            category=str(row["category"]),
            batch_number=str(row["batch_number"]),
            manufacturing_date=str(row["manufacturing_date"]),
            expiry_date=str(row["expiry_date"]),
            purchase_price=float(row["purchase_price"]),
            selling_price=float(row["selling_price"]),
            quantity=int(row["quantity"]),
            min_stock_level=int(row["min_stock_level"]),
            supplier_name=str(row["supplier_name"]),
            supplier_contact=str(row["supplier_contact"]),
            hsn_code=str(row["hsn_code"]),
            gst_percent=float(row["gst_percent"]),
            unit_type=str(row["unit_type"]),
            supplier_id=int(row["supplier_id"]),
            updated_at=str(row["updated_at"]),
        )

    def add_medicine(self, med: Medicine) -> Medicine:
        """Validate and insert a new medicine record linked to a supplier."""
        med.validate()
        supplier_id = self.db.get_or_create_supplier(
            name=med.supplier_name,
            contact=med.supplier_contact,
        )
        now = make_timestamp_iso()
        try:
            with self.db.conn:
                cursor = self.db.conn.execute(
                    """
                    INSERT INTO Medicines (
                        medicine_id, name, category, batch_number,
                        manufacturing_date, expiry_date, purchase_price,
                        selling_price, quantity, min_stock_level, supplier_id,
                        hsn_code, gst_percent, unit_type, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        med.medicine_id,
                        med.name,
                        med.category,
                        med.batch_number,
                        med.manufacturing_date,
                        med.expiry_date,
                        med.purchase_price,
                        med.selling_price,
                        med.quantity,
                        med.min_stock_level,
                        supplier_id,
                        med.hsn_code,
                        med.gst_percent,
                        med.unit_type,
                        now,
                    ),
                )
        except sqlite3.IntegrityError as exc:
            raise DuplicateRecordError(
                f"Medicine ID '{med.medicine_id}' already exists."
            ) from exc

        med.id = int(cursor.lastrowid)
        med.supplier_id = supplier_id
        med.updated_at = now
        return med

    def update_medicine(self, med: Medicine) -> Medicine:
        """Update an existing medicine record identified by medicine_id."""
        med.validate()
        supplier_id = self.db.get_or_create_supplier(
            name=med.supplier_name,
            contact=med.supplier_contact,
        )
        now = make_timestamp_iso()
        with self.db.conn:
            cursor = self.db.conn.execute(
                """
                UPDATE Medicines
                SET name = ?, category = ?, batch_number = ?,
                    manufacturing_date = ?, expiry_date = ?,
                    purchase_price = ?, selling_price = ?, quantity = ?,
                    min_stock_level = ?, supplier_id = ?, hsn_code = ?,
                    gst_percent = ?, unit_type = ?, updated_at = ?
                WHERE medicine_id = ?;
                """,
                (
                    med.name,
                    med.category,
                    med.batch_number,
                    med.manufacturing_date,
                    med.expiry_date,
                    med.purchase_price,
                    med.selling_price,
                    med.quantity,
                    med.min_stock_level,
                    supplier_id,
                    med.hsn_code,
                    med.gst_percent,
                    med.unit_type,
                    now,
                    med.medicine_id,
                ),
            )
            if cursor.rowcount == 0:
                raise RecordNotFoundError(
                    f"Medicine ID '{med.medicine_id}' not found."
                )
        med.supplier_id = supplier_id
        med.updated_at = now
        return med

    def delete_medicine(self, medicine_id: str) -> bool:
        """Delete a medicine record unless referenced by historical sale items."""
        norm_id = normalize_medicine_id(medicine_id)
        try:
            with self.db.conn:
                cursor = self.db.conn.execute(
                    "DELETE FROM Medicines WHERE medicine_id = ?;",
                    (norm_id,),
                )
                return cursor.rowcount > 0
        except sqlite3.IntegrityError as exc:
            raise ValueError(
                f"Cannot delete '{norm_id}' because it appears in past sales invoices."
            ) from exc

    def get_by_medicine_id(self, medicine_id: str) -> Medicine | None:
        norm_id = normalize_medicine_id(medicine_id)
        row = self.db.conn.execute(
            """
            SELECT m.*, s.name AS supplier_name, s.contact AS supplier_contact
            FROM Medicines m
            JOIN Suppliers s ON s.id = m.supplier_id
            WHERE m.medicine_id = ?;
            """,
            (norm_id,),
        ).fetchone()
        return self._row_to_medicine(row) if row else None

    def list_medicines(
        self,
        search: str = "",
        category: str = "",
        expiry_filter: str = "",
        sort_by: str = "name",
        reference_date: date | None = None,
    ) -> list[Medicine]:
        """Search, filter by category/expiry status, and sort inventory rows."""
        query = """
            SELECT m.*, s.name AS supplier_name, s.contact AS supplier_contact
            FROM Medicines m
            JOIN Suppliers s ON s.id = m.supplier_id
            WHERE 1 = 1
        """
        params: list[str] = []

        cleaned_search = sanitize_search_query(search)
        if cleaned_search:
            like = f"%{cleaned_search}%"
            query += (
                " AND (LOWER(m.name) LIKE ? OR LOWER(m.medicine_id) LIKE ?"
                " OR LOWER(m.batch_number) LIKE ? OR LOWER(s.name) LIKE ?)"
            )
            params.extend([like, like, like, like])

        if category and category.lower() != "all":
            query += " AND m.category = ?"
            params.append(category)

        # Allow-list mapping prevents SQL injection in ORDER BY
        order_columns: dict[str, str] = {
            "name": "m.name ASC",
            "id": "m.medicine_id ASC",
            "quantity": "m.quantity ASC",
            "price": "m.selling_price DESC",
            "expiry": "m.expiry_date ASC",
        }
        query += f" ORDER BY {order_columns.get(sort_by, 'm.name ASC')};"

        rows = self.db.conn.execute(query, params).fetchall()
        medicines = [self._row_to_medicine(row) for row in rows]

        if not expiry_filter or expiry_filter == "all":
            return medicines

        filtered: list[Medicine] = []
        for med in medicines:
            status = med.expiry_status(reference_date)
            stock = med.stock_status()
            if expiry_filter == "expired" and status == "expired":
                filtered.append(med)
            elif expiry_filter == "30d" and status == "expiring_30":
                filtered.append(med)
            elif expiry_filter == "60d" and status in {"expiring_30", "expiring_60"}:
                filtered.append(med)
            elif expiry_filter == "90d" and status in {"expiring_30", "expiring_60", "expiring_90"}:
                filtered.append(med)
            elif expiry_filter == "low_stock" and stock == "low_stock":
                filtered.append(med)
            elif expiry_filter == "out_of_stock" and stock == "out_of_stock":
                filtered.append(med)
        return filtered

    def update_stock(
        self,
        medicine_id: str,
        quantity_delta: int,
        new_batch: str | None = None,
        new_expiry: str | None = None,
    ) -> Medicine:
        """Increase or decrease stock quantity with non-negative validation."""
        med = self.get_by_medicine_id(medicine_id)
        if med is None:
            raise RecordNotFoundError(f"Medicine ID '{medicine_id}' not found.")
        updated_qty = med.quantity + quantity_delta
        if updated_qty < 0:
            raise ValueError(
                f"Stock cannot drop below zero (current: {med.quantity})."
            )
        med.quantity = updated_qty
        if new_batch and new_batch.strip():
            med.batch_number = new_batch.strip().upper()
        if new_expiry and new_expiry.strip():
            med.expiry_date = new_expiry.strip()
        return self.update_medicine(med)

    def get_alerts(
        self,
        reference_date: date | None = None,
    ) -> dict[str, list[Medicine]]:
        """Group medicines needing attention into expired, 30/60/90d, and stock buckets."""
        items = self.list_medicines(reference_date=reference_date)
        return {
            "expired": [m for m in items if m.expiry_status(reference_date) == "expired"],
            "expiring_30": [m for m in items if m.expiry_status(reference_date) == "expiring_30"],
            "expiring_60": [m for m in items if m.expiry_status(reference_date) == "expiring_60"],
            "expiring_90": [m for m in items if m.expiry_status(reference_date) == "expiring_90"],
            "low_stock": [m for m in items if m.stock_status() == "low_stock"],
            "out_of_stock": [m for m in items if m.stock_status() == "out_of_stock"],
        }

    def export_csv(self, output_path: str | Path) -> int:
        """Write all medicines to a UTF-8 CSV file."""
        items = self.list_medicines()
        target = Path(output_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(CSV_HEADERS)
            for m in items:
                writer.writerow(
                    [
                        m.medicine_id,
                        m.name,
                        m.category,
                        m.batch_number,
                        m.manufacturing_date,
                        m.expiry_date,
                        f"{m.purchase_price:.2f}",
                        f"{m.selling_price:.2f}",
                        m.quantity,
                        m.min_stock_level,
                        m.supplier_name,
                        m.supplier_contact,
                        m.hsn_code,
                        f"{m.gst_percent:.2f}",
                        m.unit_type,
                    ]
                )
        return len(items)

    def import_csv(self, input_path: str | Path) -> int:
        """Insert or update medicines from a CSV file."""
        source = Path(input_path)
        if not source.exists():
            raise FileNotFoundError(f"CSV file not found: {source}")

        count = 0
        with source.open("r", newline="", encoding="utf-8") as fh:
            reader = csv.DictReader(fh)
            for row in reader:
                med = Medicine(
                    medicine_id=row["medicine_id"],
                    name=row["name"],
                    category=row.get("category", "Other") or "Other",
                    batch_number=row["batch_number"],
                    manufacturing_date=row["manufacturing_date"],
                    expiry_date=row["expiry_date"],
                    purchase_price=float(row["purchase_price"]),
                    selling_price=float(row["selling_price"]),
                    quantity=int(row["quantity"]),
                    min_stock_level=int(row.get("min_stock_level", 15)),
                    supplier_name=row.get("supplier_name", "General Supplier"),
                    supplier_contact=row.get("supplier_contact", ""),
                    hsn_code=row.get("hsn_code", "30049099"),
                    gst_percent=float(row.get("gst_percent", 12.0)),
                    unit_type=row.get("unit_type", "Strip") or "Strip",
                )
                existing = self.get_by_medicine_id(med.medicine_id)
                if existing:
                    self.update_medicine(med)
                else:
                    self.add_medicine(med)
                count += 1
        return count

    def seed_sample_indian_pharmacy(self) -> int:
        """Insert realistic starter Indian pharmacy medicines if absent."""
        today = date.today()
        d = lambda offset: (today + timedelta(days=offset)).isoformat()

        samples: list[Medicine] = [
            Medicine("MED-1001", "Dolo 650 (Paracetamol)", "Tablets", "DL26A14", d(-120), d(420), 22.50, 30.80, 140, 40, "Apollo Health Distributors", "+91 98401 22410", "30049069", 12.0, "Strip"),
            Medicine("MED-1002", "Augmentin 625 Duo", "Tablets", "AG26C09", d(-190), d(180), 148.00, 201.50, 18, 30, "Apollo Health Distributors", "+91 98401 22410", "30041090", 12.0, "Strip"),
            Medicine("MED-1003", "Pan-D Capsule PR", "Capsules", "PD25K22", d(-310), d(21), 138.00, 199.00, 42, 25, "Deccan Healthcare Logistics", "+91 98660 31904", "30049099", 12.0, "Strip"),
            Medicine("MED-1004", "Azithral 500 Tablet", "Tablets", "AZ24W04", d(-420), d(-12), 92.00, 124.50, 12, 15, "Apollo Health Distributors", "+91 98401 22410", "30042064", 12.0, "Strip"),
            Medicine("MED-1005", "Benadryl Cough Syrup 150ml", "Syrups", "BN26B08", d(-140), d(49), 88.00, 128.00, 28, 20, "Sri Murugan Medico Wholesale", "+91 94431 88219", "30049099", 12.0, "Bottle"),
            Medicine("MED-1006", "Glycomet-GP 1 Tablet", "Tablets", "GL26E03", d(-85), d(345), 82.00, 118.00, 64, 25, "Deccan Healthcare Logistics", "+91 98660 31904", "30049099", 5.0, "Strip"),
            Medicine("MED-1007", "Lantus SoloStar Insulin Pen", "Injections", "LT26D11", d(-70), d(165), 540.00, 685.00, 9, 12, "Kaveri Pharma Agencies", "+91 99002 54781", "30043110", 5.0, "Piece"),
            Medicine("MED-1008", "Betadine Ointment 20g", "Ointments", "BT26F19", d(-95), d(290), 78.00, 114.00, 34, 15, "Sri Murugan Medico Wholesale", "+91 94431 88219", "30049099", 12.0, "Piece"),
            Medicine("MED-1009", "Shelcal 500 Calcium", "Tablets", "SH26G02", d(-110), d(78), 96.00, 136.00, 52, 20, "Deccan Healthcare Logistics", "+91 98660 31904", "30049099", 12.0, "Strip"),
            Medicine("MED-1010", "Amoxyclav Oral Drops", "Syrups", "AX26H15", d(-60), d(240), 44.00, 64.00, 0, 15, "Apollo Health Distributors", "+91 98401 22410", "30041090", 12.0, "Bottle"),
        ]

        added = 0
        for med in samples:
            if self.get_by_medicine_id(med.medicine_id) is None:
                self.add_medicine(med)
                added += 1
        return added
