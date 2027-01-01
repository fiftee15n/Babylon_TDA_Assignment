"""Step 1: standardise, de-duplicate and repair the four raw extracts.

Principle: correct a value only when other data proves the right answer.
Otherwise leave it blank or flag it. Every rule is written to the quality log.
"""
import re

import numpy as np
import pandas as pd

from . import config as c


class QualityLog:
    """Collects what was found, what was changed and why."""

    def __init__(self):
        self.rules, self.changes, self.rows = [], [], []

    def rule(self, file, issue, rows, action, reason):
        self.rules.append(dict(file=file, issue=issue, rows_affected=int(rows), action=action, reason=reason))

    def change(self, file, df, mask, keys, field, old, new, why):
        """Keep old and new values for each corrected cell."""
        if mask.any():
            part = df.loc[mask, keys].astype(str).agg(" | ".join, axis=1)
            self.changes.append(pd.DataFrame(dict(file=file, record=part, field=field,
                                old_value=old[mask].astype(str), new_value=new[mask].astype(str), why=why)))

    def count(self, file, before, duplicates, after):
        self.rows.append(dict(file=file, raw_rows=before, duplicates_removed=duplicates, clean_rows=after))


# ---------- value standardisers ----------
def clean_id(value):
    """'90509', 'emp 90509', ' EMP-90509 ' -> 'EMP-90509'."""
    m = re.fullmatch(r"(?:EMP)?[\s-]*(\d{5})", str(value).strip().upper())
    return f"EMP-{m.group(1)}" if m else None


def clean_unit(value):
    """'JAMUNA', 'Jamuna Unit', 'U-03', 'Unit-3' -> 'U3'."""
    text = str(value).strip().lower()
    for code, name in c.UNITS.items():
        if name.lower() in text:
            return code
    m = re.fullmatch(r"u(?:nit)?[\s-]*0?([1-4])", text)
    return f"U{m.group(1)}" if m else None


def clean_date(value):
    """Slash and dot dates are day first, as the brief says."""
    if hasattr(value, "year"):
        return pd.Timestamp(value)
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d.%m.%Y", "%d-%b-%y"):
        try:
            return pd.to_datetime(str(value).strip(), format=fmt)
        except ValueError:
            pass
    return pd.NaT


def clean_month(value):
    """'2026-07', '07/2026', 'Jul-26', 'July 2026' -> '2026-07'."""
    for fmt in ("%Y-%m", "%m/%Y", "%b-%y", "%B %Y"):
        try:
            return pd.to_datetime(str(value).strip(), format=fmt).strftime("%Y-%m")
        except ValueError:
            pass
    return None


def clean_number(value):
    """'BDT 17,750' -> 17750, '3,664 pcs' -> 3664, blank -> NaN."""
    text = re.sub(r"(?i)bdt|pcs|,|\s", "", str(value))
    try:
        return float(text)
    except ValueError:
        return np.nan


def clean_status(value):
    return {"P": "P", "PRESENT": "P", "A": "A", "ABSENT": "A", "L": "L", "LEAVE": "L"}.get(str(value).strip().upper())


def clean_department(value):
    text = str(value).strip().lower()
    names = {"sewing": "Sewing", "sewng": "Sewing", "hr & admin": "HR & Admin", "": "Not recorded"}
    return names.get(text, text.title())


def minutes(value):
    m = re.fullmatch(r"(\d{1,2}):(\d{2})", str(value).strip())
    return int(m.group(1)) * 60 + int(m.group(2)) if m else np.nan


def apply(series, func):
    """Run a standardiser once per distinct value (fast on 92k rows)."""
    return series.map({v: func(v) for v in series.unique()})


def require_parsed(df, columns, file):
    """Stop the run if a new, unknown format appears instead of losing it silently."""
    for col in columns:
        if df[col].isna().any():
            raise ValueError(f"{file}: {int(df[col].isna().sum())} values in '{col}' could not be read")


def is_ten_times(value, expected):
    return (value - expected * 10).abs() <= 10 * c.MONEY_TOLERANCE


# ---------- file cleaners ----------
def load_raw(raw_dir=c.RAW_DIR):
    csv = dict(dtype=str, keep_default_na=False)
    return dict(
        employees=pd.read_csv(raw_dir / "employee_master.csv", **csv),
        attendance=pd.read_csv(raw_dir / "attendance_daily.csv", **csv),
        payroll=pd.read_excel(raw_dir / "payroll_monthly.xlsx", dtype=object),
        operations=pd.read_excel(raw_dir / "unit_operations_log.xlsx", dtype=object),
    )


def clean_payroll(raw, log):
    f, d = "payroll", raw.copy()
    d["emp_id"], d["month"], d["unit"] = apply(d.emp_id, clean_id), apply(d.pay_month, clean_month), apply(d.unit, clean_unit)
    require_parsed(d, ["emp_id", "month", "unit"], f)
    money = ["basic_salary", "earned_gross", "absent_days", "ot_hours_paid", "ot_amount",
             "attendance_bonus", "absent_deduction", "net_pay"]
    log.rule(f, "Gross pay stored as text ('BDT 17,750')", d.earned_gross.map(lambda v: isinstance(v, str)).sum(),
             "Converted to numbers", "Text cannot be added up")
    for col in money:
        d[col] = d[col].map(clean_number)
    n = len(d)
    d = d.drop_duplicates(["emp_id", "month"]).reset_index(drop=True)
    log.rule(f, "Same employee and month entered twice", n - len(d), "Kept one row", "All fields match; keeping both would double count pay")
    log.count(f, n, n - len(d), len(d))
    keys = ["emp_id", "month"]

    expected_ot = (d.ot_hours_paid * 2 * d.basic_salary / c.OT_DIVISOR).round()
    bad = is_ten_times(d.ot_amount, expected_ot) & (expected_ot > 0)
    log.change(f, d, bad, keys, "ot_amount", d.ot_amount, expected_ot, "Ten times the pay formula")
    log.rule(f, "OT amount ten times too big", bad.sum(), "Replaced with hours x 2 x basic / 208", "The stated net pay already agrees with the smaller figure")
    d["ot_amount"] = d.ot_amount.mask(bad, expected_ot)

    expected_net = d.earned_gross - d.absent_deduction + d.attendance_bonus + d.ot_amount
    blank = d.net_pay.isna()
    log.change(f, d, blank, keys, "net_pay", d.net_pay, expected_net, "Blank")
    log.rule(f, "Net pay blank", blank.sum(), "Calculated from the brief's formula", "All inputs are present")
    bad = is_ten_times(d.net_pay, expected_net)
    log.change(f, d, bad, keys, "net_pay", d.net_pay, expected_net, "Ten times the pay formula")
    log.rule(f, "Net pay ten times too big", bad.sum(), "Replaced with the formula result", "Exactly ten times the calculated pay")
    d["net_pay"] = d.net_pay.mask(blank | bad, expected_net)
    return d[["month", "emp_id", "unit", *money, "payment_mode"]]


def clean_employees(raw, payroll, log):
    f, d = "employees", raw.copy()
    d["emp_id"], d["unit"] = apply(d.emp_id, clean_id), apply(d.unit, clean_unit)
    require_parsed(d, ["emp_id", "unit"], f)
    for col in ("join_date", "exit_date"):
        parsed = apply(d[col], clean_date)
        if (parsed.isna() & d[col].str.strip().ne("")).any():
            raise ValueError(f"{f}: unreadable {col}")
        d[col] = pd.to_datetime(parsed)
    d["basic_salary"] = d.basic_salary.map(clean_number)
    d["department"] = apply(d.department, clean_department)
    for col in ("gender", "exit_reason"):
        d[col] = d[col].str.strip().replace("", "Not recorded")
    n = len(d)
    d = d.drop_duplicates("emp_id").reset_index(drop=True)
    log.rule(f, "Same employee listed twice", n - len(d), "Kept one row", "All fields match")
    log.count(f, n, n - len(d), len(d))

    paid_basic = d.emp_id.map(payroll.groupby("emp_id").basic_salary.median())
    bad = is_ten_times(d.basic_salary, paid_basic)
    log.change(f, d, bad, ["emp_id"], "basic_salary", d.basic_salary, paid_basic, "Ten times the payroll salary")
    log.rule(f, "Basic salary ten times too big", bad.sum(), "Replaced with the payroll salary", "Payroll shows the same figure without the extra zero")
    d["basic_salary"] = d.basic_salary.mask(bad, paid_basic)

    wrong = d.exit_date.notna() & d.status.eq("Active")
    log.rule(f, "Marked Active but has an exit date", wrong.sum(), "Treated as exited", "None has attendance after the exit date")
    d["status"] = np.where(d.exit_date.notna(), "Exited", "Active")
    log.rule(f, "Department blank", d.department.eq("Not recorded").sum(), "Shown as 'Not recorded'", "No other file holds it")
    log.rule(f, "Gender blank", d.gender.eq("Not recorded").sum(), "Shown as 'Not recorded'", "No other file holds it")
    log.rule(f, "Join date blank", d.join_date.isna().sum(), "Left blank; counted in headcount from first attendance", "The true date is unknown")
    log.rule(f, "Left, but no exit reason", (d.exit_date.notna() & d.exit_reason.eq("Not recorded")).sum(), "Shown as 'Not recorded'", "Guessing would distort the reasons for leaving")
    return d


def clean_attendance(raw, employees, log):
    f, d = "attendance", raw.copy()
    d["emp_id"], d["date"], d["status"] = apply(d.emp_id, clean_id), pd.to_datetime(apply(d.att_date, clean_date)), apply(d.status, clean_status)
    blank_unit = d.unit.str.strip().eq("")
    d["unit"] = apply(d.unit, clean_unit)
    require_parsed(d, ["emp_id", "date", "status"], f)
    if (d.unit.isna() & ~blank_unit).any():
        raise ValueError("attendance: unreadable unit")
    n = len(d)
    # Sorting first makes the row we keep independent of file order
    d = d.sort_values(["emp_id", "date", "unit"]).drop_duplicates(["emp_id", "date"]).reset_index(drop=True)
    log.rule(f, "Same employee and day recorded twice", n - len(d), "Kept one row", "A person has one attendance record a day")
    log.count(f, n, n - len(d), len(d))

    blank = d.unit.isna()
    d["unit"] = d.unit.fillna(d.emp_id.map(employees.set_index("emp_id").unit))
    log.rule(f, "Unit blank", blank.sum(), "Filled from the employee master", "Wherever both exist, the two files agree")

    d["in_min"], d["out_min"] = apply(d.in_time, minutes), apply(d.out_time, minutes)
    d["ot_hours"] = d.ot_hours.map(clean_number).abs().where(lambda s: d.ot_hours.map(clean_number) >= 0)  # -0.0 -> 0.0
    raw_ot = d.ot_hours
    entered = raw.ot_hours.map(clean_number)
    # Valid rows show OT = time after 17:00, rounded down to the half hour
    from_clock = (np.floor((d.out_min - c.SHIFT_END_MIN) / 30) / 2).clip(lower=0)
    present = d.status.eq("P")
    impossible = present & raw_ot.gt(c.MAX_VALID_OT)
    missing = present & raw_ot.isna()
    fix = impossible | missing
    log.change(f, d, fix, ["emp_id", "date"], "ot_hours", raw_ot, from_clock, "Blank or impossible")
    n_bad = int((entered.lt(0) | entered.gt(c.MAX_VALID_OT)).sum())
    log.rule(f, "OT impossible (24, 48, 99 or -3 hours)", n_bad, "Recalculated from out-time", "Valid rows equal time after 17:00, rounded down to the half hour")
    log.rule(f, "OT blank", int(entered.isna().sum()), "Recalculated from out-time", "Same rule as above")
    d["ot_hours"] = raw_ot.mask(fix, from_clock).where(present, 0.0)
    require_parsed(d, ["ot_hours"], f)

    d["known_employee"] = d.emp_id.isin(employees.emp_id)
    log.rule(f, "Attendance for IDs not in the employee master", (~d.known_employee).sum(), "Flagged and left out of KPIs",
             f"{d.loc[~d.known_employee, 'emp_id'].nunique()} IDs; identical times every day and more than one unit")
    d["month"] = d.date.dt.strftime("%Y-%m")
    return d[["date", "month", "emp_id", "unit", "status", "in_time", "out_time", "ot_hours", "known_employee"]]


def clean_operations(raw, log):
    f, d = "operations", raw.copy()
    d["date"], d["unit"] = pd.to_datetime(apply(d.log_date, clean_date)), apply(d.unit, clean_unit)
    require_parsed(d, ["date", "unit"], f)
    numbers = ["planned_pcs", "produced_pcs", "rework_pcs", "downtime_min", "safety_incidents"]
    for col in numbers:
        d[col] = d[col].map(clean_number)
    n = len(d)
    d = d.drop_duplicates(["unit", "date"]).sort_values(["date", "unit"]).reset_index(drop=True)
    log.rule(f, "Same unit and day logged twice", n - len(d), "Kept one row", "All fields match")
    log.count(f, n, n - len(d), len(d))
    keys = ["unit", "date"]

    usual_plan = d.groupby("unit").planned_pcs.transform("median")
    blank = d.planned_pcs.isna()
    log.change(f, d, blank, keys, "planned_pcs", d.planned_pcs, usual_plan, "Blank")
    log.rule(f, "Daily plan blank", blank.sum(), "Filled with the unit's usual plan", "Each unit's plan is the same every day")
    d["planned_pcs"] = d.planned_pcs.fillna(usual_plan)

    tenth = d.produced_pcs / 10
    bad = d.produced_pcs.gt(3 * d.planned_pcs) & tenth.between(0.5 * d.planned_pcs, 1.5 * d.planned_pcs)
    log.change(f, d, bad, keys, "produced_pcs", d.produced_pcs, tenth, "Ten times normal output")
    log.rule(f, "Output ten times too big", bad.sum(), "Divided by 10", "The corrected figure fits the unit's normal range")
    d["produced_pcs"] = d.produced_pcs.mask(bad, tenth)
    log.rule(f, "Rework blank", d.rework_pcs.isna().sum(), "Left blank; day excluded from the rework rate", "There is no reliable way to estimate it")
    d["audit_remarks"] = d.audit_remarks.fillna("").astype(str).str.strip()
    d["month"] = d.date.dt.strftime("%Y-%m")
    return d[["date", "month", "unit", *numbers, "audit_remarks"]]


def clean_all(raw):
    log = QualityLog()
    formats = [("employees", "emp_id", clean_id), ("attendance", "emp_id", clean_id), ("payroll", "emp_id", clean_id)]
    for file, col, func in formats:
        log.rule(file, "Employee ID in a non-standard format", (raw[file][col].astype(str) != apply(raw[file][col], func)).sum(),
                 "Converted to one format (EMP- and five digits)", "Needed to match people across files")
    for file in raw:
        u = raw[file].unit.astype(str)
        log.rule(file, "Unit written another way", (~u.isin(c.UNITS.values()) & u.str.strip().ne("")).sum(), "Converted to U1-U4", "Needed to match units across files")
    payroll = clean_payroll(raw["payroll"], log)
    employees = clean_employees(raw["employees"], payroll, log)
    attendance = clean_attendance(raw["attendance"], employees, log)
    operations = clean_operations(raw["operations"], log)
    return dict(employees=employees, attendance=attendance, payroll=payroll, operations=operations), log
