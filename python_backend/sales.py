"""Billing, GST calculations, invoice generation, and sales history."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from database import PharmacyDatabase
from inventory import InventoryService
from models import (
    ExpiredMedicineError,
    InsufficientStockError,
    RecordNotFoundError,
    Sale,
    SaleItem,
)
from utils import (
    PAYMENT_MODES,
    calculate_gst_split,
    format_date_in,
    format_inr,
    make_timestamp_iso,
)


PHARMACY_NAME = "RxShelf Medical & Pharmacy"


class SalesService:
    """Handles atomic multi-item billing, invoice printing, and sales history."""

    def __init__(self, db: PharmacyDatabase, inventory: InventoryService) -> None:
        self.db = db
        self.inventory = inventory

    def generate_invoice_number(self, for_date: date | None = None) -> str:
        """Generate a unique sequential invoice ID (INV-YYYYMMDD-XXXX)."""
        day = for_date or date.today()
        prefix = f"INV-{day.strftime('%Y%m%d')}-"
        row = self.db.conn.execute(
            """
            SELECT invoice_number FROM Sales
            WHERE invoice_number LIKE ?
            ORDER BY id DESC
            LIMIT 1;
            """,
            (f"{prefix}%",),
        ).fetchone()

        next_seq = 1
        if row:
            last_inv = str(row["invoice_number"])
            suffix = last_inv.replace(prefix, "")
            if suffix.isdigit():
                next_seq = int(suffix) + 1
        return f"{prefix}{next_seq:04d}"

    def create_sale(
        self,
        line_requests: list[tuple[str, int]],
        customer_name: str = "Walk-in Customer",
        customer_phone: str = "",
        payment_mode: str = "Cash",
        reference_date: date | None = None,
    ) -> Sale:
        """Validate stock & expiry, compute GST, persist Sale & deduct stock atomically.

        Each item in line_requests is a (medicine_id, quantity) tuple.
        """
        if not line_requests:
            raise ValueError("Cannot create an invoice with no medicines.")
        if payment_mode not in PAYMENT_MODES:
            raise ValueError(
                f"Invalid payment mode '{payment_mode}'. Choose from: {', '.join(PAYMENT_MODES)}."
            )

        # Combine duplicate medicine IDs inside the same bill using a dict
        combined: dict[str, int] = {}
        for med_id, qty in line_requests:
            if qty <= 0:
                raise ValueError("Quantity must be greater than zero.")
            key = med_id.strip().upper()
            combined[key] = combined.get(key, 0) + qty

        invoice_number = self.generate_invoice_number(reference_date)
        sale_timestamp = make_timestamp_iso()
        sale_items: list[SaleItem] = []

        # Single atomic SQLite transaction so stock and sales stay synchronized
        with self.db.conn:
            for med_id, qty in combined.items():
                med = self.inventory.get_by_medicine_id(med_id)
                if med is None or med.id is None:
                    raise RecordNotFoundError(f"Medicine ID '{med_id}' not found.")

                if med.is_expired(reference_date):
                    raise ExpiredMedicineError(
                        f"Cannot dispense expired batch {med.batch_number} of "
                        f"{med.name} (expired {format_date_in(med.expiry_date)})."
                    )

                if qty > med.quantity:
                    raise InsufficientStockError(
                        f"Insufficient stock for {med.name} ({med.medicine_id}): "
                        f"requested {qty}, available {med.quantity}."
                    )

                calc = calculate_gst_split(med.selling_price, qty, med.gst_percent)
                sale_items.append(
                    SaleItem(
                        medicine_db_id=med.id,
                        medicine_id=med.medicine_id,
                        medicine_name=med.name,
                        batch_number=med.batch_number,
                        hsn_code=med.hsn_code,
                        unit_type=med.unit_type,
                        quantity=qty,
                        unit_price=med.selling_price,
                        gst_percent=med.gst_percent,
                        line_subtotal=calc["subtotal"],
                        line_gst_amount=calc["total_gst"],
                        line_total=calc["grand_total"],
                    )
                )

                self.db.conn.execute(
                    """
                    UPDATE Medicines
                    SET quantity = quantity - ?, updated_at = ?
                    WHERE id = ?;
                    """,
                    (qty, sale_timestamp, med.id),
                )

            subtotal = round(sum(i.line_subtotal for i in sale_items), 2)
            total_gst = round(sum(i.line_gst_amount for i in sale_items), 2)
            cgst_amount = round(total_gst / 2.0, 2)
            sgst_amount = round(total_gst - cgst_amount, 2)
            grand_total = round(subtotal + total_gst, 2)

            cursor = self.db.conn.execute(
                """
                INSERT INTO Sales (
                    invoice_number, sale_date, customer_name, customer_phone,
                    payment_mode, subtotal, cgst_amount, sgst_amount,
                    total_gst, grand_total
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    invoice_number,
                    sale_timestamp,
                    customer_name.strip() or "Walk-in Customer",
                    customer_phone.strip(),
                    payment_mode,
                    subtotal,
                    cgst_amount,
                    sgst_amount,
                    total_gst,
                    grand_total,
                ),
            )
            sale_id = int(cursor.lastrowid)

            for item in sale_items:
                item_cursor = self.db.conn.execute(
                    """
                    INSERT INTO Sale_Items (
                        sale_id, medicine_db_id, medicine_id, medicine_name,
                        batch_number, hsn_code, unit_type, quantity,
                        unit_price, gst_percent, line_subtotal,
                        line_gst_amount, line_total
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        sale_id,
                        item.medicine_db_id,
                        item.medicine_id,
                        item.medicine_name,
                        item.batch_number,
                        item.hsn_code,
                        item.unit_type,
                        item.quantity,
                        item.unit_price,
                        item.gst_percent,
                        item.line_subtotal,
                        item.line_gst_amount,
                        item.line_total,
                    ),
                )
                item.id = int(item_cursor.lastrowid)
                item.sale_id = sale_id

        return Sale(
            id=sale_id,
            invoice_number=invoice_number,
            sale_date=sale_timestamp,
            customer_name=customer_name.strip() or "Walk-in Customer",
            customer_phone=customer_phone.strip(),
            payment_mode=payment_mode,
            subtotal=subtotal,
            cgst_amount=cgst_amount,
            sgst_amount=sgst_amount,
            total_gst=total_gst,
            grand_total=grand_total,
            items=sale_items,
        )

    def get_sale_by_invoice(self, invoice_number: str) -> Sale | None:
        row = self.db.conn.execute(
            "SELECT * FROM Sales WHERE invoice_number = ?;",
            (invoice_number.strip().upper(),),
        ).fetchone()
        if not row:
            return None

        item_rows = self.db.conn.execute(
            "SELECT * FROM Sale_Items WHERE sale_id = ? ORDER BY id ASC;",
            (row["id"],),
        ).fetchall()
        items = [
            SaleItem(
                id=int(ir["id"]),
                sale_id=int(ir["sale_id"]),
                medicine_db_id=int(ir["medicine_db_id"]),
                medicine_id=str(ir["medicine_id"]),
                medicine_name=str(ir["medicine_name"]),
                batch_number=str(ir["batch_number"]),
                hsn_code=str(ir["hsn_code"]),
                unit_type=str(ir["unit_type"]),
                quantity=int(ir["quantity"]),
                unit_price=float(ir["unit_price"]),
                gst_percent=float(ir["gst_percent"]),
                line_subtotal=float(ir["line_subtotal"]),
                line_gst_amount=float(ir["line_gst_amount"]),
                line_total=float(ir["line_total"]),
            )
            for ir in item_rows
        ]

        return Sale(
            id=int(row["id"]),
            invoice_number=str(row["invoice_number"]),
            sale_date=str(row["sale_date"]),
            customer_name=str(row["customer_name"]),
            customer_phone=str(row["customer_phone"]),
            payment_mode=str(row["payment_mode"]),
            subtotal=float(row["subtotal"]),
            cgst_amount=float(row["cgst_amount"]),
            sgst_amount=float(row["sgst_amount"]),
            total_gst=float(row["total_gst"]),
            grand_total=float(row["grand_total"]),
            items=items,
        )

    def list_sales(self, limit: int = 50) -> list[Sale]:
        rows = self.db.conn.execute(
            "SELECT invoice_number FROM Sales ORDER BY id DESC LIMIT ?;",
            (limit,),
        ).fetchall()
        sales: list[Sale] = []
        for row in rows:
            sale = self.get_sale_by_invoice(str(row["invoice_number"]))
            if sale:
                sales.append(sale)
        return sales

    def format_invoice_text(self, sale: Sale, pharmacy_name: str = PHARMACY_NAME) -> str:
        """Render a printable text invoice with configurable GST breakdown."""
        lines = [
            "=" * 64,
            pharmacy_name.center(64),
            "Demo Pharmacy Invoice (Verify GST compliance before production)".center(64),
            "=" * 64,
            f"Invoice No : {sale.invoice_number}",
            f"Date       : {format_date_in(sale.sale_date)}",
            f"Customer   : {sale.customer_name} ({sale.customer_phone or 'N/A'})",
            f"Payment    : {sale.payment_mode}",
            "-" * 64,
            f"{'Medicine':<24} {'Batch':<9} {'Qty':>4} {'Rate':>9} {'GST%':>5} {'Total':>9}",
            "-" * 64,
        ]
        for item in sale.items:
            name = item.medicine_name[:23]
            lines.append(
                f"{name:<24} {item.batch_number:<9} {item.quantity:>4} "
                f"{item.unit_price:>9.2f} {item.gst_percent:>4.0f}% {item.line_total:>9.2f}"
            )
        lines.extend(
            [
                "-" * 64,
                f"{'Subtotal':>50}: {format_inr(sale.subtotal)}",
                f"{'CGST (configurable split)':>50}: {format_inr(sale.cgst_amount)}",
                f"{'SGST (configurable split)':>50}: {format_inr(sale.sgst_amount)}",
                f"{'Grand Total':>50}: {format_inr(sale.grand_total)}",
                "=" * 64,
            ]
        )
        return "\n".join(lines)

    def save_invoice_file(self, sale: Sale, output_dir: str | Path = "invoices") -> Path:
        """Write a printable invoice text file to disk."""
        folder = Path(output_dir)
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{sale.invoice_number}.txt"
        path.write_text(self.format_invoice_text(sale), encoding="utf-8")
        return path
