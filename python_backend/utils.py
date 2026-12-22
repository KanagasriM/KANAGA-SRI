"""Utility helpers for RxShelf Indian Pharmacy Stock Manager.

Academic Python concepts demonstrated in this module:
- Variables and data types (str, int, float, bool)
- Arithmetic and logical operators
- Conditional statements (if / elif / else)
- For loops and while loops
- Functions with type hints and default arguments
- Tuples, lists, and sets
- Meaningful string operations (strip, upper, lower, title, replace,
  split, startswith, join)
- Exception handling (try / except)
"""

from __future__ import annotations

from datetime import date, datetime
import re
from typing import Iterable


# Tuple of valid Indian pharmacy categories (immutable sequence)
VALID_CATEGORIES: tuple[str, ...] = (
    "Tablets",
    "Capsules",
    "Syrups",
    "Injections",
    "Ointments",
    "Other",
)

# Tuple of valid unit types
VALID_UNIT_TYPES: tuple[str, ...] = ("Strip", "Box", "Bottle", "Piece")

# Set of commonly used Indian GST slab presets (fast membership lookup)
COMMON_GST_SLABS: set[float] = {0.0, 5.0, 12.0, 18.0}

# Tuple of supported payment modes
PAYMENT_MODES: tuple[str, ...] = ("Cash", "UPI", "Card")


def format_inr(amount: float) -> str:
    """Format a number in Indian Rupees with lakh/crore grouping.

    Example:
        format_inr(125000.5) -> '₹1,25,000.50'
    """
    value: float = round(float(amount), 2)
    is_negative: bool = value < 0
    abs_text: str = f"{abs(value):.2f}"
    integer_part, decimal_part = abs_text.split(".")  # String op: split()

    if len(integer_part) <= 3:
        grouped = integer_part
    else:
        last_three = integer_part[-3:]
        remaining = integer_part[:-3]
        groups: list[str] = []
        # While loop grouping digits in pairs (Indian numbering system)
        while len(remaining) > 2:
            groups.append(remaining[-2:])
            remaining = remaining[:-2]
        if remaining:
            groups.append(remaining)
        groups.reverse()
        grouped = ",".join(groups) + "," + last_three  # String op: join()

    prefix = "-₹" if is_negative else "₹"
    return f"{prefix}{grouped}.{decimal_part}"


def format_date_in(iso_value: str) -> str:
    """Convert YYYY-MM-DD (or ISO timestamp) into Indian format DD/MM/YYYY."""
    cleaned = iso_value.strip()  # String op: strip()
    if not cleaned:
        return "—"
    date_part = cleaned[:10]
    try:
        parsed = date.fromisoformat(date_part)
        return parsed.strftime("%d/%m/%Y")
    except ValueError:
        return cleaned


def parse_iso_date(date_text: str, field_name: str = "Date") -> date:
    """Parse either YYYY-MM-DD or DD/MM/YYYY into a Python date object."""
    cleaned = date_text.strip()
    if "/" in cleaned:
        parts = cleaned.split("/")
        if len(parts) == 3:
            day_s, month_s, year_s = parts
            iso_candidate = f"{year_s}-{month_s.zfill(2)}-{day_s.zfill(2)}"
            return date.fromisoformat(iso_candidate)
    try:
        return date.fromisoformat(cleaned)
    except ValueError as exc:
        raise ValueError(
            f"{field_name} '{date_text}' is invalid. Use YYYY-MM-DD or DD/MM/YYYY."
        ) from exc


def normalize_medicine_id(raw_id: str) -> str:
    """Normalize medicine IDs to uppercase without surrounding spaces."""
    cleaned = raw_id.strip().upper().replace(" ", "-")  # strip, upper, replace
    if not cleaned:
        raise ValueError("Medicine ID cannot be empty.")
    return cleaned


def normalize_text(raw_text: str) -> str:
    """Clean extra spaces and convert text to readable title case."""
    collapsed = " ".join(raw_text.strip().split())  # strip, split, join
    return collapsed.title()  # String op: title()


def normalize_phone(raw_phone: str) -> str:
    """Normalize and lightly validate an Indian contact phone number."""
    cleaned = raw_phone.strip()
    if not cleaned:
        return ""
    digits_only = re.sub(r"\D", "", cleaned)
    if len(digits_only) < 10 or len(digits_only) > 13:
        raise ValueError(
            f"Contact number '{raw_phone}' must contain 10 to 13 digits."
        )
    if cleaned.startswith("+"):  # String op: startswith()
        return cleaned
    if len(digits_only) == 10:
        return f"+91 {digits_only[:5]} {digits_only[5:]}"
    return f"+{digits_only}"


def sanitize_hsn_code(raw_hsn: str) -> str:
    """Validate configurable HSN code (4 to 8 alphanumeric/digit characters)."""
    cleaned = raw_hsn.strip().upper().replace(" ", "")
    if not cleaned:
        return "30049099"
    if not (4 <= len(cleaned) <= 8) or not cleaned.isdigit():
        raise ValueError(
            f"HSN code '{raw_hsn}' must be 4 to 8 numeric digits."
        )
    return cleaned


def sanitize_search_query(query: str) -> str:
    """Normalize user search terms to lowercase trimmed text."""
    return query.strip().lower()  # String op: lower()


def calculate_gst_split(
    unit_price: float,
    quantity: int,
    gst_percent: float,
) -> dict[str, float]:
    """Calculate line subtotal, GST, CGST/SGST split, and grand total in INR."""
    subtotal = round(unit_price * quantity, 2)
    total_gst = round((subtotal * gst_percent) / 100.0, 2)
    cgst = round(total_gst / 2.0, 2)
    sgst = round(total_gst - cgst, 2)
    grand_total = round(subtotal + total_gst, 2)
    return {
        "subtotal": subtotal,
        "cgst": cgst,
        "sgst": sgst,
        "total_gst": total_gst,
        "grand_total": grand_total,
    }


def make_timestamp_iso() -> str:
    """Return current local timestamp in ISO format (seconds precision)."""
    return datetime.now().isoformat(timespec="seconds")


def prompt_non_empty(label: str) -> str:
    """Keep prompting with a while loop until the user supplies non-empty text."""
    while True:
        value = input(f"{label}: ").strip()
        if value:
            return value
        print("Input cannot be empty. Please try again.")


def prompt_int(label: str, min_value: int = 0) -> int:
    """Safely read an integer from the user with exception handling."""
    while True:
        raw = input(f"{label}: ").strip()
        try:
            num = int(raw)
            if num < min_value:
                print(f"Please enter a whole number >= {min_value}.")
                continue
            return num
        except ValueError:
            print("Invalid whole number. Please try again.")


def prompt_float(label: str, min_value: float = 0.0) -> float:
    """Safely read a decimal number from the user with exception handling."""
    while True:
        raw = input(f"{label}: ").strip()
        try:
            num = float(raw)
            if num < min_value:
                print(f"Please enter a number >= {min_value}.")
                continue
            return round(num, 2)
        except ValueError:
            print("Invalid numeric value. Please try again.")


def build_table(headers: Iterable[str], rows: list[list[str]]) -> str:
    """Render a clean ASCII table from headers and string rows."""
    header_list = list(headers)
    widths = [len(h) for h in header_list]
    for row in rows:
        for idx, cell in enumerate(row):
            if idx < len(widths) and len(cell) > widths[idx]:
                widths[idx] = len(cell)

    sep = " | "
    head_line = sep.join(h.ljust(widths[i]) for i, h in enumerate(header_list))
    divider = "-+-".join("-" * w for w in widths)
    body_lines = [
        sep.join(cell.ljust(widths[i]) for i, cell in enumerate(row))
        for row in rows
    ]
    return "\n".join([head_line, divider, *body_lines])
