"""Builds the management deck from the same numbers as the dashboard:  python slides/build_deck.py"""
import json
import sys
from pathlib import Path

import pandas as pd
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_LEGEND_POSITION, XL_MARKER_STYLE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from src import config as c  # noqa: E402

K = json.loads((c.PUBLIC_DIR / "headline_numbers.json").read_text(encoding="utf-8"))
M = pd.read_csv(c.PUBLIC_DIR / "unit_monthly.csv")
L = pd.read_csv(c.PUBLIC_DIR / "leavers.csv")
SHORT = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]
rgb = RGBColor.from_string
NAVY, RED, BLUE, AMBER, DARK, GREY, PURPLE, INK, SOFT, TINT, WHITE = map(rgb, ("17415F", "D0393A", "257DE0", "C98500", "5F6B75", "A3ADB5", "6B4AA8", "1C2329", "56616A", "F1F4F6", "FFFFFF"))
COLOUR = dict(Padma=AMBER, Meghna=BLUE, Jamuna=RED, Karnaphuli=PURPLE)
FONT = "Calibri"

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
LAYOUT = prs.slide_layouts[5]   # Title Only
title_box = LAYOUT.placeholders[0]
title_box.left, title_box.top, title_box.width, title_box.height = Inches(.6), Inches(.4), Inches(12.1), Inches(.95)
for ph in list(LAYOUT.placeholders)[1:]:
    ph._element.getparent().remove(ph._element)


def text(slide, x, y, w, h, paragraphs, size=18, colour=INK, bold=False, align=None, anchor=None, space=6):
    """paragraphs: list of strings or [(text, bold), ...] runs."""
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    f = box.text_frame
    f.word_wrap = True
    f.margin_left = f.margin_right = f.margin_top = f.margin_bottom = 0
    if anchor:
        f.vertical_anchor = anchor
    for i, item in enumerate(paragraphs):
        p = f.paragraphs[0] if i == 0 else f.add_paragraph()
        p.space_after = Pt(space)
        if align:
            p.alignment = align
        for t, b in ([(item, bold)] if isinstance(item, str) else item):
            r = p.add_run()
            r.text, r.font.size, r.font.bold, r.font.name, r.font.color.rgb = t, Pt(size), b, FONT, colour
    return box


def slide_with(title):
    s = prs.slides.add_slide(LAYOUT)
    t = s.shapes.title
    t.text = title
    t.text_frame.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = t.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    p.font.size, p.font.bold, p.font.name, p.font.color.rgb = Pt(32), True, FONT, NAVY
    t.text_frame.margin_left = 0
    return s


def panel(slide, x, y, w, h, fill=TINT):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    shape.adjustments[0] = .05
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill
    shape.line.fill.background()
    shape.shadow.inherit = False
    return shape


def chart(slide, kind, x, y, w, h, categories, series, fmt, colours, title, legend=True, low=None, high=None, step=None, labels=False, axis=True, gap=70):
    text(slide, x, y, w, .35, [title], 16, INK, True)
    d = CategoryChartData()
    d.categories = categories
    for name, values in series.items():
        d.add_series(name, values)
    ch = slide.shapes.add_chart(kind, Inches(x), Inches(y + .35), Inches(w), Inches(h - .35), d).chart
    ch.font.size, ch.font.name, ch.font.color.rgb = Pt(13), FONT, SOFT
    ch.has_title = False
    ch.has_legend = legend
    if legend:
        ch.legend.position, ch.legend.include_in_layout = XL_LEGEND_POSITION.BOTTOM, False
    v = ch.value_axis
    v.visible, v.has_major_gridlines = axis, axis
    v.tick_labels.number_format, v.tick_labels.number_format_is_linked = fmt, False
    v.format.line.fill.background()
    if axis:
        v.major_gridlines.format.line.color.rgb = rgb("E3E8EB")
    if low is not None:
        v.minimum_scale = low
    if high is not None:
        v.maximum_scale = high
    if step:
        v.major_unit = step
    ch.category_axis.format.line.color.rgb = rgb("C5CDD3")
    line = kind == XL_CHART_TYPE.LINE_MARKERS
    plot = ch.plots[0]
    if not line:
        plot.gap_width = gap
    for s in plot.series:
        col = colours[s.name]
        if line:
            s.smooth = False
            s.format.line.color.rgb, s.format.line.width = col, Pt(3.5 if s.name == "Jamuna" else 2)
            s.marker.style, s.marker.size = XL_MARKER_STYLE.CIRCLE, 7
            s.marker.format.fill.solid()
            s.marker.format.fill.fore_color.rgb = col
            s.marker.format.line.color.rgb = col
        else:
            s.format.fill.solid()
            s.format.fill.fore_color.rgb = col
    if labels:
        plot.has_data_labels = True
        dl = plot.data_labels
        dl.number_format, dl.number_format_is_linked, dl.position = fmt, False, XL_LABEL_POSITION.OUTSIDE_END
        dl.font.size, dl.font.bold, dl.font.color.rgb = Pt(14), True, INK
    return ch


def table(slide, x, y, widths, rows, size=15, row_h=.5, numeric=()):
    t = slide.shapes.add_table(len(rows), len(widths), Inches(x), Inches(y), Inches(sum(widths)), Inches(row_h * len(rows))).table
    t.horz_banding = False
    for i, w in enumerate(widths):
        t.columns[i].width = Inches(w)
    for r, row in enumerate(rows):
        t.rows[r].height = Inches(row_h)
        for i, value in enumerate(row):
            cell = t.cell(r, i)
            cell.fill.solid()
            cell.fill.fore_color.rgb = NAVY if r == 0 else (TINT if r % 2 == 0 else WHITE)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.margin_left = cell.margin_right = Inches(.1)
            p = cell.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.RIGHT if i in numeric else PP_ALIGN.LEFT
            run = p.add_run()
            run.text, run.font.size, run.font.name = value, Pt(size), FONT
            run.font.bold = r == 0 or i == 0
            run.font.color.rgb = WHITE if r == 0 else INK
    return t


pct = lambda v, d=0: f"{v * 100:.{d}f}%"
by = lambda unit, col: M[M.unit == unit].sort_values("month")[col].tolist()
million = f"{K['questioned_pay_bdt'] / 1e6:.2f} million"
extra_ot = f"{K['jamuna_extra_supported_ot_bdt_aug_nov'] / 1e6:.1f} million"
left = K["leavers_by_unit"]
safety = K["safety_by_unit"]
hires, hires_best = (round(K[f"jamuna_hires_needed_{m}_attendance"]) for m in ("nov", "jun"))
others_nov = M[(M.unit != "U3") & (M.month == "2026-11")]
LINE, COL, BAR, STACK = XL_CHART_TYPE.LINE_MARKERS, XL_CHART_TYPE.COLUMN_CLUSTERED, XL_CHART_TYPE.BAR_CLUSTERED, XL_CHART_TYPE.COLUMN_STACKED

# 1 ---------------------------------------------------------------- title
s = slide_with("How are our units really doing?")
s.background.fill.solid()
s.background.fill.fore_color.rgb = NAVY
t = s.shapes.title
t.left, t.top, t.width, t.height = Inches(.9), Inches(2.3), Inches(11.5), Inches(1.2)
t.text_frame.paragraphs[0].font.size, t.text_frame.paragraphs[0].font.color.rgb = Pt(48), WHITE
text(s, .9, 3.6, 11, 1.2, ["People and operations review, June to November 2026", "Padma, Meghna, Jamuna and Karnaphuli"], 22, rgb("D5E2EC"))
text(s, .9, 5.9, 11, .9, [[("Jahangir Alam Tamal", True)], "Candidate for the Trainee Data Analyst position"], 18, rgb("D5E2EC"))

# 2 ---------------------------------------------------------------- answer
s = slide_with("Jamuna needs action now; Padma needs watching")
for i, (big, head, small) in enumerate((
        (pct(K["jamuna_output_vs_plan_nov"], 1), "of plan in November", f"Down from {pct(K['jamuna_output_vs_plan_jun'], 1)} in June. Other units: {pct(others_nov.output_vs_plan.min(), 1)} to {pct(others_nov.output_vs_plan.max(), 1)}."),
        (str(safety["U3"]), "safety incidents", f"From {K['jamuna_safety_incidents_jun']:.0f} in June to {K['jamuna_safety_incidents_nov']:.0f} in November. The other three units had {K['others_safety_total']} together."),
        (str(left["U3"]), "people left", f"Other units lost {min(left['U1'], left['U2'], left['U4'])} to {max(left['U1'], left['U2'], left['U4'])} each. {K['jamuna_leavers_sewing']} of Jamuna's leavers were in Sewing."),
        (f"{K['questioned_pay_bdt'] / 1e6:.2f}m", "BDT of pay to verify", "No matching HR or attendance records since August. None in other units."))):
    x = .6 + i * 3.1
    panel(s, x, 1.65, 2.85, 3.15)
    text(s, x + .22, 1.85, 2.5, .9, [big], 44, RED, True)
    text(s, x + .22, 2.75, 2.5, .4, [head], 18, INK, True)
    text(s, x + .22, 3.2, 2.45, 1.5, [small], 15, SOFT)
text(s, .6, 5.15, 12.1, 1.9, [
    [("Padma: ", True), (f"output slipped every month, from {pct(K['padma_output_jun'], 1)} to {pct(K['padma_output_nov'], 1)} of plan. Meghna and Karnaphuli are broadly stable.", False)],
    [("Act first at Jamuna: ", True), ("make work safer, verify the pay, rebuild the Sewing team and bring overtime down.", False)]], 20, space=10)

# 3 ---------------------------------------------------------------- comparison
s = slide_with("Jamuna has fallen further behind plan every month since July")
chart(s, LINE, .6, 1.6, 6.9, 5.3, SHORT, {n: by(u, "output_vs_plan") for u, n in c.UNITS.items()}, "0%", COLOUR, "Output as a share of plan", low=.7, high=1.1, step=.1)
nov = M[M.month == "2026-11"].set_index("unit")
text(s, 7.9, 1.6, 4.9, .35, ["November at a glance"], 16, INK, True)
table(s, 7.9, 2.1, [1.2, .85, .85, .9, 1.05], [["Unit", "Output", "Rework", "Absence", "Overtime"]] + [
    [n, pct(nov.output_vs_plan[u], 1), pct(nov.rework_rate[u], 1), pct(nov.absence_rate[u], 1), f"{nov.ot_per_present_day[u]:.1f} h"] for u, n in c.UNITS.items()], 14, .52, (1, 2, 3, 4))
text(s, 7.9, 4.8, 4.8, .4, ["Output is share of plan. Overtime is hours per person per day."], 12, SOFT)
text(s, 7.9, 5.35, 4.8, 1.5, [[("Meghna shows a contrast: ", True), (f"overtime rose to {K['meghna_ot_per_present_day_oct']:.1f} hours in October, output reached {pct(K['meghna_output_vs_plan_oct'])} and rework stayed at {pct(K['meghna_rework_rate_oct'], 1)}.", False)]], 17)

# 4 ---------------------------------------------------------------- overtime
s = slide_with("Extra overtime at Jamuna did not buy extra output")
chart(s, COL, .6, 1.6, 5.9, 3.5, SHORT, {"Jamuna": by("U3", "ot_per_present_day")}, "0.0", COLOUR, "Overtime hours per person per day", legend=False, low=0, labels=True, axis=False)
chart(s, COL, 6.85, 1.6, 5.9, 3.5, SHORT, {"Jamuna": by("U3", "pcs_per_person_day")}, "0.0", dict(Jamuna=DARK), "Pieces per person per day", legend=False, low=0, labels=True, axis=False)
for i, (big, small) in enumerate(((f"{K['jamuna_present_per_day_jun']:.0f} to {K['jamuna_present_per_day_nov']:.0f}", "people at work per day, June to November"),
                                  (f"{pct(K['jamuna_rework_rate_jun'], 1)} to {pct(K['jamuna_rework_rate_nov'], 1)}", "of pieces failing the first quality check"),
                                  (f"BDT {extra_ot}", "overtime pay above June's level, August to November"))):
    x = .6 + i * 4.1
    panel(s, x, 5.4, 3.85, 1.45)
    text(s, x + .25, 5.52, 3.4, .5, [big], 24, NAVY, True)
    text(s, x + .25, 6.05, 3.4, .7, [small], 15, SOFT)

# 5 ---------------------------------------------------------------- people
reasons = L[L.unit == "U3"].groupby("exit_reason").leavers.sum().sort_values()
s = slide_with("Jamuna's Sewing team has shrunk by about a third")
chart(s, COL, .6, 1.6, 4.6, 5.2, list(c.UNITS.values()), {"People who left": [left[u] for u in c.UNITS]}, "0", {"People who left": GREY}, "People who left, June to November", legend=False, low=0, labels=True, axis=False)
bars = s.shapes[-1].chart.plots[0].series[0].points[2]
bars.format.fill.solid()
bars.format.fill.fore_color.rgb = RED
chart(s, BAR, 5.5, 1.6, 4.1, 5.2, reasons.index.tolist(), {"Leavers": reasons.tolist()}, "0", {"Leavers": RED}, "Why people left Jamuna", legend=False, low=0, labels=True, axis=False, gap=60)
panel(s, 9.95, 1.6, 2.8, 2.45)
text(s, 10.15, 1.75, 2.45, .7, [f"{K['jamuna_sewing_start']} to {K['jamuna_sewing_end']}"], 32, RED, True)
text(s, 10.15, 2.5, 2.45, 1.4, ["people in Jamuna Sewing, start of June to end of November"], 16, SOFT)
panel(s, 9.95, 4.35, 2.8, 2.45)
text(s, 10.15, 4.5, 2.45, 2.2, [[("The whole team is affected. ", True), ("Leavers worked about the same overtime as those who stayed.", False)]], 16)

# 6 ---------------------------------------------------------------- safety and working hours
s = slide_with("Jamuna's long weeks and safety incidents both rose")
chart(s, COL, .6, 1.6, 5.9, 3.45, SHORT, {"Jamuna": by("U3", "long_week_share")}, "0%", COLOUR, "Jamuna: share of working weeks over 60 hours", legend=False, low=0, labels=True, axis=False)
three = M[M.unit != "U3"].groupby("month").safety_incidents.sum().tolist()
chart(s, COL, 6.85, 1.6, 5.9, 3.45, SHORT, {"Jamuna": by("U3", "safety_incidents"), "Other three units together": three}, "0", {"Jamuna": RED, "Other three units together": GREY}, "Safety incidents each month", low=0, labels=True, axis=False)
for i, (head, small) in enumerate((("In Jamuna's audit log", f"{K['jamuna_fatigue_remarks']} fatigue complaints and {K['jamuna_needle_remarks']} needle injuries marked \"long shift\". One injury was not counted as an incident, so the true total may be higher."),
                                   ("Needs a compliance check", "60 hours a week, overtime included, is the normal limit in Bangladesh. Compliance should confirm what applies to Jamuna."))):
    x = .6 + i * 6.25
    panel(s, x, 5.25, 5.9, 1.4)
    text(s, x + .25, 5.37, 5.4, .4, [head], 18, NAVY, True)
    text(s, x + .25, 5.78, 5.4, .8, [small], 15, SOFT)
text(s, .6, 6.82, 12.1, .3, ["The 60-hour limit comes from a public guide (MiHCM, 2026), not from company files."], 12, SOFT)

# 7 ---------------------------------------------------------------- pay
DEEP, PALE = rgb("8F1D1D"), rgb("EE8A7D")
names = ("IDs not in HR or attendance", "Overtime above attendance records")
s = slide_with(f"BDT {million} of Jamuna's pay needs to be verified")
chart(s, STACK, .6, 1.6, 6.9, 5.3, SHORT, dict(zip(names, (by("U3", "unmatched_pay_bdt"), by("U3", "unsupported_ot_bdt")))), "#,##0", dict(zip(names, (DEEP, PALE))), "Questioned pay at Jamuna by month (BDT)", low=0, gap=90)
for i, (big, small) in enumerate(((f"BDT {K['unmatched_pay_bdt']:,.0f}", f"paid in cash to {K['unmatched_ids']} IDs that are missing from HR and attendance"),
                                  (f"BDT {K['unsupported_ot_bdt']:,.0f}", f"paid to {K['unsupported_ot_employees']} employees for {K['unsupported_ot_hours']:,.0f} overtime hours not in attendance"))):
    panel(s, 7.9, 1.6 + i * 1.75, 4.85, 1.55)
    text(s, 8.15, 1.72 + i * 1.75, 4.4, .5, [big], 26, RED, True)
    text(s, 8.15, 2.27 + i * 1.75, 4.4, .8, [small], 16, SOFT)
text(s, 7.9, 5.25, 4.85, 1.6, [[("Unverified, not proven wrong. ", True), ("Late registration or missing paperwork could explain some of it. The other three units have no such gaps.", False)]], 17)

# 8 ---------------------------------------------------------------- actions
s = slide_with("Decisions needed today, and what happens next")
text(s, .6, 1.4, 12.1, .8, [[("Please approve: ", True), (f"a safety and working-hours check, an independent pay check, hiring for Jamuna, and a temporary plan of {K['jamuna_temporary_plan_per_day']:,} pieces a day.", False)]], 18)
table(s, .6, 2.2, [5.45, 2.65, 1.35, 2.65], [
    ["Action", "Suggested owner", "By", "Success looks like"],
    ["Check safety, incident records and weeks over 60 hours", "Compliance, Jamuna manager", "15 January", "Limit confirmed, causes fixed"],
    [f"Verify the {K['unmatched_ids']} cash-paid IDs in person; pay genuine workers", "Internal Audit, HR", "Next pay run", "Every paid ID is in HR"],
    [f"Review overtime paid to {K['unsupported_ot_employees']} employees", "Internal Audit, Payroll", "31 January", "Paid hours match records"],
    [f"Hire about {hires} people, Sewing first ({hires_best} if attendance recovers)", "HR, Jamuna manager", "31 March", f"About {K['jamuna_people_needed_per_day']:.0f} at work a day"],
    [f"Plan {K['jamuna_temporary_plan_per_day']:,} pieces a day, not {K['jamuna_plan_per_day']:,.0f}; review every month", "Senior management", "31 January", f"Back to {K['jamuna_plan_per_day']:,.0f} as people join"],
    [f"As people join, cut overtime to June's {K['jamuna_ot_per_present_day_jun']:.1f} hours a day", "Jamuna manager", "31 March", "Rework below 4%"],
    ["Match HR, attendance and payroll before every pay run", "Payroll", "January pay", "No unexplained gaps"],
    ["Find out why Padma's output slips each month", "Padma manager", "31 January", "Output back above 96%"]], 14, .49)
text(s, .6, 6.78, 12.1, .5, ["Owners, dates and targets are the analyst's suggestions. Six months of data shows patterns, not proof of cause. "
                            "There was no data on orders, machines or product types."], 12, SOFT)

out = Path(__file__).parent / "Unit_Performance_Review.pptx"
prs.core_properties.title, prs.core_properties.author = "Unit performance review, June to November 2026", "Jahangir Alam Tamal"
prs.save(out)
print("Saved", out.name, "with", len(prs.slides), "slides")
