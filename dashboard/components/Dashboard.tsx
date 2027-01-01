"use client";

import { useState } from "react";
import { Lines, RankedBars, StackedBars, type Point, type Series } from "./Charts";
import { colour, data, dayName, k, measures, monthly, monthName, num, others, pct, weekly, type Measure, type MonthRow } from "@/lib/data";

const TABS = ["Overview", "Compare units", "Inside Jamuna", "Pay checks", "Data and method"] as const;
type Tab = (typeof TABS)[number];
const BADGE = { "Act now": ["act", "●"], Watch: ["watch", "▲"], Stable: ["stable", "✓"] } as const;
const million = (v: number) => `BDT ${(v / 1e6).toFixed(2)} million`;
const bdt = (v: number) => `BDT ${num(v)}`;
const jamuna = monthly.filter((r) => r.unit_name === "Jamuna");

function toSeries(units: string[]): Series[] {
  return units.map((u) => ({ key: u, label: u, colour: colour[u], strong: u === "Jamuna" }));
}
function monthPoints(measure: Measure): Point[] {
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

function Table({ head, rows, numeric = [], label }: { head: string[]; rows: (string | number)[][]; numeric?: number[]; label: string }) {
  const cls = (i: number) => (numeric.includes(i) ? "n" : undefined);
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead><tr>{head.map((h, i) => <th key={h} className={cls(i)}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j}>{r.map((v, i) => <td key={i} className={cls(i)}>{typeof v === "number" ? num(v) : v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function UnitCard({ row }: { row: MonthRow }) {
  const [cls, icon] = BADGE[row.status];
  const facts = [["Rework", pct(row.rework_rate, 1)], ["Overtime per person per day", `${num(row.ot_per_present_day, 1)} h`], ["Absence", pct(row.absence_rate, 1)],
    ["People who left", num(row.leavers)], ["Safety incidents", num(row.safety_incidents)]];
  return (
    <article className="card" data-testid={`card-${row.unit_name}`}>
      <header><h2>{row.unit_name}</h2><span className={`badge ${cls}`}>{icon} {row.status}</span></header>
      <div className="big">{pct(row.output_vs_plan)}</div><div className="soft">of planned output</div>
      <dl>{facts.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>
    </article>
  );
}

function Overview() {
  const [month, setMonth] = useState(data.months[data.months.length - 1]);
  const { act, watch } = data.limits;
  return (
    <>
      <div className="controls"><Choice label="Month" options={data.months} value={month} onChange={setMonth} show={(m) => monthName(m, "short")} /></div>
      <div className="grid4">{monthly.filter((r) => r.month === month).map((r) => <UnitCard key={r.unit_name} row={r} />)}</div>
      <p className="soft" style={{ marginTop: 12, maxWidth: "none" }}>
        <b>Act now:</b> output below {pct(act.output_vs_plan)}, rework above {pct(act.rework_rate)} or absence above {pct(act.absence_rate)}.{" "}
        <b>Watch:</b> output below {pct(watch.output_vs_plan)}, rework above {pct(watch.rework_rate)} or absence above {pct(watch.absence_rate)}. These limits are the analyst&apos;s judgement.
      </p>
      <section className="grid2">
        <div>
          <h2>Jamuna has fallen further behind plan every month since July</h2>
          <Lines title="Output vs plan by unit and month" points={monthPoints("output_vs_plan")} series={toSeries(data.units)} format={(v) => pct(v)} plan />
        </div>
        <div>
          <h2>Where to act first</h2>
          <ol>
            <li><b>Verify the questioned pay before the next pay run.</b> {k.unmatched_ids} IDs paid in cash are missing from HR and attendance, and {k.unsupported_ot_employees} employees were paid for more overtime than was recorded.</li>
            <li><b>Rebuild Jamuna&apos;s Sewing team.</b> It shrank from {k.jamuna_sewing_start} to {k.jamuna_sewing_end} people. Hire, or lend staff from other units.</li>
            <li><b>Bring overtime down in steps.</b> It more than doubled, but each person makes about the same per day as in June.</li>
            <li><b>Match HR, attendance and payroll every month,</b> before salaries are released.</li>
          </ol>
          <p className="soft">Also watch Padma, where output slipped from {pct(k.padma_output_jun)} to {pct(k.padma_output_nov)} of plan. Karnaphuli&apos;s October rise in absence has passed.</p>
        </div>
      </section>
    </>
  );
}

function Compare() {
  const [measure, setMeasure] = useState<Measure>("output_vs_plan");
  const [units, setUnits] = useState<string[]>(data.units);
  const [grain, setGrain] = useState<"Month" | "Week">("Month");
  const m = measures[measure];
  const toggle = (u: string) => setUnits((now) => data.units.filter((x) => (x === u ? !now.includes(x) : now.includes(x))));
  return (
    <>
      <div className="controls">
        <label className="field"><span>Measure</span>
          <select value={measure} onChange={(e) => setMeasure(e.target.value as Measure)}>
            {Object.entries(measures).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}
          </select>
        </label>
        <div className="field" role="group" aria-label="Units"><span>Units</span>
          <div className="choice">{data.units.map((u) => <button key={u} type="button" aria-pressed={units.includes(u)} onClick={() => toggle(u)}>{u}</button>)}</div>
        </div>
        <Choice label="Show by" options={["Month", "Week"] as const} value={grain} onChange={setGrain} />
      </div>
      <h2>{m.label}</h2><p className="soft">{m.meaning}</p>
      {units.length === 0 ? <p className="note">Choose at least one unit.</p> : (
        <>
          <Lines title={`${m.label} by unit`} points={grain === "Month" ? monthPoints(measure) : weekPoints(measure)} series={toSeries(units)} format={m.format}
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
  const pair: Series[] = [{ key: "jamuna", label: "Jamuna", colour: colour.Jamuna, strong: true }, { key: "others", label: "Average of other units", colour: colour.Karnaphuli }];
  const left = k.leavers_by_unit;
  return (
    <>
      <h2>More overtime did not buy more output</h2>
      <p>Overtime rose from {num(k.jamuna_ot_per_present_day_jun, 1)} to {num(k.jamuna_ot_per_present_day_nov, 1)} hours per person per day, yet each person still made about 30 pieces a day. Output fell because fewer people were at work: {num(k.jamuna_present_per_day_jun)} a day in June, {num(k.jamuna_present_per_day_nov)} in November.</p>
      <div className="grid2">
        {(["ot_per_present_day", "pcs_per_person_day", "present_per_day", "rework_rate"] as Measure[]).map((m) => (
          <div key={m}><h3>{measures[m].label}</h3>
            <Lines title={`${measures[m].label}: Jamuna against other units`} height={210} fromZero series={pair} format={measures[m].format}
              points={jamuna.map((r, i) => ({ x: monthName(r.month, "short"), jamuna: r[m], others: others[i][m] }))} />
          </div>
        ))}
      </div>
      <section>
        <h2>People are leaving, mostly from Sewing</h2>
        <div className="controls"><Choice label="Show leavers by" options={["Reason", "Department", "Month"] as const} value={by} onChange={setBy} /></div>
        <div className="grid2">
          <RankedBars rows={rows} colour={colour.Jamuna} title={`Jamuna leavers by ${by.toLowerCase()}`} />
          <div>
            <p><b>{left.U3} people left Jamuna</b> in six months, against {left.U1} at Padma, {left.U2} at Meghna and {left.U4} at Karnaphuli.</p>
            <ul>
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
        <p className="soft" style={{ marginTop: 10 }}>Simple estimate: assumes each person keeps making November&apos;s {num(k.jamuna_pcs_per_person_day_nov, 1)} pieces a day. New staff may take time to reach that.</p>
      </section>
    </>
  );
}

function PayChecks() {
  const series: Series[] = [{ key: "unmatched", label: "IDs not in HR or attendance", colour: "#8f1d1d" }, { key: "overtime", label: "Overtime above attendance records", colour: "#ee8a7d" }];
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
          <StackedBars title="Questioned pay at Jamuna by month" series={series} format={bdt}
            points={jamuna.map((r) => ({ x: monthName(r.month, "short"), unmatched: r.unmatched_pay_bdt, overtime: r.unsupported_ot_bdt }))} /></div>
        <div><h3>Related audit remarks at Jamuna</h3>
          <Table label="Audit remarks" head={["Date", "Remark"]} rows={data.remarks.map((r) => [dayName(r.date), r.audit_remarks])} />
          <p className="soft" style={{ marginTop: 12 }}>Why this is unlikely to be random error: absent days agree in all {num(k.reconciliation.employee_months_compared)} employee-months compared, and overtime agrees everywhere else apart from {k.reconciliation.ot_small_gaps} one-hour differences.</p></div>
      </section>
      <details><summary>See the cases (codes replace employee IDs)</summary>
        <div className="grid2">
          <div><h3>Overtime paid above records</h3>
            <Table label="Overtime cases" head={["Person", "Department", "Role", "Hours paid", "Recorded", "Difference"]} numeric={[3, 4, 5]}
              rows={data.otGaps.map((r) => [r.person, r.department, r.designation, num(r.ot_hours_paid, 1), num(r.ot_hours_recorded, 1), num(r.unsupported_hours, 1)])} /></div>
          <div><h3>IDs not in HR or attendance</h3>
            <Table label="Unmatched IDs" head={["Code", "Months paid", "First", "Last", "Paid by"]} numeric={[1]}
              rows={data.unmatchedIds.map((r) => [r.person, r.months_paid, monthName(r.first_month), monthName(r.last_month), r.payment_mode])} /></div>
        </div>
      </details>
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

const PANELS: Record<Tab, () => React.ReactNode> = { Overview, "Compare units": Compare, "Inside Jamuna": InsideJamuna, "Pay checks": PayChecks, "Data and method": Method };

export default function Dashboard() {
  const [tab, setTab] = useState<Tab>("Overview");
  const Panel = PANELS[tab];
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <main>
      <h1>Jamuna needs action now. The other three units are broadly stable.</h1>
      <p>June to November 2026. Jamuna&apos;s output fell from <b>{pct(k.jamuna_output_vs_plan_jun)}</b> to <b>{pct(k.jamuna_output_vs_plan_nov)}</b> of plan, and <b>{million(k.questioned_pay_bdt)}</b> of its pay does not match HR or attendance records.</p>
      <div className="tabs" role="tablist" aria-label="Sections" onKeyDown={move}>
        {TABS.map((t) => <button key={t} id={`tab-${t}`} type="button" role="tab" aria-selected={t === tab} aria-controls="panel" tabIndex={t === tab ? 0 : -1} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}><Panel /></div>
    </main>
  );
}
