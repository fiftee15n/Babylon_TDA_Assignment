"""Step 2: ask whether HR, attendance and payroll tell the same story."""
import pandas as pd

from . import config as c


def reconcile(data):
    emp, att, pay = data["employees"], data["attendance"], data["payroll"]

    # A. Paid, but not in the HR master and with no attendance
    unmatched = pay[~pay.emp_id.isin(emp.emp_id)].copy()
    unmatched["has_attendance"] = unmatched.emp_id.isin(att.emp_id)

    # B. Hours paid vs hours recorded, per employee and month
    known = att[att.known_employee]
    recorded = known.groupby(["emp_id", "month"]).agg(
        ot_hours_recorded=("ot_hours", "sum"),
        absent_days_recorded=("status", lambda s: (s == "A").sum())).reset_index()
    both = pay.merge(recorded, on=["emp_id", "month"], how="inner").merge(
        emp[["emp_id", "department", "designation"]], on="emp_id")
    both["ot_gap_hours"] = both.ot_hours_paid - both.ot_hours_recorded
    both["ot_gap_bdt"] = both.ot_gap_hours * 2 * both.basic_salary / c.OT_DIVISOR
    ot_gaps = both[both.ot_gap_hours > c.OT_TOLERANCE].copy()

    # C. Anyone with attendance but no pay, or the reverse
    keys_att = set(zip(known.emp_id, known.month))
    keys_pay = set(zip(pay.emp_id, pay.month))

    # D. Does each payslip add up?
    formula = pay.earned_gross - pay.absent_deduction + pay.attendance_bonus + pay.ot_amount
    summary = dict(
        employee_months_compared=len(both),
        absent_day_mismatches=int((both.absent_days != both.absent_days_recorded).sum()),
        ot_small_gaps=int((both.ot_gap_hours.abs().between(0.01, c.OT_TOLERANCE)).sum()),
        ot_underpaid=int((both.ot_gap_hours < -c.OT_TOLERANCE).sum()),
        attended_not_paid=len(keys_att - keys_pay),
        net_pay_formula_errors=int(((pay.net_pay - formula).abs() > c.MONEY_TOLERANCE).sum()),
        ot_amount_formula_errors=int(((pay.ot_amount - pay.ot_hours_paid * 2 * pay.basic_salary / c.OT_DIVISOR).abs() > c.MONEY_TOLERANCE).sum()),
        absent_deduction_formula_errors=int(((pay.absent_deduction - pay.absent_days * pay.basic_salary / c.ABSENCE_DIVISOR).abs() > c.MONEY_TOLERANCE).sum()),
        unit_mismatches=int((pay.merge(emp[["emp_id", "unit"]], on="emp_id", suffixes=("", "_hr"))
                             .pipe(lambda d: d.unit != d.unit_hr)).sum()),
    )
    return dict(unmatched=unmatched, ot_gaps=ot_gaps, compared=both, summary=summary)
