"""Paths, business rules and assumptions in one place."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data"
PUBLIC_DIR = ROOT / "cleaned_data"      # safe to publish: totals and masked codes only
PRIVATE_DIR = ROOT / "private_output"   # employee-level, never committed

UNITS = {"U1": "Padma", "U2": "Meghna", "U3": "Jamuna", "U4": "Karnaphuli"}
MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]
PERIOD_START, PERIOD_END = "2026-06-01", "2026-11-30"

# From the brief
SHIFT_END_MIN = 17 * 60          # 17:00 in minutes after midnight
NORMAL_HOURS = 8
OT_DIVISOR = 208                 # OT rate per hour = 2 x basic / 208
ABSENCE_DIVISOR = 30             # deduction per absent day = basic / 30

# My assumptions
MAX_VALID_OT = 8                 # hours a day; anything above is treated as an entry error
OT_TOLERANCE = 1.0               # hours a month; smaller paid-vs-recorded gaps are ignored
MONEY_TOLERANCE = 2              # BDT, allows for rounding
LONG_WEEK_HOURS = 60             # threshold used to count very long weeks

# Traffic-light limits for the dashboard (my judgement; management may change them)
ACT_LIMITS = dict(output_vs_plan=0.90, rework_rate=0.06, absence_rate=0.07)
WATCH_LIMITS = dict(output_vs_plan=0.96, rework_rate=0.04, absence_rate=0.05)
