"use client";

import { memo, useEffect, useState } from "react";
import { Donut, Dots, Gauge, Lines, PlanBars, RankedBars, StackedBars, UnitBars, type Point, type Series } from "./Charts";
import { colour, GREY, data, dayName, k, measures, monthly, monthName, monthOnly, num, others, pct, weekly, type AnyMeasure, type Measure, type MonthRow } from "@/lib/data";

const TABS = ["Overview", "Compare units", "Inside Jamuna", "Pay checks", "Background numbers", "Data and method"] as const;
type Tab = (typeof TABS)[number];
const BADGE = { "Act now": ["act", "●"], Watch: ["watch", "▲"], Stable: ["stable", "✓"] } as const;
const million = (v: number) => `BDT ${(v / 1e6).toFixed(2)} million`;
const bdt = (v: number) => `BDT ${num(v)}`;
const LATEST = `${monthName(data.months[data.months.length - 1])} 2026`;      // the headline and the actions do not follow the month buttons
const jamuna = monthly.filter((r) => r.unit_name === "Jamuna");

const PAY_SERIES: Series[] = [{ key: "unmatched", label: "IDs not in HR or attendance", colour: "#8f1d1d" }, { key: "overtime", label: "Overtime above attendance records", colour: "#ee8a7d" }];
const payPoints = (): Point[] => jamuna.map((r) => ({ x: monthName(r.month, "short"), unmatched: r.unmatched_pay_bdt, overtime: r.unsupported_ot_bdt }));

function toSeries(units: string[]): Series[] {
  return units.map((u) => ({ key: u, label: u, colour: colour[u], strong: u === "Jamuna" }));
}
function monthPoints(measure: AnyMeasure): Point[] {
  return data.months.map((m) => {
    const p: Point = { x: monthName(m, "short") };
    monthly.filter((r) => r.month === m).forEach((r) => { p[r.unit_name] = r[measure]; });
    return p;
  });
}
function weekPoints(measure: Measure): Point[] {
  return [...new Set(weekly.map((r) => r.week))].map((w) => {
    const p: Point = { x: dayName(w) };
    weekly.filter((r) => r.week === w).forEach((r) => { p[r.unit_name] = r[measure]; });
    return p;
  });
}

function Choice<T extends string>({ label, options, value, onChange, show = (o) => o }: {
  label: string; options: readonly T[]; value: T; onChange: (v: T) => void; show?: (v: T) => string;
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="choice">{options.map((o) => <button key={o} type="button" aria-pressed={o === value} onClick={() => onChange(o)}>{show(o)}</button>)}</div>
    </div>
  );
}

function Table({ head, rows, numeric = [], label, size = "" }: {
  head: string[]; rows: (string | number)[][]; numeric?: number[]; label: string; size?: "" | "full" | "full wordy" | "fit";
}) {
  const cls = (i: number) => (numeric.includes(i) ? "n" : undefined);
  return (
    <div className={`scroll ${size}`} tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead><tr>{head.map((h, i) => <th key={h} className={cls(i)}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j}>{r.map((v, i) => <td key={i} className={cls(i)}>{typeof v === "number" ? num(v) : v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function UnitCard({ row, focus, onFocus }: { row: MonthRow; focus: string | null; onFocus: (u: string) => void }) {
  const [cls, icon] = BADGE[row.status];
  const before = monthly.filter((r) => r.unit_name === row.unit_name && r.month < row.month).at(-1);
  const change = before ? Math.round(row.output_vs_plan * 1000) - Math.round(before.output_vs_plan * 1000) : null;   // tenths of a point
  return (
    <button type="button" className="card unit" data-testid={`card-${row.unit_name}`} aria-pressed={focus === row.unit_name} onClick={() => onFocus(row.unit_name)}>
      <span className="top"><b>{row.unit_name}</b><span className={`badge ${cls}`}>{icon} {row.status}</span></span>
      <Gauge value={row.output_vs_plan} colour={colour[row.unit_name]} />
      <span className="big">{pct(row.output_vs_plan, 1)}</span>
      <span className="soft">of plan{change === null ? "" : change === 0 ? " · same as last month" : ` · ${change > 0 ? "▲" : "▼"} ${num(Math.abs(change) / 10, 1)} points from ${monthName(before!.month, "short")}`}</span>
    </button>
  );
}

const PANEL: { measure: AnyMeasure; title: string; format: (v: number) => string; limit?: number }[] = [
  { measure: "rework_rate", title: "Rework rate", format: (v) => pct(v, 1), limit: data.limits.act.rework_rate },
  { measure: "absence_rate", title: "Absence rate", format: (v) => pct(v, 1), limit: data.limits.act.absence_rate },
  { measure: "ot_per_present_day", title: "Overtime hours per person per day", format: (v) => num(v, 1) },
  { measure: "safety_incidents", title: "Safety incidents", format: (v) => num(v) },
  { measure: "long_week_share", title: "Working weeks over 60 hours", format: (v) => pct(v, 1) },
  { measure: "turnover_rate", title: "Turnover rate", format: (v) => pct(v, 1) },
  { measure: "gap_per_day", title: "Production gap, pieces per day", format: (v) => num(v) },
  { measure: "ot_cost_per_piece", title: "Overtime cost per piece, BDT", format: (v) => num(v, 1) },
  { measure: "pay_cost_per_piece", title: "Payroll cost per piece, BDT", format: (v) => num(v, 1) },
];

const SLICES = [["short", "Pieces short of plan", "pieces"], ["leavers", "People who left", "people"], ["safety_incidents", "Safety incidents", "incidents"]] as const;

// Kept apart and memoised, so clicking a unit or a month does not redraw charts that have not changed
const Trend = memo(function Trend() {
  return <Lines title="Output vs plan by unit and month" points={monthPoints("output_vs_plan")} series={toSeries(data.units)} format={(v) => pct(v, 1)} axisFormat={(v) => pct(v)} plan highlight height="100%" />;
});
const MonthBars = memo(function MonthBars({ month }: { month: string }) {
  return (
          <PlanBars title="Planned and produced pieces" format={(v) => num(v)}
            rows={data.background.filter((r) => r.month === month).map((r) => ({ name: r.unit_name, planned: r.planned_pcs, produced: r.produced_pcs, colour: colour[r.unit_name] }))} />
  );
});
const OutputAndPayroll = memo(function OutputAndPayroll() {
  return (
          <Lines title="Jamuna payroll and output, June = 100" height={250} format={(v) => num(v)}
            series={[{ key: "output", label: "Output", colour: colour.Jamuna, strong: true }, { key: "payroll", label: "Payroll", colour: "#5f6b75" }]}
            points={data.jamunaIndex.map((r) => ({ x: monthName(r.month, "short"), payroll: r.payroll, output: r.output }))} />
  );
});
const OvertimeAndRework = memo(function OvertimeAndRework() {
  return (
          <Dots title="Overtime against rework, one dot per unit and month" xName="Overtime hours per person per day" yName="Rework rate" xFormat={(v) => num(v, 1)} yFormat={(v) => pct(v, 1)}
            groups={toSeries(data.units).map((s) => ({ ...s, dots: monthly.filter((r) => r.unit_name === s.key).map((r) => ({ x: r.ot_per_present_day, y: r.rework_rate, label: `${s.label}, ${monthName(r.month)}` })) }))} />
  );
});
const QuestionedPay = memo(function QuestionedPay() {
  return <StackedBars title="Questioned pay at Jamuna by month" series={PAY_SERIES} format={bdt} height={250} points={payPoints()} />;
});

type Action = { figure: string; unit: string; head: string; why: string; owners: string[] };

function ActionList({ items, start = 1 }: { items: Action[]; start?: number }) {
  return (
    <ol className="actions" start={start}>
      {items.map((a) => (
        <li key={a.head}>
          <span className="figure"><b>{a.figure}</b>{a.unit}</span>
          <div><b>{a.head}</b>
            <p>{a.why.split("*").map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</p>
            {a.owners.map((o) => { const [who, due] = o.split(" · "); return <span className="owner" key={o}>{who} · <time>{due}</time></span>; })}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Overview() {
  const [month, setMonth] = useState(data.months[data.months.length - 1]);
  const [focus, setFocus] = useState<string | null>(null);
  const [more, setMore] = useState<boolean | null>(null);      // null until the button is first used
  const { act, watch } = data.limits;
  const now = monthly.filter((r) => r.month === month);
  // Owners and dates are the same as on the last slide; tests/test_deck.py checks this
  // Words between *stars* are highlighted
  const actions: Action[] = [
    { figure: `0 → ${k.jamuna_safety_incidents_nov}`, unit: "incidents a month", head: "Check safety and working hours at Jamuna",
      why: `Up from June to November. *${pct(k.jamuna_long_week_share_nov)}* of November's working weeks were over 60 hours`, owners: ["Compliance, Jamuna manager · 15 January"] },
    { figure: `BDT ${(k.questioned_pay_bdt / 1e6).toFixed(2)}M`, unit: "pay to verify", head: "Verify the questioned pay at Jamuna",
      why: `*${k.unmatched_ids} unknown IDs* paid in cash, *${k.unsupported_ot_employees} employees* with extra overtime`, owners: ["IDs: Internal Audit, HR · Next pay run", "Overtime: Internal Audit, Payroll · 31 January"] },
    { figure: `${k.jamuna_sewing_start} → ${k.jamuna_sewing_end}`, unit: "people in Sewing", head: "Rebuild Jamuna's Sewing team",
      why: `*${k.jamuna_sewing_start - k.jamuna_sewing_end} fewer people* in November than in June`, owners: ["HR, Jamuna manager · 31 March"] },
  ];
  const next: Action[] = [
    { figure: num(k.jamuna_temporary_plan_per_day), unit: "pieces a day", head: "Set a temporary plan for Jamuna",
      why: `What the team makes now. Raise it as people join, and keep reporting against *${num(k.jamuna_plan_per_day)}*`, owners: ["Senior management · 31 January"] },
    { figure: `${num(k.jamuna_ot_per_present_day_nov, 1)} → ${num(k.jamuna_ot_per_present_day_jun, 1)}`, unit: "target hours a day", head: "Bring Jamuna's overtime down in steps",
      why: "Back to *June's level* as people join", owners: ["Jamuna manager · 31 March"] },
    { figure: "Every", unit: "pay run", head: "Match HR, attendance and payroll", why: "Before *salaries are released*", owners: ["Payroll · January pay"] },
    { figure: pct(k.padma_output_nov, 1), unit: "of plan", head: "Find out why Padma's output slips",
      why: `Down every month from *${pct(k.padma_output_jun, 1)}* in June`, owners: ["Padma manager · 31 January"] },
  ];
  return (
    <div data-focus={focus ?? undefined}>
      <div className="controls"><Choice label="Month" options={data.months} value={month} onChange={setMonth} show={(m) => monthName(m, "short")} />
        <p className="soft" style={{ margin: 0 }}>{focus ? `Showing ${focus}. Click it again to show all units.` : "Click a unit to highlight it in the charts."}</p></div>
      <div className="grid4">{now.map((r) => <UnitCard key={r.unit_name} row={r} focus={focus} onFocus={(u) => setFocus(focus === u ? null : u)} />)}</div>
      <p className="soft" style={{ margin: "10px 0 0", maxWidth: "none" }}>
        <b>Act now:</b> output below {pct(act.output_vs_plan)}, rework above {pct(act.rework_rate)} or absence above {pct(act.absence_rate)}.{" "}
        <b>Watch:</b> output below {pct(watch.output_vs_plan)}, rework above {pct(watch.rework_rate)} or absence above {pct(watch.absence_rate)}. These limits are the analyst&apos;s judgement. The black tick on each dial marks 100% of plan.
      </p>
      <div className="board two">
        <div className="card">
          <h2>Jamuna has fallen further behind plan every month since July</h2>
          {/* this chart stretches with the list beside it, so it must not draw itself again */}
          <div className="fill" data-still={more === null ? undefined : ""}><Trend /></div>
        </div>
        <div className="card">
          <h2>Where to act first <span className="asof">Based on {LATEST}</span></h2>
          <ActionList items={actions} />
          <div id="next-actions" className="nextbox" hidden={!more}>
            <h3>Next</h3>
            <ActionList items={next} start={actions.length + 1} />
          </div>
          <button type="button" className="more" aria-expanded={!!more} aria-controls="next-actions" onClick={() => setMore(!more)}>
            {more ? "View less" : `View ${next.length} more actions`}<i aria-hidden="true" />
          </button>
          <p className="soft" style={{ margin: "6px 0 0" }}>Owners and dates are the analyst&apos;s suggestions, for management to confirm.</p>
        </div>
      </div>
      <h2 style={{ marginTop: 30 }}>Jamuna&apos;s share of the problem, June to November</h2>
      <div className="board three">
        {SLICES.map(([key, title, unit]) => (
          <div className="card" key={key}><h3>{title}</h3>
            <Donut title={title} unit={unit} format={(v) => num(v)} rows={data.shares.map((r) => ({ name: r.unit_name, value: r[key], colour: colour[r.unit_name] }))} /></div>
        ))}
      </div>
      <h2 style={{ marginTop: 30 }}>All units in {monthName(month)}</h2>
      <div className="board three">
        {PANEL.map((p) => (
          <div className="card" key={p.measure} data-testid={`bars-${p.measure}`}><h3>{p.title}</h3>
            <UnitBars title={p.title} format={p.format} limit={p.limit} rows={now.map((r) => ({ name: r.unit_name, value: r[p.measure], colour: colour[r.unit_name] }))} />
          </div>
        ))}
      </div>
      <p className="soft" style={{ marginTop: 10, maxWidth: "none" }}>The black line on rework and absence marks the &quot;Act now&quot; limit. A production gap below zero means the unit was ahead of plan.</p>
      <div className="board two even">
        <div className="card"><h2>Planned and produced pieces in {monthName(month)}</h2>
          <MonthBars month={month} /></div>
        <div className="card"><h2>Jamuna&apos;s output fell much faster than its payroll</h2>
          <OutputAndPayroll />
          <p className="soft" style={{ margin: "6px 0 0" }}>June = 100. Payroll includes the questioned pay. Without it, November would be about {num(k.jamuna_payroll_index_nov_matched)}.</p></div>
        <div className="card"><h2>Overtime and rework rose together at Jamuna</h2>
          <OvertimeAndRework />
          <p className="soft" style={{ margin: "6px 0 0" }}>One dot per unit per month. This shows a pattern, not proof of cause.</p></div>
        <div className="card"><h2>Questioned pay at Jamuna began in August</h2>
          <QuestionedPay />
          <p className="soft" style={{ margin: "6px 0 0" }}>BDT by month. Unverified, not proven wrong.</p></div>
      </div>
    </div>
  );
}

function Compare() {
  const [measure, setMeasure] = useState<AnyMeasure>("output_vs_plan");
  const [units, setUnits] = useState<string[]>(data.units);
  const [chosenGrain, setGrain] = useState<"Month" | "Week">("Month");
  const noWeeks = monthOnly.includes(measure);
  const grain = noWeeks ? "Month" : chosenGrain;
  const m = measures[measure];
  const toggle = (u: string) => setUnits((now) => data.units.filter((x) => (x === u ? !now.includes(x) : now.includes(x))));
  return (
    <>
      <div className="controls">
        <label className="field"><span>Measure</span>
          <select value={measure} onChange={(e) => setMeasure(e.target.value as AnyMeasure)}>
            {Object.entries(measures).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}
          </select>
        </label>
        <div className="field" role="group" aria-label="Units"><span>Units</span>
          <div className="choice">{data.units.map((u) => <button key={u} type="button" aria-pressed={units.includes(u)} onClick={() => toggle(u)}>{u}</button>)}</div>
        </div>
        {noWeeks ? <p className="soft" style={{ margin: 0 }}>This measure is shown by month only.</p>
          : <Choice label="Show by" options={["Month", "Week"] as const} value={grain} onChange={setGrain} />}
      </div>
      <h2>{m.label}</h2><p className="soft">{m.meaning}</p>
      {units.length === 0 ? <p className="note">Choose at least one unit.</p> : (
        <>
          <Lines title={`${m.label} by unit`} points={grain === "Month" ? monthPoints(measure) : weekPoints(measure as Measure)} series={toSeries(units)} format={m.format} axisFormat={measure === "output_vs_plan" ? (v) => pct(v) : m.format}
            height={360} plan={measure === "output_vs_plan"} fromZero={measure === "safety_incidents"} />
          {grain === "Week" && <p className="soft">Weeks start on Saturday. The first and last weeks have fewer working days.</p>}
          <section><h3>Monthly values</h3>
            <Table label="Monthly values" head={["Unit", ...data.months.map((x) => monthName(x))]} numeric={[1, 2, 3, 4, 5, 6]}
              rows={units.map((u) => [u, ...monthly.filter((r) => r.unit_name === u).map((r) => m.format(r[measure]))])} />
          </section>
        </>
      )}
      <p className="note"><b>Useful contrast:</b> Meghna also raised overtime in October, to {num(k.meghna_ot_per_present_day_oct, 1)} hours a day. It reached {pct(k.meghna_output_vs_plan_oct)} of plan with rework steady at {pct(k.meghna_rework_rate_oct, 1)}. Its rise was smaller and shorter, and it lost far fewer people.</p>
    </>
  );
}

function InsideJamuna() {
  const [by, setBy] = useState<"Reason" | "Department" | "Month">("Reason");
  const [people, setPeople] = useState(Math.round(k.jamuna_present_per_day_nov));
  const expected = people * k.jamuna_pcs_per_person_day_nov;
  const field = { Reason: "exit_reason", Department: "department", Month: "month" } as const;
  const totals = new Map<string, number>();
  data.leavers.forEach((r) => totals.set(r[field[by]], (totals.get(r[field[by]]) ?? 0) + r.leavers));
  const rows = [...totals].sort(by === "Month" ? (a, b) => a[0].localeCompare(b[0]) : (a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name: by === "Month" ? monthName(name) : name, value }));
  const pair: Series[] = [{ key: "jamuna", label: "Jamuna", colour: colour.Jamuna, strong: true }, { key: "others", label: "Average of other units", colour: GREY }];
  const left = k.leavers_by_unit;
  return (
    <>
      <h2>More overtime did not buy more output</h2>
      <p>Overtime rose from {num(k.jamuna_ot_per_present_day_jun, 1)} to {num(k.jamuna_ot_per_present_day_nov, 1)} hours per person per day, yet each person still made about 30 pieces a day. Output fell because fewer people were at work: {num(k.jamuna_present_per_day_jun)} a day in June, {num(k.jamuna_present_per_day_nov)} in November.</p>
      <div className="grid2">
        {(["ot_per_present_day", "pcs_per_person_day", "present_per_day", "rework_rate", "ot_cost_per_piece", "pay_cost_per_piece"] as AnyMeasure[]).map((m) => (
          <div key={m}><h3>{measures[m].label}</h3>
            <Lines title={`${measures[m].label}: Jamuna against other units`} height={210} fromZero series={pair} format={measures[m].format}
              points={jamuna.map((r, i) => ({ x: monthName(r.month, "short"), jamuna: r[m], others: others[i][m] }))} />
          </div>
        ))}
      </div>
      <p className="soft" style={{ marginTop: 12, maxWidth: "none" }}>Both cost charts include Jamuna&apos;s unverified pay. Without it, November would be BDT {num(k.jamuna_ot_cost_per_piece_nov_matched, 1)} of overtime and BDT {num(k.jamuna_pay_cost_per_piece_nov_matched, 1)} of payroll per piece, still well above June.</p>
      <section>
        <h2>Working weeks got longer, and safety got worse</h2>
        <p>Jamuna had <b>{k.safety_by_unit.U3} safety incidents</b> in six months, more than the other three units together ({k.others_safety_total}). Weeks over 60 hours rose from {pct(k.jamuna_long_week_share_jun)} in June to {pct(k.jamuna_long_week_share_aug)} in August, and were {pct(k.jamuna_long_week_share_nov)} in November. The next highest in November was {k.others_long_week_unit_nov}, at {pct(k.others_long_week_share_nov_max)}.</p>
        <div className="grid2">
          <div><h3>Working weeks over 60 hours</h3>
            <Lines title="Working weeks over 60 hours: Jamuna against other units" height={210} fromZero series={pair} format={(v) => pct(v, 1)} axisFormat={(v) => pct(v)}
              points={jamuna.map((r, i) => ({ x: monthName(r.month, "short"), jamuna: r.long_week_share, others: others[i].long_week_share }))} /></div>
          <div><h3>Safety incidents each month</h3>
            <Lines title="Safety incidents: Jamuna against the other three units together" height={210} fromZero format={(v) => num(v)} series={[pair[0], { ...pair[1], label: "Other three units together" }]}
              points={jamuna.map((r, i) => ({ x: monthName(r.month, "short"), jamuna: r.safety_incidents, others: others[i].safety_incidents }))} /></div>
          <div><h3>Fatigue and injury remarks in Jamuna&apos;s log</h3>
            <Table label="Safety remarks" size="full" head={["Date", "Remark", "Incidents logged that day"]} numeric={[2]} rows={data.safetyRemarks.map((r) => [dayName(r.date), r.audit_remarks, r.safety_incidents])} />
            <p className="soft" style={{ marginTop: 10 }}>On 6 August a needle injury is noted but no incident is counted, so the true number may be higher.</p></div>
          <div className="note" style={{ margin: 0 }}><h3>Needs a compliance check</h3>
            <p>Bangladesh&apos;s normal weekly limit is <a href="https://mihcm.com/blog/working-hours-overtime-and-attendance-compliance-in-bangladesh">60 hours, overtime included</a>. This comes from a public guide, not from company files.</p>
            <p>Compliance should confirm which limit applies to Jamuna. This is not a finding that the law was broken.</p></div>
        </div>
      </section>
      <section>
        <h2>People are leaving, mostly from Sewing</h2>
        <div className="controls"><Choice label="Show leavers by" options={["Reason", "Department", "Month"] as const} value={by} onChange={setBy} /></div>
        <div className="grid2">
          <RankedBars rows={rows} colour={colour.Jamuna} title={`Jamuna leavers by ${by.toLowerCase()}`} />
          <div>
            <p><b>{left.U3} people left Jamuna</b> in six months, against {left.U1} at Padma, {left.U2} at Meghna and {left.U4} at Karnaphuli.</p>
            <ul>
              <li>That is a turnover rate of {pct(k.turnover_by_unit.U3)}, against {pct(k.turnover_by_unit.U1)} at Padma, {pct(k.turnover_by_unit.U2)} at Meghna and {pct(k.turnover_by_unit.U4)} at Karnaphuli.</li>
              <li>{k.jamuna_leavers_sewing} of the {left.U3} worked in Sewing.</li>
              <li>{k.jamuna_leavers_workload} gave &quot;Workload / long hours&quot; as the reason.</li>
              <li>Leavers worked about the same overtime as Sewing colleagues who stayed ({num(k.sewing_leaver_ot, 2)} against {num(k.sewing_stayer_ot, 2)} hours a day). Long hours affect the whole team, not a few people.</li>
            </ul>
          </div>
        </div>
      </section>
      <section>
        <h2>What would it take to reach plan?</h2>
        <label className="field"><span>People at work per day: <b data-testid="people">{people}</b></span>
          <input type="range" min={110} max={180} value={people} onChange={(e) => setPeople(Number(e.target.value))} aria-label="People at work per day" />
        </label>
        <div className="grid3" style={{ marginTop: 14 }}>
          <div className="stat"><span>Expected pieces per day</span><b>{num(expected)}</b></div>
          <div className="stat"><span>Share of plan</span><b data-testid="share">{pct(expected / k.jamuna_plan_per_day)}</b></div>
          <div className="stat"><span>People needed for full plan</span><b>{num(k.jamuna_people_needed_per_day)} a day</b></div>
        </div>
        <p className="soft" style={{ marginTop: 10 }}>Simple estimate: assumes each person keeps making November&apos;s {num(k.jamuna_pcs_per_person_day_nov, 1)} pieces a day. New staff may take time to reach that. To have {num(k.jamuna_people_needed_per_day)} at work, Jamuna needs about {num(k.jamuna_hires_needed_nov_attendance)} more employees at November&apos;s attendance, or about {num(k.jamuna_hires_needed_jun_attendance)} if attendance returns to June&apos;s level. It must also replace the {k.jamuna_leavers_month_low} to {k.jamuna_leavers_month_high} people leaving each month.</p>
      </section>
    </>
  );
}

function PayChecks() {
  return (
    <>
      <h2>{million(k.questioned_pay_bdt)} of Jamuna&apos;s pay needs checking</h2>
      <p className="note warn" style={{ margin: "0 0 18px" }}>These payments are <b>unverified, not proven wrong</b>. Missing paperwork or late HR registration could explain some of them.</p>
      <div className="grid3">
        <div className="stat"><span>Paid to IDs not in HR or attendance</span><b>{bdt(k.unmatched_pay_bdt)}</b><span>{k.unmatched_ids} IDs, all in cash</span></div>
        <div className="stat"><span>Overtime paid above attendance records</span><b>{bdt(k.unsupported_ot_bdt)}</b><span>{k.unsupported_ot_employees} employees, {num(k.unsupported_ot_hours)} hours</span></div>
        <div className="stat"><span>Same problems in the other three units</span><b>{k.exceptions_outside_jamuna === 0 ? "None" : k.exceptions_outside_jamuna}</b><span>June to November</span></div>
      </div>
      <section className="grid2">
        <div><h3>Questioned pay at Jamuna by month (BDT)</h3>
          <StackedBars title="Questioned pay at Jamuna by month" series={PAY_SERIES} format={bdt} points={payPoints()} /></div>
        <div><h3>Related audit remarks at Jamuna</h3>
          <Table label="Audit remarks" head={["Date", "Remark"]} rows={data.remarks.map((r) => [dayName(r.date), r.audit_remarks])} />
          <p className="soft" style={{ marginTop: 12 }}>Why this is unlikely to be random error: absent days agree in all {num(k.reconciliation.employee_months_compared)} employee-months compared, and overtime agrees everywhere else apart from {k.reconciliation.ot_small_gaps} one-hour differences.</p></div>
      </section>
      <details><summary>See the cases (codes replace employee IDs)</summary>
        <div className="grid2 cases">
          <div><h3>Overtime paid above records</h3>
            <Table size="fit" label="Overtime cases" head={["Person", "Department", "Role", "Hours paid", "Recorded", "Extra"]} numeric={[3, 4, 5]}
              rows={data.otGaps.map((r) => [r.person, r.department, r.designation, num(r.ot_hours_paid, 1), num(r.ot_hours_recorded, 1), num(r.unsupported_hours, 1)])} /></div>
          <div><h3>IDs not in HR or attendance</h3>
            <Table size="fit" label="Unmatched IDs" head={["Code", "Months paid", "First", "Last", "Paid by"]} numeric={[1]}
              rows={data.unmatchedIds.map((r) => [r.person, r.months_paid, monthName(r.first_month, "short"), monthName(r.last_month, "short"), r.payment_mode])} /></div>
        </div>
      </details>
    </>
  );
}

type BackgroundKey = "headcount_end" | "joiners" | "ot_hours" | "average_net_pay" | "planned_pcs" | "produced_pcs" | "rework_pcs" | "downtime_min";
const BACKGROUND: { key: BackgroundKey; label: string; what: string; feeds: string; why: string }[] = [
  { key: "headcount_end", label: "Active headcount", what: "People employed at the end of the period.", feeds: "Turnover rate", why: "Units differ in size, so the number alone says nothing about performance." },
  { key: "joiners", label: "New hires", what: "People who joined in the period.", feeds: "Headcount and turnover rate", why: "Hiring matters only when compared with how many people left." },
  { key: "ot_hours", label: "Total overtime hours", what: "All overtime hours recorded in attendance.", feeds: "Overtime per person per day", why: "A bigger unit always has more hours. Hours per person is fairer." },
  { key: "average_net_pay", label: "Average net salary (BDT per month)", what: "Total net pay ÷ number of payslips.", feeds: "Payroll cost per piece", why: "It rises with overtime, so a higher figure can be bad news. Jamuna's includes unverified pay." },
  { key: "planned_pcs", label: "Planned production (pieces)", what: "Pieces the unit was asked to make.", feeds: "Output vs plan, production gap", why: "It is a target, not a result." },
  { key: "produced_pcs", label: "Actual production (pieces)", what: "Pieces the unit made.", feeds: "Output vs plan and both costs per piece", why: "Each unit has a different plan, so totals cannot be compared directly." },
  { key: "rework_pcs", label: "Rework quantity (pieces)", what: "Pieces that failed the first quality check. Days with no entry are not included.", feeds: "Rework rate", why: "A unit that makes more will usually rework more. The rate is fairer." },
  { key: "downtime_min", label: "Total downtime (minutes)", what: "All production minutes lost.", feeds: "Downtime per day", why: "Months have different numbers of working days. Minutes per day is fairer." },
];

function Background() {
  const [period, setPeriod] = useState("all");
  const rows = data.background.filter((r) => r.month === period);
  const departments = [...new Set(data.workforce.map((r) => r.department))].filter((d) => d !== "Not recorded").concat("Not recorded");
  const codes = ["U1", "U2", "U3", "U4"];
  const people = (u: string, d?: string) => data.workforce.filter((r) => r.unit === u && (!d || r.department === d)).reduce((s, r) => s + r.people, 0);
  return (
    <>
      <h2>The numbers behind the main measures</h2>
      <p>These work in the background. The main measures are calculated from them or explained by them. They are kept off the first page because most are plain totals: a bigger unit gets a bigger number, whether it is doing well or badly.</p>
      <div className="controls"><Choice label="Period" options={["all", ...data.months]} value={period} onChange={setPeriod} show={(m) => (m === "all" ? "All six months" : monthName(m, "short"))} /></div>
      <Table label="Background numbers" size="full" head={["Number", ...data.units]} numeric={[1, 2, 3, 4]} rows={BACKGROUND.map((b) => [b.label, ...rows.map((r) => num(r[b.key]))])} />
      <section><h2>What each one means, and why it stays in the background</h2>
        <Table label="Descriptions" size="full wordy" head={["Number", "What it is", "Used for", "Why it is in the background"]}
          rows={[...BACKGROUND.map((b) => [b.label, b.what, b.feeds, b.why]),
            ["Workforce distribution", "People in each department at the end of November.", "Finding where Jamuna lost people", "It describes how a unit is organised. It is not good or bad by itself."]]} />
      </section>
      <section><h2>Workforce distribution, end of November</h2>
        <Table label="Workforce distribution" size="full" head={["Department", ...data.units]} numeric={[1, 2, 3, 4]}
          rows={[...departments.map((d) => [d, ...codes.map((u) => people(u, d))]), ["Total", ...codes.map((u) => people(u))]]} />
      </section>
    </>
  );
}

function Method() {
  const files = [["unit_monthly", "Monthly measures by unit"], ["unit_daily", "Daily figures by unit"], ["data_quality_log", "Data-quality log"]];
  return (
    <>
      <h2>What was fixed in the data</h2>
      <p>Values were corrected only where other data proved the right answer. Everything else was left blank or flagged.</p>
      <Table label="Data-quality log" head={["File", "Problem found", "Rows", "What was done", "Why"]} numeric={[2]}
        rows={data.qualityLog.map((r) => [r.file, r.issue, r.rows_affected, r.action, r.reason])} />
      <section className="grid2">
        <div><h3>Rows before and after removing duplicates</h3>
          <Table label="Row counts" head={["File", "Raw", "Duplicates", "Clean"]} numeric={[1, 2, 3]} rows={data.rowCounts.map((r) => [r.file, r.raw_rows, r.duplicates_removed, r.clean_rows])} />
          <h3 style={{ marginTop: 24 }}>Download the data</h3>
          <ul>{files.map(([f, label]) => <li key={f}><a href={`/downloads/${f}.csv`} download>{label} (CSV)</a></li>)}</ul></div>
        <div><h3>Limits to keep in mind</h3>
          <ul>
            <li>Six months of data shows patterns, not proof of cause. Overtime and rework rose together month by month, but day by day within a month they are barely related.</li>
            <li>There is no data on orders, machines, costs or piece types, so other causes cannot be ruled out.</li>
            <li>Exit reasons come from HR, and some are blank.</li>
            <li>Attendance may contain errors too. Six IDs unknown to HR were left out of every measure.</li>
          </ul></div>
      </section>
      <section><h3>How each measure is calculated</h3>
        <ul>{Object.values(measures).map((m) => <li key={m.label}><b>{m.label}:</b> {m.meaning}</li>)}</ul></section>
    </>
  );
}

const PANELS: Record<Tab, () => React.ReactNode> = { Overview, "Compare units": Compare, "Inside Jamuna": InsideJamuna, "Pay checks": PayChecks, "Background numbers": Background, "Data and method": Method };

export default function Dashboard() {
  const [tab, setTab] = useState<Tab>("Overview");
  const Panel = PANELS[tab];
  // Charts further down the page wait, then animate when they are scrolled into view
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach((e) => {
      e.target.removeAttribute("data-wait");
      seen.unobserve(e.target);
    }));
    document.querySelectorAll("figure, .gauge").forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.setAttribute("data-wait", "");
      seen.observe(el);
    });
    return () => seen.disconnect();
  }, [tab]);
  // Hold every animation until the browser has finished building the page, then start them together
  useEffect(() => {
    const main = document.querySelector("main")!;
    main.setAttribute("data-hold", "");
    let timer = 0, idle = 0;
    const start = () => { timer = requestAnimationFrame(() => main.removeAttribute("data-hold")); };
    const frame = requestAnimationFrame(() => {
      if ("requestIdleCallback" in window) idle = requestIdleCallback(start, { timeout: 400 });
      else start();
    });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(timer); if (idle) cancelIdleCallback(idle); };
  }, [tab]);
  // Resizing the window rebuilds the charts: show them at once instead of drawing them again from empty.
  // Small height changes are ignored, because a phone's address bar causes them while scrolling.
  useEffect(() => {
    const main = document.querySelector("main")!;
    const width = window.innerWidth, height = window.innerHeight;
    main.removeAttribute("data-still");
    const still = () => {
      if (window.innerWidth !== width || Math.abs(window.innerHeight - height) > 200) main.setAttribute("data-still", "");
    };
    window.addEventListener("resize", still);
    return () => window.removeEventListener("resize", still);
  }, [tab]);
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <main data-hold="">
      <h1>Jamuna needs action now. Padma needs watching.</h1>
      <p className="asof">Unit status as of {LATEST}</p>
      <p>June to November 2026. Jamuna&apos;s output fell from <b>{pct(k.jamuna_output_vs_plan_jun, 1)}</b> to <b>{pct(k.jamuna_output_vs_plan_nov, 1)}</b> of plan, it had <b>{k.safety_by_unit.U3} safety incidents</b>, and <b>{million(k.questioned_pay_bdt)}</b> of its pay does not match HR or attendance records. Padma&apos;s output has slipped every month, from {pct(k.padma_output_jun, 1)} to {pct(k.padma_output_nov, 1)}. Meghna and Karnaphuli are broadly stable.</p>
      <div className="tabs" role="tablist" aria-label="Sections" onKeyDown={move}>
        {TABS.map((t) => <button key={t} id={`tab-${t}`} type="button" role="tab" aria-selected={t === tab} aria-controls="panel" tabIndex={t === tab ? 0 : -1} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}><Panel /></div>
      <footer>Prepared by <b>Jahangir Alam Tamal</b>, candidate for the Trainee Data Analyst position. Data period: 1 June to 30 November 2026.</footer>
    </main>
  );
}
