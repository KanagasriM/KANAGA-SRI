"""Domain models and custom exceptions for RxShelf Pharmacy Stock Manager.

Academic Python concepts demonstrated:
- Classes and objects (__init__, instance methods, dataclasses)
- Custom exception hierarchy for domain error handling
- Conditional logic and logical operators
- Type hints and date arithmetic
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from utils import (
    VALID_CATEGORIES,
    VALID_UNIT_TYPES,
    normalize_medicine_id,
    parse_iso_date,
    sanitize_hsn_code,
)


class PharmacyError(Exception):
    """Base exception for pharmacy domain errors."""


class DuplicateRecordError(PharmacyError):
    """Raised when attempting to insert a duplicate medicine ID."""


class RecordNotFoundError(PharmacyError):
    """Raised when a requested medicine or sale record does not exist."""


class InsufficientStockError(PharmacyError):
    """Raised when requested sale quantity exceeds available stock."""


class ExpiredMedicineError(PharmacyError):
    """Raised when attempting to dispense an expired medicine batch."""


@dataclass
class Supplier:
    """Represents a medicine supplier linked to the Medicines table."""

    name: str
    contact: str = ""
    city: str = ""
    email: str = ""
    id: int | None = None

    def validate(self) -> None:
        if not self.name.strip():
            raise ValueError("Supplier name is required.")


@dataclass
class Medicine:
    """Represents a medicine batch stored in the Indian pharmacy inventory."""

    medicine_id: str
    name: str
    category: str
    batch_number: str
    manufacturing_date: str  # YYYY-MM-DD
    expiry_date: str  # YYYY-MM-DD
    purchase_price: float
    selling_price: float
    quantity: int
    min_stock_level: int
    supplier_name: str
    supplier_contact: str = ""
    hsn_code: str = "30049099"
    gst_percent: float = 12.0
    unit_type: str = "Strip"
    supplier_id: int | None = None
    id: int | None = None
    updated_at: str = ""

    def validate(self) -> None:
        """Validate all numeric, date, and category constraints before saving."""
        self.medicine_id = normalize_medicine_id(self.medicine_id)
        if not self.name.strip():
            raise ValueError("Medicine name is required.")
        if self.category not in VALID_CATEGORIES:
            raise ValueError(
                f"Invalid category '{self.category}'. "
                f"Choose from: {', '.join(VALID_CATEGORIES)}."
            )
        if self.unit_type not in VALID_UNIT_TYPES:
            raise ValueError(
                f"Invalid unit type '{self.unit_type}'. "
                f"Choose from: {', '.join(VALID_UNIT_TYPES)}."
            )
        if not self.batch_number.strip():
            raise ValueError("Batch number is required.")
        if not self.supplier_name.strip():
            raise ValueError("Supplier name is required.")

        if self.purchase_price < 0 or self.selling_price < 0:
            raise ValueError("Purchase and selling prices cannot be negative.")
        if self.quantity < 0:
            raise ValueError("Available quantity cannot be negative.")
        if self.min_stock_level < 0:
            raise ValueError("Minimum stock level cannot be negative.")
        if self.gst_percent < 0 or self.gst_percent > 28:
            raise ValueError("Configurable GST percentage must be between 0 and 28.")

        mfg = parse_iso_date(self.manufacturing_date, "Manufacturing date")
        exp = parse_iso_date(self.expiry_date, "Expiry date")
        if exp <= mfg:
            raise ValueError("Expiry date must be later than manufacturing date.")

        self.manufacturing_date = mfg.isoformat()
        self.expiry_date = exp.isoformat()
        self.hsn_code = sanitize_hsn_code(self.hsn_code)
        self.batch_number = self.batch_number.strip().upper()
        self.name = self.name.strip()
        self.supplier_name = self.supplier_name.strip()

    def days_until_expiry(self, reference_date: date | None = None) -> int:
        """Return signed number of days until expiry (negative means expired)."""
        today = reference_date or date.today()
        exp = date.fromisoformat(self.expiry_date)
        return (exp - today).days

    def is_expired(self, reference_date: date | None = None) -> bool:
        return self.days_until_expiry(reference_date) < 0

    def expiry_status(self, reference_date: date | None = None) -> str:
        """Classify expiry bucket using real calendar-date comparisons."""
        days = self.days_until_expiry(reference_date)
        if days < 0:
            return "expired"
        if days <= 30:
            return "expiring_30"
        if days <= 60:
            return "expiring_60"
        if days <= 90:
            return "expiring_90"
        return "valid"

    def stock_status(self) -> str:
        """Classify stock health as out_of_stock, low_stock, or in_stock."""
        if self.quantity <= 0:
            return "out_of_stock"
        if self.quantity <= self.min_stock_level:
            return "low_stock"
        return "in_stock"


@dataclass
class SaleItem:
    """Single line item belonging to a pharmacy invoice (Sale_Items table)."""

    medicine_db_id: int
    medicine_id: str
    medicine_name: str
    batch_number: str
    hsn_code: str
    unit_type: str
    quantity: int
    unit_price: float
    gst_percent: float
    line_subtotal: float
    line_gst_amount: float
    line_total: float
    id: int | None = None
    sale_id: int | None = None


@dataclass
class Sale:
    """Pharmacy bill header (Sales table) with linked SaleItem list."""

    invoice_number: str
    sale_date: str  # ISO timestamp
    customer_name: str
    customer_phone: str
    payment_mode: str
    subtotal: float
    cgst_amount: float
    sgst_amount: float
    total_gst: float
    grand_total: float
    items: list[SaleItem] = field(default_factory=list)
    id: int | None = None
