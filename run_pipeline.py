"""Rebuild everything from the raw files:  python run_pipeline.py"""
import json
import time

import pandas as pd

from src import config as c
from src.clean import clean_all, load_raw
from src.export import write_dashboard
from src.metrics import headline_numbers, leavers, unit_daily, unit_monthly, workforce
from src.reconcile import reconcile


def mask(ids, prefix):
    """Stable codes that do not reveal the employee ID."""
    shuffled = pd.Series(sorted(set(ids))).sample(frac=1, random_state=7)
    return {real: f"{prefix}-{i:02d}" for i, real in enumerate(shuffled, 1)}


def build(raw_dir=c.RAW_DIR):
    data, log = clean_all(load_raw(raw_dir))
    checks = reconcile(data)
    daily = unit_daily(data)
    monthly = unit_monthly(data, daily, checks)
    left = leavers(data)
    gaps, paid = checks["ot_gaps"], checks["unmatched"]
    public = dict(
        unit_daily=daily, unit_monthly=monthly, leavers=left, workforce=workforce(data),
        # Masked and without money, because pay per hour would reveal a salary
        ot_gap_by_employee=gaps.assign(person=gaps.emp_id.map(mask(gaps.emp_id, "Employee")))
        .groupby(["person", "unit", "department", "designation"]).agg(
            months=("month", "nunique"), ot_hours_paid=("ot_hours_paid", "sum"),
            ot_hours_recorded=("ot_hours_recorded", "sum"), unsupported_hours=("ot_gap_hours", "sum")).reset_index()
        .sort_values("unsupported_hours", ascending=False),
        unmatched_ids=paid.assign(person=paid.emp_id.map(mask(paid.emp_id, "Unknown"))).groupby(["person", "unit"]).agg(
            months_paid=("month", "nunique"), first_month=("month", "min"), last_month=("month", "max"),
            payment_mode=("payment_mode", "first")).reset_index(),
        data_quality_log=pd.DataFrame(log.rules).query("rows_affected > 0").sort_values("file", kind="stable"),
        row_counts=pd.DataFrame(log.rows))
    private = dict(
        employees_clean=data["employees"], attendance_clean=data["attendance"], payroll_clean=data["payroll"],
        exceptions_unmatched_pay=paid, exceptions_ot_gaps=gaps,
        exceptions_unknown_attendance=data["attendance"].query("not known_employee"),
        value_changes=pd.concat(log.changes, ignore_index=True) if log.changes else pd.DataFrame())
    return public, private, headline_numbers(monthly, daily, data, checks, left)


def main():
    t = time.time()
    public, private, kpis = build()
    for folder, tables in ((c.PUBLIC_DIR, public), (c.PRIVATE_DIR, private)):
        folder.mkdir(exist_ok=True)
        for name, df in tables.items():
            df.to_csv(folder / f"{name}.csv", index=False, float_format="%.10g", lineterminator="\n")
    (c.PUBLIC_DIR / "headline_numbers.json").write_text(json.dumps(kpis, indent=2) + "\n", encoding="utf-8", newline="\n")
    write_dashboard(public, kpis, c.ROOT / "dashboard")
    print(public["row_counts"].to_string(index=False))
    print(f"\nDone in {time.time() - t:.0f}s. Public files: {c.PUBLIC_DIR.name}/   Employee-level files: {c.PRIVATE_DIR.name}/")


if __name__ == "__main__":
    main()
