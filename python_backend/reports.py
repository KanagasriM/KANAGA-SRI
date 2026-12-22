"""Sales, inventory valuation, and alert reporting module for RxShelf."""

from __future__ import annotations

import csv
from datetime import date, timedelta
from pathlib import Path

from database import PharmacyDatabase
from inventory import InventoryService
from utils import format_inr


class ReportsService:
    """Computes live analytics and CSV exports directly from SQLite records."""

    def __init__(self, db: PharmacyDatabase, inventory: InventoryService) -> None:
        self.db = db
        self.inventory = inventory

    def inventory_valuation(self) -> dict[str, float | int]:
        """Calculate total medicines, units, purchase value, selling value, and margin."""
        medicines = self.inventory.list_medicines()
        purchase_value = round(sum(m.quantity * m.purchase_price for m in medicines), 2)
        selling_value = round(sum(m.quantity * m.selling_price for m in medicines), 2)
        return {
            "total_medicines": len(medicines),
            "total_units": sum(m.quantity for m in medicines),
            "purchase_value": purchase_value,
            "selling_value": selling_value,
            "estimated_margin": round(selling_value - purchase_value, 2),
        }

    def category_distribution(self) -> dict[str, dict[str, float | int]]:
        """Aggregate medicine counts, units, and stock value by category."""
        result: dict[str, dict[str, float | int]] = {}
        for med in self.inventory.list_medicines():
            entry = result.setdefault(
                med.category, {"count": 0, "units": 0, "value": 0.0}
            )
            entry["count"] = int(entry["count"]) + 1
            entry["units"] = int(entry["units"]) + med.quantity
            entry["value"] = round(
                float(entry["value"]) + (med.quantity * med.selling_price), 2
            )
        return result

    def sales_summary_between(
        self,
        start_date: date,
        end_date: date,
    ) -> dict[str, float | int]:
        """Compute sales count, subtotal, GST, and grand total for a date range."""
        row = self.db.conn.execute(
            """
            SELECT COUNT(*) AS invoice_count,
                   COALESCE(SUM(subtotal), 0.0) AS subtotal,
                   COALESCE(SUM(total_gst), 0.0) AS total_gst,
                   COALESCE(SUM(grand_total), 0.0) AS grand_total
            FROM Sales
            WHERE substr(sale_date, 1, 10) BETWEEN ? AND ?;
            """,
            (start_date.isoformat(), end_date.isoformat()),
        ).fetchone()
        return {
            "invoices": int(row["invoice_count"]),
            "subtotal": round(float(row["subtotal"]), 2),
            "total_gst": round(float(row["total_gst"]), 2),
            "revenue": round(float(row["grand_total"]), 2),
        }

    def daily_sales_report(self, target_date: date | None = None) -> dict[str, float | int]:
        day = target_date or date.today()
        return self.sales_summary_between(day, day)

    def weekly_sales_report(self, end_date: date | None = None) -> dict[str, float | int]:
        end = end_date or date.today()
        start = end - timedelta(days=6)
        return self.sales_summary_between(start, end)

    def monthly_sales_report(self, target_date: date | None = None) -> dict[str, float | int]:
        day = target_date or date.today()
        start = day.replace(day=1)
        return self.sales_summary_between(start, day)

    def revenue_summary_text(self) -> str:
        """Render a formatted revenue & valuation overview in INR."""
        val = self.inventory_valuation()
        daily = self.daily_sales_report()
        weekly = self.weekly_sales_report()
        monthly = self.monthly_sales_report()
        alerts = self.inventory.get_alerts()

        lines = [
            "RxShelf Financial & Stock Summary",
            "-" * 42,
            f"Total Medicines     : {val['total_medicines']}",
            f"Total Units         : {val['total_units']}",
            f"Purchase Value      : {format_inr(float(val['purchase_value']))}",
            f"Selling Value       : {format_inr(float(val['selling_value']))}",
            f"Today's Sales       : {format_inr(float(daily['revenue']))} ({daily['invoices']} bills)",
            f"Last 7 Days Sales   : {format_inr(float(weekly['revenue']))} ({weekly['invoices']} bills)",
            f"This Month Revenue  : {format_inr(float(monthly['revenue']))} ({monthly['invoices']} bills)",
            f"Low / Out of Stock  : {len(alerts['low_stock'])} low, {len(alerts['out_of_stock'])} out",
            f"Expired / <=30/60/90: {len(alerts['expired'])} exp, {len(alerts['expiring_30'])} / {len(alerts['expiring_60'])} / {len(alerts['expiring_90'])}",
        ]
        return "\n".join(lines)

    def export_sales_report_csv(
        self,
        output_path: str | Path,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> int:
        """Export recorded sales rows to CSV."""
        query = """
            SELECT invoice_number, sale_date, customer_name, customer_phone,
                   payment_mode, subtotal, cgst_amount, sgst_amount,
                   total_gst, grand_total
            FROM Sales
        """
        params: list[str] = []
        if start_date and end_date:
            query += " WHERE substr(sale_date, 1, 10) BETWEEN ? AND ?"
            params.extend([start_date.isoformat(), end_date.isoformat()])
        query += " ORDER BY id DESC;"

        rows = self.db.conn.execute(query, params).fetchall()
        target = Path(output_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(
                [
                    "invoice_number",
                    "sale_date",
                    "customer_name",
                    "customer_phone",
                    "payment_mode",
                    "subtotal_inr",
                    "cgst_inr",
                    "sgst_inr",
                    "total_gst_inr",
                    "grand_total_inr",
                ]
            )
            for r in rows:
                writer.writerow(list(r))
        return len(rows)
