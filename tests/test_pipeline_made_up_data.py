"""Plants known errors in small invented files and checks each is handled. Needs no company data."""
import pandas as pd
import pytest

from src.clean import clean_all
from src.metrics import rates, status, week_start
from src.reconcile import reconcile

BASIC, GROSS = 10400, 18050      # OT rate = 2 x 10400 / 208 = 100 an hour


def payslip(emp, hours=1.0, absent=0, **change):
    ot, ded = hours * 100, round(absent * BASIC / 30)
    row = dict(pay_month="2026-08", emp_id=emp, unit="U-03", basic_salary=BASIC, earned_gross=GROSS, absent_days=absent, ot_hours_paid=hours,
               ot_amount=ot, attendance_bonus=0, absent_deduction=ded, net_pay=GROSS - ded + ot, payment_mode="Bank")
    return {**row, **change}


@pytest.fixture
def raw():
    staff = lambda i, **x: {**dict(emp_id=i, unit="Jamuna", department="Sewing", designation="Operator", gender="Female", join_date="2025-01-01",
                                   exit_date="", exit_reason="", status="Active", basic_salary=str(BASIC)), **x}
    punch = lambda i, **x: {**dict(att_date="2026-08-01", emp_id=i, unit="Jamuna", status="P", in_time="07:55", out_time="18:10", ot_hours="1.0"), **x}
    ops = lambda d, **x: {**dict(log_date=d, unit="Jamuna", planned_pcs=4750, produced_pcs=4000, rework_pcs=100, downtime_min=30, safety_incidents=0, audit_remarks=None), **x}
    return dict(
        employees=pd.DataFrame([staff("EMP-90001"), staff("EMP-90001"), staff("90002", basic_salary=str(BASIC * 10)), staff("emp 90003"),
                                staff("EMP-90004", exit_date="05/08/2026")]),
        attendance=pd.DataFrame([punch("EMP-90001"), punch("90001", att_date="01/08/2026"), punch("EMP-90002", ot_hours="99", out_time="19:40"),
                                 punch("EMP-90003", ot_hours="", unit=""), punch("EMP-90004", status="Absent", in_time="", out_time="", ot_hours="0.0"),
                                 punch("EMP-99999")]),
        payroll=pd.DataFrame([payslip("EMP-90001", earned_gross="BDT 18,050"), payslip("EMP-90001", earned_gross="BDT 18,050"),
                              payslip("EMP-90002", hours=2.5, ot_amount=2500), payslip("EMP-90003", hours=15, net_pay=None),
                              payslip("EMP-90004", hours=0, absent=1, net_pay=(GROSS - 347) * 10), payslip("EMP-88888", hours=80, payment_mode="Cash")]),
        operations=pd.DataFrame([ops("2026-08-01"), ops("2026-08-01"), ops("02.08.2026", produced_pcs=41000), ops("2026-08-03", planned_pcs=None, rework_pcs=None),
                                 ops("2026-08-04", produced_pcs="4,100 pcs")]))


@pytest.fixture
def cleaned(raw):
    return clean_all(raw)[0]


def test_duplicates_removed(cleaned):
    assert {n: len(d) for n, d in cleaned.items()} == dict(employees=4, attendance=5, payroll=5, operations=4)


def test_ten_times_errors_fixed(cleaned):
    pay = cleaned["payroll"].set_index("emp_id")
    assert cleaned["employees"].basic_salary.eq(BASIC).all()
    assert pay.loc["EMP-90002", "ot_amount"] == 250
    assert pay.loc["EMP-90004", "net_pay"] == GROSS - 347
    assert cleaned["operations"].produced_pcs.max() == 4100


def test_blank_net_pay_and_plan_filled_but_rework_left_blank(cleaned):
    assert cleaned["payroll"].set_index("emp_id").loc["EMP-90003", "net_pay"] == GROSS + 1500
    assert cleaned["operations"].planned_pcs.eq(4750).all()
    assert cleaned["operations"].rework_pcs.isna().sum() == 1


def test_overtime_rebuilt_from_out_time(cleaned):
    ot = cleaned["attendance"].set_index("emp_id").ot_hours
    assert ot["EMP-90002"] == 2.5 and ot["EMP-90003"] == 1.0 and ot["EMP-90004"] == 0


def test_exit_date_beats_active_status(cleaned):
    assert cleaned["employees"].set_index("emp_id").loc["EMP-90004", "status"] == "Exited"


def test_reconciliation_finds_exactly_the_planted_cases(cleaned):
    r = reconcile(cleaned)
    assert r["unmatched"].emp_id.tolist() == ["EMP-88888"]
    assert r["ot_gaps"].emp_id.tolist() == ["EMP-90003"]
    assert r["ot_gaps"].ot_gap_hours.iloc[0] == 14 and r["ot_gaps"].ot_gap_bdt.iloc[0] == 1400
    assert cleaned["attendance"].query("not known_employee").emp_id.tolist() == ["EMP-99999"]


def test_new_format_stops_the_run(raw):
    raw["payroll"].loc[0, "pay_month"] = "Q3"
    with pytest.raises(ValueError, match="month"):
        clean_all(raw)


def test_working_week_starts_saturday():
    days = pd.Series(pd.to_datetime(["2026-08-01", "2026-08-06", "2026-08-08"]))   # Sat, Thu, next Sat
    assert week_start(days).dt.strftime("%m-%d").tolist() == ["08-01", "08-01", "08-08"]


def test_status_limits():
    row = dict(output_vs_plan=.98, rework_rate=.03, absence_rate=.04)
    assert status(row) == "Stable"
    assert status({**row, "output_vs_plan": .95}) == "Watch"
    assert status({**row, "rework_rate": .08}) == "Act now"
