"""Checks the files the dashboard, slides and README rely on."""
import json
import re

import pandas as pd
import pytest

from src import config as c

read = lambda n: pd.read_csv(c.PUBLIC_DIR / f"{n}.csv")
K = json.loads((c.PUBLIC_DIR / "headline_numbers.json").read_text(encoding="utf-8"))
WEB = json.loads((c.ROOT / "dashboard/data/dashboard.json").read_text(encoding="utf-8"))


def test_every_unit_has_every_working_day():
    d = read("unit_daily")
    dates = pd.to_datetime(d.date)
    workdays = [x for x in pd.date_range(c.PERIOD_START, c.PERIOD_END) if x.dayofweek != 4]
    assert len(d) == 4 * len(workdays) == 628
    assert not d.duplicated(["date", "unit"]).any() and dates.dt.dayofweek.ne(4).all()


def test_values_are_plausible():
    d = read("unit_daily")
    assert (d.produced_pcs / d.planned_pcs).between(0.5, 1.5).all()
    assert (d.present + d.absent + d.on_leave == d.rostered).all()
    assert (d.ot_hours / d.present).between(0, c.MAX_VALID_OT).all()
    assert d.drop(columns=["rework_pcs", "audit_remarks"]).notna().all().all()


def test_months_add_up_to_days():
    d, m = read("unit_daily"), read("unit_monthly")
    for col in ("planned_pcs", "produced_pcs", "present", "absent", "ot_hours", "safety_incidents"):
        assert d[col].sum() == pytest.approx(m[col].sum())


def test_cost_and_staffing_measures():
    m = read("unit_monthly")
    assert (m.ot_cost_per_piece * m.produced_pcs).tolist() == pytest.approx(m.ot_pay_bdt.tolist())
    assert (m.pay_cost_per_piece * m.produced_pcs).tolist() == pytest.approx(m.net_pay_bdt.tolist())
    assert (m.gap_per_day * m.days).sum() == pytest.approx((m.planned_pcs - m.produced_pcs).sum())
    assert (m.ot_cost_per_piece < m.pay_cost_per_piece).all() and m.turnover_rate.between(0, 1).all()
    assert K["jamuna_ot_cost_per_piece_jun"] < K["jamuna_ot_cost_per_piece_nov_matched"] < K["jamuna_ot_cost_per_piece_nov"]
    assert K["jamuna_pay_cost_per_piece_jun"] < K["jamuna_pay_cost_per_piece_nov_matched"] < K["jamuna_pay_cost_per_piece_nov"]


def test_slices_match_the_monthly_table():
    m = read("unit_monthly")
    by = m.assign(short=m.planned_pcs - m.produced_pcs).groupby("unit_name")[["short", "leavers", "safety_incidents"]].sum()
    s = pd.DataFrame(WEB["shares"]).set_index("unit_name")
    assert s.to_dict() == by.loc[s.index].to_dict()
    assert (s > 0).all().all() and (s.loc["Jamuna"] / s.sum() > .5).all(), "Jamuna is over half of every slice"


def test_background_numbers_add_up():
    b = pd.DataFrame(WEB["background"])
    months, whole = b[b.month != "all"], b[b.month == "all"].set_index("unit_name")
    for col in ("joiners", "ot_hours", "planned_pcs", "produced_pcs", "rework_pcs", "downtime_min"):
        assert months.groupby("unit_name")[col].sum().to_dict() == pytest.approx(whole[col].to_dict())
    people = read("workforce").groupby("unit").people.sum()
    assert {c.UNITS[u]: n for u, n in people.items()} == whole.headcount_end.to_dict()


def test_headcount_rolls_forward():
    m = read("unit_monthly").sort_values(["unit", "month"])
    assert (m.headcount_start + m.joiners - m.leavers == m.headcount_end).all()
    opening = m.groupby("unit").headcount_end.shift()
    assert (opening.dropna() == m.headcount_start[opening.notna()]).all()


def test_every_removed_row_is_accounted_for():
    r = read("row_counts")
    assert (r.raw_rows - r.duplicates_removed == r.clean_rows).all()


def test_dashboard_file_matches_cleaned_data():
    assert WEB["kpis"] == K
    a = pd.DataFrame(WEB["monthly"]).sort_values(["unit_name", "month"]).reset_index(drop=True)
    b = read("unit_monthly").sort_values(["unit_name", "month"]).reset_index(drop=True)
    for col in ("output_vs_plan", "rework_rate", "absence_rate", "ot_per_present_day", "unmatched_pay_bdt"):
        assert a[col].tolist() == pytest.approx(b[col].tolist(), abs=1e-5)
    for n in ("unit_monthly", "unit_daily", "data_quality_log"):
        assert (c.ROOT / f"dashboard/public/downloads/{n}.csv").read_bytes() == (c.PUBLIC_DIR / f"{n}.csv").read_bytes()


def test_headline_claims_are_true():
    m = read("unit_monthly").set_index(["unit", "month"])
    j = m.loc["U3"].output_vs_plan
    assert all(j[a] > j[b] for a, b in zip(c.MONTHS[1:], c.MONTHS[2:])), "'further behind every month since July'"
    assert K["jamuna_ot_per_present_day_nov"] > 2 * K["jamuna_ot_per_present_day_jun"], "'more than doubled'"
    assert m.loc["U3"].pcs_per_person_day.between(29, 31).all(), "'about 30 pieces a day'"
    padma = m.loc["U1"].output_vs_plan
    assert all(padma[a] > padma[b] for a, b in zip(c.MONTHS, c.MONTHS[1:])), "'Padma has slipped every month'"
    assert K["safety_by_unit"]["U3"] > K["others_safety_total"], "'more than the other three together'"
    assert K["others_long_week_unit_nov"] == "Meghna" and round(K["others_long_week_share_nov_max"], 2) == .02
    readme = (c.ROOT / "README.md").read_text(encoding="utf-8")
    assert f"In November, {K['jamuna_long_week_share_nov']:.0%} of working weeks" in readme
    assert m.loc["U3"].long_week_share["2026-08":].between(.45, .52).all(), "'near half from August onwards'"
    # Targets on the action slide must agree with the data
    nov, jun = m.loc[("U3", "2026-11")], m.loc[("U3", "2026-06")]
    for row, name in ((nov, "nov"), (jun, "jun")):
        staff = nov.headcount_end + K[f"jamuna_hires_needed_{name}_attendance"]
        assert staff * row.present / row.rostered * nov.pcs_per_person_day == pytest.approx(4750)
    assert K["jamuna_ot_per_present_day_jul"] < 2 and K["jamuna_rework_rate_jul"] > .04, "2 hours was not low enough for 4% rework"
    others = m.drop("U3", level="unit")
    assert others.output_vs_plan.min() > .95 and others.rework_rate.max() < .035, "'broadly stable'"
    index = pd.DataFrame(WEB["jamunaIndex"])
    matched = K["jamuna_payroll_index_nov_matched"]
    assert index.output.iloc[-1] < 80 and index.payroll.iloc[-1] > 100 and round(matched) == 94, "'output fell much faster than its payroll', with or without the questioned pay"
    j = read("unit_monthly").set_index(["unit", "month"]).loc["U3"]
    share = (j.unmatched_pay_bdt + j.unsupported_ot_bdt)["2026-11"] / (j.pay_cost_per_piece * j.produced_pcs)["2026-11"]
    assert index.payroll.iloc[-1] * (1 - share) == pytest.approx(matched, abs=.01)
    assert K["exceptions_outside_jamuna"] == 0 and K["unmatched_all_cash"]
    assert abs(K["sewing_leaver_ot"] - K["sewing_stayer_ot"]) < .1


def test_no_employee_ids_or_raw_files_in_public_folders():
    for folder in ("cleaned_data", "dashboard/data", "dashboard/public", "slides", "docs"):
        for f in (c.ROOT / folder).rglob("*"):
            if f.suffix in (".csv", ".json", ".md", ".txt"):
                assert not re.search(r"EMP-?\d{5}", f.read_text(encoding="utf-8")), f.name
    ignored = (c.ROOT / ".gitignore").read_text(encoding="utf-8")
    assert all(x in ignored for x in ("/data/", "/private_output/", "Assignment.md", "Assignment.pdf"))
