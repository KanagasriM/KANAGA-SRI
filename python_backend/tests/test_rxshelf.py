"""Automated unit test suite for RxShelf Indian Pharmacy Stock Manager."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
import sys
import tempfile
import unittest

# Ensure python_backend modules are importable regardless of working directory
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from database import PharmacyDatabase
from inventory import InventoryService
from models import (
    DuplicateRecordError,
    ExpiredMedicineError,
    InsufficientStockError,
    Medicine,
)
from reports import ReportsService
from sales import SalesService
from utils import (
    calculate_gst_split,
    format_date_in,
    format_inr,
    normalize_medicine_id,
    normalize_phone,
    normalize_text,
    sanitize_hsn_code,
)


class TestRxShelfBackend(unittest.TestCase):
    def setUp(self) -> None:
        self.db = PharmacyDatabase(":memory:")
        self.inventory = InventoryService(self.db)
        self.sales = SalesService(self.db, self.inventory)
        self.reports = ReportsService(self.db, self.inventory)

        today = date.today()
        self.d = lambda days: (today + timedelta(days=days)).isoformat()

        self.med_ok = self.inventory.add_medicine(
            Medicine(
                medicine_id="MED-1001",
                name="Dolo 650",
                category="Tablets",
                batch_number="DL26A1",
                manufacturing_date=self.d(-90),
                expiry_date=self.d(300),
                purchase_price=20.00,
                selling_price=100.00,
                quantity=50,
                min_stock_level=15,
                supplier_name="Apollo Distributors",
                supplier_contact="+91 98401 22410",
                hsn_code="30049069",
                gst_percent=12.0,
                unit_type="Strip",
            )
        )
        self.med_low_30 = self.inventory.add_medicine(
            Medicine(
                medicine_id="MED-1002",
                name="Pan-D Capsule",
                category="Capsules",
                batch_number="PD25K1",
                manufacturing_date=self.d(-200),
                expiry_date=self.d(18),
                purchase_price=80.00,
                selling_price=120.00,
                quantity=10,
                min_stock_level=20,
                supplier_name="Deccan Pharma",
                supplier_contact="+91 98660 31904",
                hsn_code="30049099",
                gst_percent=5.0,
                unit_type="Strip",
            )
        )
        self.med_60 = self.inventory.add_medicine(
            Medicine(
                medicine_id="MED-1003",
                name="Benadryl Syrup",
                category="Syrups",
                batch_number="BN26B2",
                manufacturing_date=self.d(-120),
                expiry_date=self.d(45),
                purchase_price=60.00,
                selling_price=90.00,
                quantity=25,
                min_stock_level=10,
                supplier_name="Murugan Wholesale",
                supplier_contact="+91 94431 88219",
                hsn_code="30049099",
                gst_percent=12.0,
                unit_type="Bottle",
            )
        )
        self.med_expired = self.inventory.add_medicine(
            Medicine(
                medicine_id="MED-1004",
                name="Expired Azithral",
                category="Tablets",
                batch_number="AZ24W1",
                manufacturing_date=self.d(-400),
                expiry_date=self.d(-5),
                purchase_price=50.00,
                selling_price=80.00,
                quantity=8,
                min_stock_level=5,
                supplier_name="Apollo Distributors",
                supplier_contact="+91 98401 22410",
                hsn_code="30042064",
                gst_percent=12.0,
                unit_type="Strip",
            )
        )

    def tearDown(self) -> None:
        self.db.close()

    def test_inr_and_date_formatting(self) -> None:
        self.assertEqual(format_inr(125000), "₹1,25,000.00")
        self.assertEqual(format_inr(1234567.89), "₹12,34,567.89")
        self.assertEqual(format_inr(85.5), "₹85.50")
        self.assertEqual(format_date_in("2026-12-05"), "05/12/2026")

    def test_string_utility_helpers(self) -> None:
        self.assertEqual(normalize_medicine_id(" med 2001 "), "MED-2001")
        self.assertEqual(normalize_text("  apollo   health "), "Apollo Health")
        self.assertEqual(normalize_phone("9840122410"), "+91 98401 22410")
        self.assertEqual(sanitize_hsn_code(" 30049099 "), "30049099")

    def test_crud_and_duplicate_prevention(self) -> None:
        with self.assertRaises(DuplicateRecordError):
            self.inventory.add_medicine(
                Medicine(
                    "MED-1001", "Duplicate", "Tablets", "B1",
                    self.d(-10), self.d(100), 10, 15, 5, 2, "Apollo",
                )
            )
        self.med_ok.selling_price = 110.00
        updated = self.inventory.update_medicine(self.med_ok)
        self.assertEqual(updated.selling_price, 110.00)

        results = self.inventory.list_medicines(search="dolo")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0].medicine_id, "MED-1001")

        self.assertTrue(self.inventory.delete_medicine("MED-1004"))
        self.assertIsNone(self.inventory.get_by_medicine_id("MED-1004"))

    def test_expiry_buckets_and_low_stock_alerts(self) -> None:
        alerts = self.inventory.get_alerts()
        self.assertEqual([m.medicine_id for m in alerts["expired"]], ["MED-1004"])
        self.assertEqual([m.medicine_id for m in alerts["expiring_30"]], ["MED-1002"])
        self.assertEqual([m.medicine_id for m in alerts["expiring_60"]], ["MED-1003"])
        self.assertEqual([m.medicine_id for m in alerts["low_stock"]], ["MED-1002"])

    def test_gst_calculation_and_atomic_sale(self) -> None:
        gst = calculate_gst_split(100.00, 2, 12.0)
        self.assertEqual(gst["subtotal"], 200.00)
        self.assertEqual(gst["cgst"], 12.00)
        self.assertEqual(gst["sgst"], 12.00)
        self.assertEqual(gst["grand_total"], 224.00)

        sale = self.sales.create_sale(
            [("MED-1001", 5), ("MED-1002", 2)],
            customer_name="Kavitha Raman",
            customer_phone="+91 98400 12345",
            payment_mode="UPI",
        )
        self.assertTrue(sale.invoice_number.startswith("INV-"))
        self.assertEqual(sale.subtotal, 740.00)  # 500 + 240
        self.assertEqual(sale.total_gst, 72.00)  # 60 + 12
        self.assertEqual(sale.grand_total, 812.00)

        # Verify stock deducted atomically
        self.assertEqual(self.inventory.get_by_medicine_id("MED-1001").quantity, 45)
        self.assertEqual(self.inventory.get_by_medicine_id("MED-1002").quantity, 8)

        invoice_txt = self.sales.format_invoice_text(sale)
        self.assertIn(sale.invoice_number, invoice_txt)
        self.assertIn("₹812.00", invoice_txt)

    def test_blocks_expired_and_insufficient_stock_sales(self) -> None:
        with self.assertRaises(ExpiredMedicineError):
            self.sales.create_sale([("MED-1004", 1)])
        with self.assertRaises(InsufficientStockError):
            self.sales.create_sale([("MED-1002", 99)])
        # Confirm stock remained untouched after failed transaction
        self.assertEqual(self.inventory.get_by_medicine_id("MED-1002").quantity, 10)

    def test_csv_export_import_and_sqlite_backup_restore(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            csv_path = tmp_dir / "stock.csv"
            count = self.inventory.export_csv(csv_path)
            self.assertEqual(count, 4)

            db_file = tmp_dir / "live.db"
            bak_file = tmp_dir / "backup.db"
            file_db = PharmacyDatabase(db_file)
            file_inv = InventoryService(file_db)
            imported = file_inv.import_csv(csv_path)
            self.assertEqual(imported, 4)

            file_db.backup_database(bak_file)
            file_inv.delete_medicine("MED-1004")
            self.assertEqual(len(file_inv.list_medicines()), 3)

            file_db.restore_database(bak_file)
            self.assertEqual(len(file_inv.list_medicines()), 4)
            file_db.close()

    def test_reports_daily_and_valuation(self) -> None:
        self.sales.create_sale([("MED-1001", 3)], payment_mode="Cash")
        daily = self.reports.daily_sales_report()
        self.assertEqual(daily["invoices"], 1)
        self.assertEqual(daily["revenue"], 336.00)

        val = self.reports.inventory_valuation()
        self.assertEqual(val["total_medicines"], 4)
        self.assertGreater(val["selling_value"], val["purchase_value"])


if __name__ == "__main__":
    unittest.main()
