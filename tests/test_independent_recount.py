"""Recounts the headline numbers straight from the raw files with plain Python.

It shares no code with src/, so a mistake in the pipeline is unlikely to be repeated here.
Skipped where the raw files are absent (for example on GitHub).
"""
import csv
import datetime as dt
import json
import re
from collections import defaultdict
from pathlib import Path

import openpyxl
import pytest

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(not (ROOT / "data/attendance_daily.csv").exists(), reason="raw files are not shared")
NAMES = {"padma": 1, "meghna": 2, "jamuna": 3, "karnaphuli": 4}
MONTH = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}


def who(v):
    return int(re.search(r"\d{5}", str(v))[0])


def unit(v):
    word = str(v).lower().split()
    return next((NAMES[w] for w in word if w in NAMES), None) or (int(str(v).strip()[-1]) if str(v).strip() else None)


def day(v):
    if isinstance(v, dt.datetime):
        return v.date()
    a, b, y = re.split(r"[-/.]", v.strip())
    if len(a) == 4:
        return dt.date(int(a), int(b), int(y))
    return dt.date(int(y) if len(y) == 4 else 2000 + int(y), MONTH.get(b.lower()) or int(b), int(a))


def month(v):
    v = str(v)
    year = re.search(r"20\d\d", v)
    word = re.search(r"[A-Za-z]{3}", v)
    return MONTH[word[0].lower()] if word else int(re.sub(r"20\d\d|[-/]", "", v)) if year else None


def sheet(name):
    rows = openpyxl.load_workbook(ROOT / "data" / name, read_only=True).active.iter_rows(values_only=True)
    head = next(rows)
    return [dict(zip(head, r)) for r in rows]


def value(v):
    digits = re.sub(r"[^\d.]", "", str(v)) if v is not None else ""
    return float(digits) if digits else None


@pytest.fixture(scope="module")
def k():
    return json.loads((ROOT / "cleaned_data/headline_numbers.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def staff():
    with open(ROOT / "data/employee_master.csv", encoding="utf-8") as f:
        return {who(r["emp_id"]): r for r in csv.DictReader(f)}


@pytest.fixture(scope="module")
def punches(staff):
    """(employee, date) -> (unit, status, OT hours). OT always comes from out-time, not the OT column."""
    out = {}
    with open(ROOT / "data/attendance_daily.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            e = who(r["emp_id"])
            if e in staff:
                h = 0.0
                if r["out_time"]:
                    hh, mm = map(int, r["out_time"].split(":"))
                    h = ((hh - 17) * 60 + mm) // 30 / 2
                out[e, day(r["att_date"])] = (unit(staff[e]["unit"]), r["status"].strip()[0].upper(), h)
    return out


@pytest.fixture(scope="module")
def payslips():
    return {(who(r["emp_id"]), month(r["pay_month"])): r for r in sheet("payroll_monthly.xlsx")}


def test_people_measures(k, punches):
    for m, tag in ((6, "jun"), (11, "nov")):
        rows = [v for (e, d), v in punches.items() if v[0] == 3 and d.month == m]
        present = [v for v in rows if v[1] == "P"]
        assert sum(v[1] == "A" for v in rows) / len(rows) == pytest.approx(k[f"jamuna_absence_rate_{tag}"])
        assert sum(v[2] for v in present) / len(present) == pytest.approx(k[f"jamuna_ot_per_present_day_{tag}"])


def test_production_measures(k):
    plan = {1: 3780, 2: 3680, 3: 4750, 4: 3550}
    days = {(unit(r["unit"]), day(r["log_date"])): r for r in sheet("unit_operations_log.xlsx")}
    for m, tag in ((6, "jun"), (11, "nov")):
        rows = [r for (u, d), r in days.items() if u == 3 and d.month == m]
        made = [v / 10 if (v := value(r["produced_pcs"])) > 9000 else v for r in rows]
        assert sum(made) / (plan[3] * len(rows)) == pytest.approx(k[f"jamuna_output_vs_plan_{tag}"])
        checked = [(value(r["rework_pcs"]), p) for r, p in zip(rows, made) if r["rework_pcs"] is not None]
        assert sum(a for a, _ in checked) / sum(b for _, b in checked) == pytest.approx(k[f"jamuna_rework_rate_{tag}"])
        assert sum(r["safety_incidents"] for r in rows) == k[f"jamuna_safety_incidents_{tag}"]


def test_leavers(k, staff):
    left = defaultdict(int)
    for r in staff.values():
        if r["exit_date"]:
            left[f"U{unit(r['unit'])}"] += 1
    assert dict(left) == k["leavers_by_unit"]


def test_unmatched_payments(k, staff, payslips):
    rows = [r for (e, _), r in payslips.items() if e not in staff]
    pay = sum(value(r["earned_gross"]) - r["absent_deduction"] + r["attendance_bonus"] + round(r["ot_hours_paid"] * 2 * r["basic_salary"] / 208) for r in rows)
    assert len({who(r["emp_id"]) for r in rows}) == k["unmatched_ids"]
    assert pay == pytest.approx(k["unmatched_pay_bdt"], abs=len(rows))


def test_unsupported_overtime(k, staff, punches, payslips):
    worked = defaultdict(float)
    for (e, d), v in punches.items():
        worked[e, d.month] += v[2]
    gaps = {key: r["ot_hours_paid"] - worked[key] for key, r in payslips.items() if key[0] in staff}
    big = {key: g for key, g in gaps.items() if g > 1}
    assert sum(big.values()) == k["unsupported_ot_hours"]
    assert len({e for e, _ in big}) == k["unsupported_ot_employees"]
    assert sum(g * 2 * payslips[key]["basic_salary"] / 208 for key, g in big.items()) == pytest.approx(k["unsupported_ot_bdt"])


def test_costs_gap_and_turnover(k, staff, payslips):
    days = {(unit(r["unit"]), day(r["log_date"])): value(r["produced_pcs"]) for r in sheet("unit_operations_log.xlsx")}
    for m, tag in ((6, "jun"), (11, "nov")):
        made = [v / 10 if v > 9000 else v for (u, d), v in days.items() if u == 3 and d.month == m]
        slips = [r for (_, mm), r in payslips.items() if mm == m and unit(r["unit"]) == 3]
        ot = sum(r["ot_hours_paid"] * 2 * r["basic_salary"] / 208 for r in slips)
        net = ot + sum(value(r["earned_gross"]) - r["absent_deduction"] + r["attendance_bonus"] for r in slips)
        assert ot / sum(made) == pytest.approx(k[f"jamuna_ot_cost_per_piece_{tag}"], abs=.01)
        assert net / sum(made) == pytest.approx(k[f"jamuna_pay_cost_per_piece_{tag}"], abs=.01)
        assert 4750 - sum(made) / len(made) == pytest.approx(k[f"jamuna_gap_per_day_{tag}"])
    june = dt.date(2026, 6, 1)
    for u in range(1, 5):
        team = [r for r in staff.values() if unit(r["unit"]) == u]
        # Nobody with a blank join date started after 1 June (see the pipeline's assumption)
        start = sum(not r["join_date"] or day(r["join_date"]) < june for r in team)
        left = sum(bool(r["exit_date"]) for r in team)
        end = len(team) - left
        assert left / ((start + end) / 2) == pytest.approx(k["turnover_by_unit"][f"U{u}"])


def test_safety_and_long_weeks(k, punches):
    days = {(unit(r["unit"]), day(r["log_date"])): r for r in sheet("unit_operations_log.xlsx")}
    total = defaultdict(int)
    for (u, _), r in days.items():
        total[f"U{u}"] += r["safety_incidents"]
    assert dict(total) == k["safety_by_unit"]
    notes = [str(r["audit_remarks"]) for (u, _), r in days.items() if u == 3]
    assert sum("Fatigue" in n for n in notes) == k["jamuna_fatigue_remarks"] and sum("Needle injury" in n for n in notes) == k["jamuna_needle_remarks"]
    weeks = defaultdict(list)
    for (e, d), (u, state, ot) in punches.items():
        if u == 3 and state == "P":
            if d < dt.date(2026, 6, 6) or d > dt.date(2026, 11, 26):
                continue      # part-weeks at the start and end of the data
            weeks[e, (d - dt.date(2026, 5, 30)).days // 7].append((d, 8 + ot))      # 30 May 2026 is a Saturday
    for m, tag in ((6, "jun"), (8, "aug"), (11, "nov")):
        hours = [sum(h for _, h in w) for w in weeks.values() if max(d for d, _ in w).month == m]
        assert sum(h > 60 for h in hours) / len(hours) == pytest.approx(k[f"jamuna_long_week_share_{tag}"])


def test_business_rules_from_the_brief(k, punches):
    assert not [d for _, d in punches if d.weekday() == 4], "Friday is the weekly holiday"
    for name in ("net_pay", "ot_amount", "absent_deduction"):
        assert k["reconciliation"][f"{name}_formula_errors"] == 0
    for r in sheet("payroll_monthly.xlsx"):      # raw rows, before any cleaning
        assert abs(r["absent_deduction"] - r["absent_days"] * r["basic_salary"] / 30) < 1
    with open(ROOT / "data/attendance_daily.csv", encoding="utf-8") as f:      # standard shift: in by 08:00, out at 17:00 or later
        assert all(r["in_time"].zfill(5) <= "08:00" and r["out_time"].zfill(5) >= "17:00" for r in csv.DictReader(f) if r["in_time"])


def test_log_reasons_are_true(staff, punches):
    """The quality log says nobody marked Active has attendance after their exit date."""
    for (e, d) in punches:
        if staff[e]["exit_date"]:
            assert d <= day(staff[e]["exit_date"])


def test_duplicates_really_are_copies(staff):
    """Dropping a repeat must not lose different information (known employees only)."""
    seen = {}
    with open(ROOT / "data/attendance_daily.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            e = who(r["emp_id"])
            if e in staff:
                now = (r["status"].strip()[0].upper(), r["in_time"], r["out_time"], r["ot_hours"])
                assert seen.setdefault((e, day(r["att_date"])), now) == now
    slips = {}
    for r in sheet("payroll_monthly.xlsx"):
        now = tuple(value(r[x]) for x in ("basic_salary", "earned_gross", "absent_days", "ot_hours_paid", "ot_amount", "net_pay"))
        assert slips.setdefault((who(r["emp_id"]), month(r["pay_month"])), now) == now
