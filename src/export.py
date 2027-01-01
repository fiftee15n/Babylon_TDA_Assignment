"""Step 4: hand the finished numbers to the Next.js dashboard.

The website does no KPI maths of its own: it displays this file.
"""
import json
import shutil

from . import config as c
from .metrics import status, summarise

MEASURES = ["output_vs_plan", "rework_rate", "ot_per_present_day", "absence_rate", "pcs_per_person_day",
            "present_per_day", "downtime_per_day", "safety_incidents"]


def records(df):
    return json.loads(df.to_json(orient="records", date_format="iso", double_precision=6))


def dashboard_data(public, kpis):
    daily, monthly = public["unit_daily"], public["unit_monthly"].copy()
    monthly["status"] = monthly.apply(status, axis=1)
    weekly = summarise(daily, ["week", "unit_name"])
    weekly["week"] = weekly.week.dt.strftime("%Y-%m-%d")
    others = summarise(daily[daily.unit != "U3"], ["month"])
    others["present_per_day"] /= len(c.UNITS) - 1          # average of the other units, not their total
    notes = daily[(daily.unit == "U3") & daily.audit_remarks.str.contains("OT sheet|punch", case=False)]
    notes = notes.assign(date=notes.date.dt.strftime("%Y-%m-%d"))[["date", "audit_remarks"]]
    extra = ["status", "leavers", "unmatched_pay_bdt", "unsupported_ot_bdt"]
    return dict(months=c.MONTHS, units=list(c.UNITS.values()), limits=dict(act=c.ACT_LIMITS, watch=c.WATCH_LIMITS), kpis=kpis,
                monthly=records(monthly[["month", "unit_name", *MEASURES, *extra]]),
                weekly=records(weekly[["week", "unit_name", *MEASURES]]),
                others=records(others[["month", *MEASURES]]),
                leavers=records(public["leavers"].query("unit == 'U3'")), remarks=records(notes),
                otGaps=records(public["ot_gap_by_employee"]), unmatchedIds=records(public["unmatched_ids"]),
                qualityLog=records(public["data_quality_log"]), rowCounts=records(public["row_counts"]))


def write_dashboard(public, kpis, folder):
    (folder / "data").mkdir(parents=True, exist_ok=True)
    (folder / "public" / "downloads").mkdir(parents=True, exist_ok=True)
    text = json.dumps(dashboard_data(public, kpis), indent=1, allow_nan=False)
    (folder / "data" / "dashboard.json").write_text(text + "\n", encoding="utf-8", newline="\n")
    for name in ("unit_monthly", "unit_daily", "data_quality_log"):
        shutil.copy(c.PUBLIC_DIR / f"{name}.csv", folder / "public" / "downloads" / f"{name}.csv")
