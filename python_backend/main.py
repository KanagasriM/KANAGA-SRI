"""RxShelf — Indian Pharmacy Stock Manager (Python + SQLite CLI Entry Point).

Run interactively:
    python main.py

Or run scriptable subcommands:
    python main.py seed
    python main.py list
    python main.py alerts
    python main.py report
    python main.py search Dolo
    python main.py bill --item MED-1001:2 --item MED-1006:1 --customer "Asha Rao" --mode UPI
    python main.py export stock_backup.csv
    python main.py backup backups/pharmacy_backup.db
"""

from __future__ import annotations

import argparse
import sys

from database import PharmacyDatabase
from inventory import InventoryService
from models import Medicine, PharmacyError
from reports import ReportsService
from sales import SalesService
from utils import (
    PAYMENT_MODES,
    VALID_CATEGORIES,
    VALID_UNIT_TYPES,
    build_table,
    format_date_in,
    format_inr,
    prompt_float,
    prompt_int,
    prompt_non_empty,
)


def print_medicines(items: list[Medicine]) -> None:
    if not items:
        print("No medicines matched your filter.")
        return

    rows: list[list[str]] = []
    for m in items:
        status = m.stock_status().replace("_", " ").title()
        exp = m.expiry_status()
        if exp != "valid":
            status = f"{status} / {exp.replace('_', ' ').title()}"
        rows.append(
            [
                m.medicine_id,
                m.name[:24],
                m.category,
                m.batch_number,
                str(m.quantity),
                format_inr(m.selling_price),
                f"{m.gst_percent:.0f}%",
                format_date_in(m.expiry_date),
                status,
            ]
        )

    headers = ("ID", "Name", "Category", "Batch", "Qty", "Price", "GST", "Expiry", "Status")
    print(build_table(headers, rows))


def print_alerts(inventory: InventoryService) -> None:
    alerts = inventory.get_alerts()
    buckets = [
        ("Expired Batches", alerts["expired"]),
        ("Out of Stock", alerts["out_of_stock"]),
        ("Low Stock", alerts["low_stock"]),
        ("Expiring Within 30 Days", alerts["expiring_30"]),
        ("Expiring Within 31-60 Days", alerts["expiring_60"]),
        ("Expiring Within 61-90 Days", alerts["expiring_90"]),
    ]
    found_any = False
    for title, items in buckets:
        if items:
            found_any = True
            print(f"\n{title} ({len(items)})")
            print_medicines(items)
    if not found_any:
        print("All medicines are adequately stocked and within shelf life.")


def interactive_add_medicine(inventory: InventoryService) -> None:
    print("\n--- Add New Medicine ---")
    med_id = prompt_non_empty("Medicine ID (e.g. MED-1015)")
    name = prompt_non_empty("Medicine Name")
    print(f"Categories: {', '.join(VALID_CATEGORIES)}")
    category = input("Category [Tablets]: ").strip() or "Tablets"
    batch = prompt_non_empty("Batch Number")
    mfg = prompt_non_empty("Manufacturing Date (YYYY-MM-DD or DD/MM/YYYY)")
    exp = prompt_non_empty("Expiry Date (YYYY-MM-DD or DD/MM/YYYY)")
    purchase = prompt_float("Purchase Price (INR)", 0.0)
    selling = prompt_float("Selling Price (INR)", 0.0)
    qty = prompt_int("Available Quantity", 0)
    min_stock = prompt_int("Minimum Stock Level", 0)
    supplier = prompt_non_empty("Supplier Name")
    contact = input("Supplier Contact (+91 ...): ").strip()
    hsn = input("HSN Code [30049099]: ").strip() or "30049099"
    gst = prompt_float("Configurable GST % (e.g. 0, 5, 12, 18)", 0.0)
    print(f"Unit types: {', '.join(VALID_UNIT_TYPES)}")
    unit_type = input("Unit Type [Strip]: ").strip() or "Strip"

    med = Medicine(
        medicine_id=med_id,
        name=name,
        category=category,
        batch_number=batch,
        manufacturing_date=mfg,
        expiry_date=exp,
        purchase_price=purchase,
        selling_price=selling,
        quantity=qty,
        min_stock_level=min_stock,
        supplier_name=supplier,
        supplier_contact=contact,
        hsn_code=hsn,
        gst_percent=gst,
        unit_type=unit_type,
    )
    saved = inventory.add_medicine(med)
    print(f"Saved {saved.name} ({saved.medicine_id}) successfully.")


def interactive_create_bill(sales: SalesService) -> None:
    print("\n--- Create Pharmacy Bill ---")
    line_requests: list[tuple[str, int]] = []
    while True:
        med_id = input("Enter Medicine ID (or blank to finish bill): ").strip()
        if not med_id:
            break
        qty = prompt_int("Quantity", 1)
        line_requests.append((med_id, qty))

    if not line_requests:
        print("Billing cancelled — no medicines added.")
        return

    customer = input("Customer Name [Walk-in Customer]: ").strip() or "Walk-in Customer"
    phone = input("Customer Phone (optional): ").strip()
    mode = input(f"Payment Mode ({'/'.join(PAYMENT_MODES)}) [Cash]: ").strip() or "Cash"

    sale = sales.create_sale(
        line_requests=line_requests,
        customer_name=customer,
        customer_phone=phone,
        payment_mode=mode,
    )
    print("\n" + sales.format_invoice_text(sale))
    invoice_path = sales.save_invoice_file(sale)
    print(f"Invoice saved to {invoice_path}")


def interactive_menu(
    db: PharmacyDatabase,
    inventory: InventoryService,
    sales: SalesService,
    reports: ReportsService,
) -> None:
    while True:
        print("\n=== RxShelf — Indian Pharmacy Stock Manager ===")
        print("1. View all medicines")
        print("2. Search / filter medicines")
        print("3. Add new medicine")
        print("4. Update stock quantity")
        print("5. Delete medicine")
        print("6. Create bill & generate invoice")
        print("7. View expiry & low-stock alerts")
        print("8. View sales & valuation report")
        print("9. Export inventory CSV")
        print("10. Backup SQLite database")
        print("0. Exit")
        choice = input("Select option: ").strip()

        try:
            if choice == "1":
                print_medicines(inventory.list_medicines())
            elif choice == "2":
                term = input("Search by name, ID, batch or supplier: ").strip()
                cat = input(f"Category ({', '.join(VALID_CATEGORIES)} or blank for all): ").strip()
                print_medicines(inventory.list_medicines(search=term, category=cat))
            elif choice == "3":
                interactive_add_medicine(inventory)
            elif choice == "4":
                med_id = prompt_non_empty("Medicine ID")
                delta = int(input("Quantity change (+ for restock, - for adjustment): ").strip())
                updated = inventory.update_stock(med_id, delta)
                print(f"Updated {updated.name} -> {updated.quantity} {updated.unit_type}(s).")
            elif choice == "5":
                med_id = prompt_non_empty("Medicine ID to delete")
                confirm = input(f"Confirm delete {med_id}? (yes/no): ").strip().lower()
                if confirm == "yes":
                    deleted = inventory.delete_medicine(med_id)
                    print("Medicine deleted." if deleted else "Medicine ID not found.")
                else:
                    print("Delete cancelled.")
            elif choice == "6":
                interactive_create_bill(sales)
            elif choice == "7":
                print_alerts(inventory)
            elif choice == "8":
                print("\n" + reports.revenue_summary_text())
            elif choice == "9":
                out_path = input("CSV filename [inventory_export.csv]: ").strip() or "inventory_export.csv"
                count = inventory.export_csv(out_path)
                print(f"Exported {count} medicines to {out_path}.")
            elif choice == "10":
                bak_path = input("Backup filename [pharmacy_backup.db]: ").strip() or "pharmacy_backup.db"
                saved = db.backup_database(bak_path)
                print(f"SQLite backup created at {saved}.")
            elif choice == "0":
                print("Closing RxShelf. Thank you!")
                break
            else:
                print("Invalid option. Please choose 0-10.")
        except (PharmacyError, ValueError, FileNotFoundError) as exc:
            print(f"Error: {exc}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="RxShelf Indian Pharmacy Stock Manager")
    parser.add_argument("--db", default="pharmacy.db", help="Path to SQLite database file")
    sub = parser.add_subparsers(dest="command")

    sub.add_parser("seed", help="Seed realistic Indian pharmacy sample data")
    sub.add_parser("list", help="List all medicines")
    sub.add_parser("alerts", help="Show expired, 30/60/90d, and low-stock alerts")
    sub.add_parser("report", help="Show revenue and stock valuation summary")

    p_search = sub.add_parser("search", help="Search medicines")
    p_search.add_argument("query")

    p_bill = sub.add_parser("bill", help="Create a bill with GST and invoice")
    p_bill.add_argument("--item", action="append", required=True, help="MED_ID:QTY")
    p_bill.add_argument("--customer", default="Walk-in Customer")
    p_bill.add_argument("--phone", default="")
    p_bill.add_argument("--mode", default="Cash", choices=list(PAYMENT_MODES))

    p_export = sub.add_parser("export", help="Export inventory CSV")
    p_export.add_argument("output", nargs="?", default="inventory_export.csv")

    p_import = sub.add_parser("import", help="Import inventory CSV")
    p_import.add_argument("input")

    p_backup = sub.add_parser("backup", help="Backup SQLite database")
    p_backup.add_argument("output", nargs="?", default="pharmacy_backup.db")

    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    db = PharmacyDatabase(args.db)
    inventory = InventoryService(db)
    sales = SalesService(db, inventory)
    reports = ReportsService(db, inventory)

    try:
        if args.command is None:
            interactive_menu(db, inventory, sales, reports)
        elif args.command == "seed":
            added = inventory.seed_sample_indian_pharmacy()
            print(f"Seeded {added} medicines into {args.db}.")
        elif args.command == "list":
            print_medicines(inventory.list_medicines())
        elif args.command == "alerts":
            print_alerts(inventory)
        elif args.command == "report":
            print(reports.revenue_summary_text())
        elif args.command == "search":
            print_medicines(inventory.list_medicines(search=args.query))
        elif args.command == "bill":
            line_requests: list[tuple[str, int]] = []
            for token in args.item:
                if ":" not in token:
                    raise ValueError(f"Invalid --item '{token}'. Expected MED_ID:QTY.")
                med_id, qty_s = token.split(":", 1)
                line_requests.append((med_id, int(qty_s)))
            sale = sales.create_sale(
                line_requests=line_requests,
                customer_name=args.customer,
                customer_phone=args.phone,
                payment_mode=args.mode,
            )
            print(sales.format_invoice_text(sale))
        elif args.command == "export":
            count = inventory.export_csv(args.output)
            print(f"Exported {count} medicines to {args.output}.")
        elif args.command == "import":
            count = inventory.import_csv(args.input)
            print(f"Imported {count} medicines from {args.input}.")
        elif args.command == "backup":
            saved = db.backup_database(args.output)
            print(f"Backup saved to {saved}.")
        return 0
    except (PharmacyError, ValueError, FileNotFoundError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
