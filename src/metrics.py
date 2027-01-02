"""Step 3: KPIs. Each definition appears once, here."""
import pandas as pd

from . import config as c


def week_start(dates):
    """Working week runs Saturday to Thursday, so weeks start on Saturday."""
    return dates - pd.to_timedelta((dates.dt.dayofweek - 5) % 7, unit="D")


def unit_daily(data):
    att = data["attendance"].query("known_employee")
    people = att.groupby(["date", "unit"]).agg(
        rostered=("emp_id", "size"),
        present=("status", lambda s: (s == "P").sum()),
        absent=("status", lambda s: (s == "A").sum()),
        on_leave=("status", lambda s: (s == "L").sum()),
        ot_hours=("ot_hours", "sum")).reset_index()
    d = data["operations"].merge(people, on=["date", "unit"], how="left", validate="one_to_one")
    d.insert(3, "unit_name", d.unit.map(c.UNITS))
    d["week"] = week_start(d.date)
    return d


def rates(g):
    """KPIs for any grouped slice of unit_daily. Ratios of totals, never averages of ratios."""
    s = g.agg(planned_pcs=("planned_pcs", "sum"), produced_pcs=("produced_pcs", "sum"), rework_pcs=("rework_pcs", "sum"),
              downtime_min=("downtime_min", "sum"), safety_incidents=("safety_incidents", "sum"), days=("date", "nunique"),
              rostered=("rostered", "sum"), present=("present", "sum"), absent=("absent", "sum"), ot_hours=("ot_hours", "sum"),
              checked_pcs=("checked_pcs", "sum"))
    s["output_vs_plan"] = s.produced_pcs / s.planned_pcs
    s["rework_rate"] = s.rework_pcs / s.checked_pcs
    s["downtime_per_day"] = s.downtime_min / s.days
    s["absence_rate"] = s.absent / s.rostered
    s["ot_per_present_day"] = s.ot_hours / s.present
    s["present_per_day"] = s.present / s.days
    s["pcs_per_hour"] = s.produced_pcs / (s.present * c.NORMAL_HOURS + s.ot_hours)
    s["pcs_per_person_day"] = s.produced_pcs / s.present
    return s


def summarise(daily, by):
    d = daily.assign(checked_pcs=daily.produced_pcs.where(daily.rework_pcs.notna()))
    return rates(d.groupby(by)).reset_index()


def status(row):
    """'Act now', 'Watch' or 'Stable'. One breached limit is enough."""
    for label, lim in (("Act now", c.ACT_LIMITS), ("Watch", c.WATCH_LIMITS)):
        if (row["output_vs_plan"] < lim["output_vs_plan"] or row["rework_rate"] > lim["rework_rate"]
                or row["absence_rate"] > lim["absence_rate"]):
            return label
    return "Stable"


def headcount(data):
    """People on the books at each month end, plus joiners and leavers."""
    emp, att = data["employees"], data["attendance"]
    # Blank join date: assume they joined the day before their first attendance,
    # so people already working on 1 June count as existing staff, not joiners.
    first_seen = emp.emp_id.map(att.groupby("emp_id").date.min()) - pd.Timedelta(days=1)
    start = emp.join_date.fillna(first_seen)
    rows = []
    for month in c.MONTHS:
        first = pd.Timestamp(month + "-01")
        last = first + pd.offsets.MonthEnd(0)
        for unit in c.UNITS:
            u = emp.unit == unit
            rows.append(dict(month=month, unit=unit,
                             headcount_start=int((u & (start < first) & ~(emp.exit_date < first)).sum()),
                             headcount_end=int((u & (start <= last) & ~(emp.exit_date <= last)).sum()),
                             joiners=int((u & start.between(first, last)).sum()),
                             leavers=int((u & emp.exit_date.between(first, last)).sum())))
    return pd.DataFrame(rows)


def costs(m):
    """KPIs that need payroll or HR data, so they exist by month but not by week."""
    m["turnover_rate"] = m.leavers / ((m.headcount_start + m.headcount_end) / 2)
    m["gap_per_day"] = (m.planned_pcs - m.produced_pcs) / m.days      # above zero = behind plan
    m["ot_cost_per_piece"] = m.ot_pay_bdt / m.produced_pcs
    m["pay_cost_per_piece"] = m.net_pay_bdt / m.produced_pcs
    return m


def background(monthly):
    """Totals that explain the main KPIs, for each month and for all six months."""
    add_up = ["joiners", "ot_hours", "net_pay_bdt", "payslips", "planned_pcs", "produced_pcs", "rework_pcs", "downtime_min"]
    whole = monthly.groupby(["unit", "unit_name"])[add_up].sum().reset_index().assign(month="all")
    last = monthly[monthly.month == c.MONTHS[-1]].set_index("unit").headcount_end
    whole["headcount_end"] = whole.unit.map(last)                     # people cannot be added across months
    b = pd.concat([whole, monthly[["month", "unit", "unit_name", "headcount_end", *add_up]]], ignore_index=True)
    b["average_net_pay"] = b.net_pay_bdt / b.payslips
    return b[["month", "unit_name", "headcount_end", "joiners", "ot_hours", "average_net_pay",
              "planned_pcs", "produced_pcs", "rework_pcs", "downtime_min"]]


def workforce(data):
    """People on the books at the end of November, by unit and department."""
    e = data["employees"]
    now = e[e.exit_date.isna()]
    return now.groupby(["unit", "department"]).size().rename("people").reset_index()


def unit_monthly(data, daily, checks):
    m = summarise(daily, ["month", "unit"]).merge(headcount(data), on=["month", "unit"], validate="one_to_one")
    pay = data["payroll"].groupby(["month", "unit"]).agg(net_pay_bdt=("net_pay", "sum"), ot_pay_bdt=("ot_amount", "sum"),
                                                         ot_hours_paid=("ot_hours_paid", "sum"), payslips=("emp_id", "size")).reset_index()
    m = m.merge(pay, on=["month", "unit"], validate="one_to_one")

    def total(df, col, name):
        return df.groupby(["month", "unit"])[col].sum().rename(name).reset_index()

    m = m.merge(total(checks["unmatched"], "net_pay", "unmatched_pay_bdt"), how="left").merge(
        total(checks["unmatched"], "ot_hours_paid", "unmatched_ot_hours"), how="left").merge(
        total(checks["ot_gaps"], "ot_gap_hours", "unsupported_ot_hours"), how="left").merge(
        total(checks["ot_gaps"], "ot_gap_bdt", "unsupported_ot_bdt"), how="left")
    extra = ["unmatched_pay_bdt", "unmatched_ot_hours", "unsupported_ot_hours", "unsupported_ot_bdt"]
    m[extra] = m[extra].fillna(0)

    hours = data["attendance"].query("known_employee and status == 'P'")
    w = hours.assign(week=week_start(hours.date), hours=c.NORMAL_HOURS + hours.ot_hours)
    w = w.groupby(["unit", "emp_id", "week"]).agg(hours=("hours", "sum"), last=("date", "max")).reset_index()
    w["month"] = w["last"].dt.strftime("%Y-%m")   # a week belongs to the month it ends in
    # Leave out the weeks cut short by the start and end of the data (1-4 June, 28-30 November):
    # nobody can pass 60 hours in three or four days, so they would pull the share down
    whole = (w.week >= c.PERIOD_START) & (w.week + pd.Timedelta(days=5) <= c.PERIOD_END)
    w = w[whole].copy()
    w["long"] = w.hours > c.LONG_WEEK_HOURS
    weeks = w.groupby(["month", "unit"]).agg(person_weeks=("long", "size"), long_weeks=("long", "sum")).reset_index()
    m = m.merge(weeks, on=["month", "unit"], validate="one_to_one")
    m["long_week_share"] = m.long_weeks / m.person_weeks
    m.insert(2, "unit_name", m.unit.map(c.UNITS))
    return costs(m)


def leavers(data):
    e = data["employees"]
    x = e[e.exit_date.between(c.PERIOD_START, c.PERIOD_END)]
    out = x.assign(month=x.exit_date.dt.strftime("%Y-%m"))[["month", "unit", "department", "exit_reason"]]
    return out.value_counts().rename("leavers").reset_index().sort_values(["month", "unit", "department", "exit_reason"])


def headline_numbers(monthly, daily, data, checks, leaver_table):
    """One set of numbers used by the dashboard, slides and README."""
    ix = monthly.set_index(["unit", "month"])
    j, o = ix.loc["U3"], checks["ot_gaps"]
    first, last = j.loc["2026-06"], j.loc["2026-11"]
    k = {}
    for col in ("output_vs_plan", "rework_rate", "ot_per_present_day", "absence_rate", "downtime_per_day", "safety_incidents",
                "present_per_day", "pcs_per_hour", "pcs_per_person_day", "long_week_share", "ot_pay_bdt",
                "gap_per_day", "ot_cost_per_piece", "pay_cost_per_piece"):
        k[f"jamuna_{col}_jun"], k[f"jamuna_{col}_nov"] = float(first[col]), float(last[col])
    k["jamuna_headcount_start"], k["jamuna_headcount_end"] = int(first.headcount_start), int(last.headcount_end)
    by_unit = leaver_table.groupby("unit").leavers.sum()
    k["leavers_by_unit"] = {u: int(by_unit[u]) for u in c.UNITS}
    jl = leaver_table.query("unit == 'U3'")
    average = (monthly[monthly.month == c.MONTHS[0]].set_index("unit").headcount_start
               + monthly[monthly.month == c.MONTHS[-1]].set_index("unit").headcount_end) / 2
    k["turnover_by_unit"] = {u: float(by_unit[u] / average[u]) for u in c.UNITS}      # whole six months
    # November costs again, leaving out the pay that could not be matched
    doubtful = checks["unmatched"].query("month == '2026-11'")
    k["jamuna_ot_cost_per_piece_nov_matched"] = float((last.ot_pay_bdt - doubtful.ot_amount.sum() - last.unsupported_ot_bdt) / last.produced_pcs)
    k["jamuna_pay_cost_per_piece_nov_matched"] = float((last.net_pay_bdt - last.unmatched_pay_bdt - last.unsupported_ot_bdt) / last.produced_pcs)
    k["jamuna_payroll_index_nov_matched"] = float((last.net_pay_bdt - last.unmatched_pay_bdt - last.unsupported_ot_bdt) / first.net_pay_bdt * 100)      # June = 100
    k["jamuna_payroll_change"] = float(last.net_pay_bdt / first.net_pay_bdt - 1)
    k["jamuna_output_change"] = float(last.produced_pcs / first.produced_pcs - 1)
    k["jamuna_leavers_sewing"] = int(jl.query("department == 'Sewing'").leavers.sum())
    k["jamuna_leavers_workload"] = int(jl[jl.exit_reason.str.startswith("Workload")].leavers.sum())
    late = j.loc["2026-08":"2026-11"]
    k["jamuna_shortfall_pcs_aug_nov"] = int((late.planned_pcs - late.produced_pcs).sum())
    k["jamuna_shortfall_per_day_nov"] = float((last.planned_pcs - last.produced_pcs) / last.days)
    k["jamuna_plan_per_day"] = float(last.planned_pcs / last.days)
    k["jamuna_people_needed_per_day"] = float(k["jamuna_plan_per_day"] / last.pcs_per_person_day)
    # Temporary plan: what November's team actually makes in a day, to the nearest ten
    k["jamuna_temporary_plan_per_day"] = int(round(last.produced_pcs / last.days, -1))
    # Staffing target: turn "people at work" into "people employed" using the attendance rate
    for name, row in (("nov", last), ("jun", first)):
        k[f"jamuna_hires_needed_{name}_attendance"] = float(k["jamuna_people_needed_per_day"] / (row.present / row.rostered) - last.headcount_end)
    k["jamuna_people_needed_june_pace"] = float(k["jamuna_plan_per_day"] / first.pcs_per_person_day)
    k["jamuna_leavers_month_low"], k["jamuna_leavers_month_high"] = int(late.leavers.min()), int(late.leavers.max())
    july, august = j.loc["2026-07"], j.loc["2026-08"]
    k["jamuna_ot_per_present_day_jul"], k["jamuna_rework_rate_jul"] = float(july.ot_per_present_day), float(july.rework_rate)
    # Safety and working hours
    k["safety_by_unit"] = {u: int(v) for u, v in monthly.groupby("unit").safety_incidents.sum().items()}
    k["others_safety_total"] = sum(v for u, v in k["safety_by_unit"].items() if u != "U3")
    k["jamuna_long_week_share_aug"] = float(august.long_week_share)
    next_highest = monthly.query("unit != 'U3' and month == '2026-11'").sort_values("long_week_share").iloc[-1]
    k["others_long_week_share_nov_max"], k["others_long_week_unit_nov"] = float(next_highest.long_week_share), next_highest.unit_name
    remarks = daily[daily.unit == "U3"].audit_remarks
    k["jamuna_fatigue_remarks"] = int(remarks.str.contains("Fatigue").sum())
    k["jamuna_needle_remarks"] = int(remarks.str.contains("Needle injury").sum())
    # OT that attendance supports, above the June level
    supported = late.ot_pay_bdt - late.unsupported_ot_bdt - checks["unmatched"].groupby("month").ot_amount.sum()
    k["jamuna_extra_supported_ot_bdt_aug_nov"] = float((supported - first.ot_pay_bdt).sum())
    emp, att = data["employees"], data["attendance"]
    sewing = emp.query("unit == 'U3' and department == 'Sewing'")
    before = sewing.join_date.isna() | (sewing.join_date < c.PERIOD_START)
    k["jamuna_sewing_start"], k["jamuna_sewing_end"] = int(before.sum()), int(sewing.exit_date.isna().sum())
    # Did people who left work more OT than sewing colleagues who stayed (30 days before each exit)?
    sew = att.merge(sewing[["emp_id", "exit_date"]], on="emp_id").query("status == 'P'")
    pairs = []
    for who, day in sewing.dropna(subset=["exit_date"])[["emp_id", "exit_date"]].itertuples(index=False):
        window = sew[sew.date.between(day - pd.Timedelta(days=29), day)]
        pairs.append((window[window.emp_id == who].ot_hours.mean(), window[window.exit_date.isna()].ot_hours.mean()))
    k["sewing_leaver_ot"], k["sewing_stayer_ot"] = (float(v) for v in pd.DataFrame(pairs).mean())
    k["unmatched_ids"] = int(checks["unmatched"].emp_id.nunique())
    k["unmatched_pay_bdt"] = float(checks["unmatched"].net_pay.sum())
    k["unmatched_all_cash"] = bool(checks["unmatched"].payment_mode.eq("Cash").all())
    k["unsupported_ot_employees"] = int(o.emp_id.nunique())
    k["unsupported_ot_hours"], k["unsupported_ot_bdt"] = float(o.ot_gap_hours.sum()), float(o.ot_gap_bdt.sum())
    k["questioned_pay_bdt"] = k["unmatched_pay_bdt"] + k["unsupported_ot_bdt"]
    k["exceptions_outside_jamuna"] = int((checks["unmatched"].unit != "U3").sum() + (o.unit != "U3").sum())
    k["exceptions_first_month"] = min(checks["unmatched"].month.min(), o.month.min())
    mg, kp = ix.loc["U2"], ix.loc["U4"]
    for col in ("ot_per_present_day", "output_vs_plan", "rework_rate"):
        k[f"meghna_{col}_jun"], k[f"meghna_{col}_oct"] = float(mg.loc["2026-06", col]), float(mg.loc["2026-10", col])
    k["karnaphuli_absence_oct"], k["karnaphuli_absence_nov"] = float(kp.loc["2026-10", "absence_rate"]), float(kp.loc["2026-11", "absence_rate"])
    k["padma_output_jun"], k["padma_output_nov"] = (float(ix.loc[("U1", m), "output_vs_plan"]) for m in ("2026-06", "2026-11"))
    k["reconciliation"] = checks["summary"]
    return k
