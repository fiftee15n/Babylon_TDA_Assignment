"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";

export type Series = { key: string; label: string; colour: string; strong?: boolean };
export type Point = { x: string } & Record<string, string | number>;

const tick = { fontSize: 12, fill: "#56616a" };
const box = { borderRadius: 8, border: "1px solid #dfe4e8", fontSize: 13 };

/** Round axis steps (1, 2, 2.5 or 5 times a power of ten). */
// A step is usable only if its label is not rounded: 2.5 must not be shown as 3
const exact = (v: number, label: (v: number) => string) => {
  const shown = label(v), value = parseFloat(shown.replace(/,/g, "")) * (shown.includes("%") ? 0.01 : shown.endsWith("k") ? 1000 : 1);
  return Math.abs(value - v) < v * 1e-6;
};

export function niceTicks(min: number, max: number, label: (v: number) => string = String): number[] {
  const rough = (max - min || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10, 20, 50, 100].map((m) => m * power).find((v) => v >= rough && exact(v, label))!;
  const first = Math.floor(min / step + 1e-9), last = Math.ceil(max / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(10)));
}
// Highlighting a unit is done in CSS: the page sets data-focus on a parent, and every shape carries its unit's class.
// The charts are not redrawn, so the change is a smooth fade.
const unitClass = (key: string) => `u u-${key}`;
const chosen = () => document.querySelector("[data-focus]")?.getAttribute("data-focus");
const axis = (ticks: number[]) => ({ ticks, domain: [ticks[0], ticks[ticks.length - 1]] as [number, number] });

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="legend">
      {series.map((s) => <li key={s.key} className={unitClass(s.key)}><i style={{ background: s.colour }} />{s.label}</li>)}
    </ul>
  );
}

export function Lines({ points, series, format, height = 300, fromZero = false, plan = false, highlight = false, title, axisFormat = format }: {
  points: Point[]; series: Series[]; format: (v: number) => string; height?: number | "100%"; fromZero?: boolean; plan?: boolean; highlight?: boolean; title: string; axisFormat?: (v: number) => string;
}) {
  const values = points.flatMap((p) => series.map((s) => Number(p[s.key])));
  const ticks = niceTicks(fromZero ? 0 : Math.min(...values), Math.max(...values, plan ? 1 : -Infinity), axisFormat);
  return (
    <figure aria-label={title}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={points} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e9edf0" />
          <XAxis dataKey="x" tick={tick} tickLine={false} axisLine={{ stroke: "#cfd6dc" }} minTickGap={18} padding={{ left: 10, right: 10 }} />
          <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={axisFormat} width={48} {...axis(ticks)} />
          <Tooltip contentStyle={box} formatter={(v, name) => [format(Number(v)), name]} itemSorter={(item) => (item.dataKey === chosen() ? -Infinity : -Number(item.value))} />
          {plan && <ReferenceLine y={1} stroke="#7d8890" label={{ value: "Plan", position: "insideBottomLeft", fontSize: 12, fill: "#56616a" }} />}
          {series.map((s) => (
            <Line key={s.key} className={unitClass(s.key)} dataKey={s.key} name={s.label} stroke={s.colour} strokeWidth={s.strong ? 3 : 2} pathLength={1}
              dot={points.length > 10 ? false : { r: 3.5, fill: s.colour, strokeWidth: 0, className: unitClass(s.key) }} activeDot={{ r: 5, className: unitClass(s.key) }} isAnimationActive={false} />
          ))}
          {/* a second, bolder copy of each line, hidden until its unit is chosen, so no other line covers it */}
          {highlight && series.map((s) => (
            <Line key={`front ${s.key}`} className={`front front-${s.key}`} dataKey={s.key} name={s.label} stroke={s.colour} strokeWidth={4} tooltipType="none"
              dot={{ className: `front front-${s.key}`, r: 4.5, fill: s.colour, stroke: "#fff", strokeWidth: 1.5 }} activeDot={false} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function StackedBars({ points, series, format, title, height = 300 }: { points: Point[]; series: Series[]; format: (v: number) => string; title: string; height?: number }) {
  const ticks = niceTicks(0, Math.max(...points.map((p) => series.reduce((sum, s) => sum + Number(p[s.key]), 0))));
  return (
    <figure aria-label={title}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={points} margin={{ top: 12, right: 8, bottom: 0, left: 0 }} barSize={38}>
          <CartesianGrid vertical={false} stroke="#e9edf0" />
          <XAxis dataKey="x" tick={tick} tickLine={false} axisLine={{ stroke: "#cfd6dc" }} />
          <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={48} {...axis(ticks)} />
          <Tooltip contentStyle={box} cursor={{ fill: "#f4f6f8" }} formatter={(v, name) => [format(Number(v)), name]} />
          {series.map((s, i) => <Bar key={s.key} className={i ? "upper" : undefined} dataKey={s.key} name={s.label} stackId="a" fill={s.colour} stroke="#fff" strokeWidth={2} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function RankedBars({ rows, colour, title }: { rows: { name: string; value: number }[]; colour: string; title: string }) {
  return (
    <figure className="ranked" aria-label={title}>
      <ResponsiveContainer width="100%" height={rows.length * 42 + 10}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 0 }} barSize={18}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" tick={{ ...tick, fontSize: 13 }} tickLine={false} axisLine={false} width={150} />
          <Tooltip contentStyle={box} cursor={{ fill: "#f4f6f8" }} formatter={(v) => [String(v), "People who left"]} />
          <Bar dataKey="value" fill={colour} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="value" position="right" style={{ fontSize: 13, fill: "#1c2329" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Half-circle dial from 0% to 110%, with a tick at 100% of plan. */
export function Gauge({ value, colour }: { value: number; colour: string }) {
  const point = (share: number, r: number) => {
    const angle = Math.PI * (1 - Math.min(Math.max(share, 0), 1.1) / 1.1);
    return `${(80 + r * Math.cos(angle)).toFixed(2)} ${(80 - r * Math.sin(angle)).toFixed(2)}`;
  };
  const arc = (to: number) => `M ${point(0, 64)} A 64 64 0 0 1 ${point(to, 64)}`;
  const [x1, y1] = point(1, 52).split(" "), [x2, y2] = point(1, 77).split(" ");
  return (
    <svg viewBox="0 0 160 88" aria-hidden="true" className="gauge">
      <path d={arc(1.1)} fill="none" stroke="#e9edf0" strokeWidth="15" />
      <path className="dial" d={arc(1.1)} pathLength={1} fill="none" stroke={colour} strokeWidth="15" style={{ strokeDasharray: `${Math.min(Math.max(value, 0), 1.1) / 1.1} 2` }} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1c2329" strokeWidth="2" />
    </svg>
  );
}

export function Donut({ rows, format, title, unit }: { rows: UnitValue[]; format: (v: number) => string; title: string; unit: string }) {
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const share = (v: number) => `${Math.round((v / total) * 100)}%`;
  return (
    <figure className="donut" aria-label={`${title}: ${rows.map((r) => `${r.name} ${format(r.value)}`).join(", ")}`}>
      <div className="ring">
        <ResponsiveContainer width="100%" height={150}>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius={48} outerRadius={70} startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {rows.map((r) => <Cell key={r.name} fill={r.colour} />)}
            </Pie>
            <Tooltip contentStyle={box} formatter={(v, name) => [`${format(Number(v))} (${share(Number(v))})`, name]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="middle"><b>{format(total)}</b><span>{unit}</span></div>
      </div>
      <ul>{rows.map((r) => <li key={r.name}><i style={{ background: r.colour }} /><span>{r.name}</span><b>{share(r.value)}</b></li>)}</ul>
    </figure>
  );
}

export type UnitValue = { name: string; value: number; colour: string };

/** One small bar per unit. The optional line marks the "Act now" limit. */
export function UnitBars({ rows, format, title, limit }: {
  rows: UnitValue[]; format: (v: number) => string; title: string; limit?: number;
}) {
  // Drawn directly rather than with Recharts, which hides the label of a zero value
  const low = Math.min(0, ...rows.map((r) => r.value));
  const span = Math.max(...rows.map((r) => r.value), limit ?? 0) - low || 1;
  const at = (v: number) => `${((v - low) / span) * 100}%`;
  return (
    <figure className="ubars" aria-label={`${title}: ${rows.map((r) => `${r.name} ${format(r.value)}`).join(", ")}`}>
      {rows.map((r) => (
        <div key={r.name} className={`ubar ${unitClass(r.name)}`}>
          <span>{r.name}</span>
          <div className="track">
            <i style={{ left: at(Math.min(0, r.value)), width: `${(Math.abs(r.value) / span) * 100}%`, background: r.colour }} />
            {limit !== undefined && <em style={{ left: at(limit) }} />}
          </div>
          <b>{format(r.value)}</b>
        </div>
      ))}
    </figure>
  );
}

export function PlanBars({ rows, format, title }: {
  rows: { name: string; planned: number; produced: number; colour: string }[]; format: (v: number) => string; title: string;
}) {
  const ticks = niceTicks(0, Math.max(...rows.flatMap((r) => [r.planned, r.produced])));
  const month = rows.map((r) => r.produced).join();      // new bars, and so a new animation, when the month changes
  return (
    <figure aria-label={`${title}: ${rows.map((r) => `${r.name} planned ${format(r.planned)}, produced ${format(r.produced)}`).join("; ")}`}>
      <Legend series={[{ key: "p", label: "Planned", colour: "#d3dae0" }, { key: "m", label: "Produced (unit colour)", colour: "#d0393a" }]} />
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={rows} margin={{ top: 12, right: 8, bottom: 0, left: 0 }} barSize={26} barGap={2}>
          <CartesianGrid vertical={false} stroke="#e9edf0" />
          <XAxis dataKey="name" tick={tick} tickLine={false} axisLine={{ stroke: "#cfd6dc" }} interval={0} />
          <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={48} {...axis(ticks)} />
          <Tooltip contentStyle={box} cursor={{ fill: "#f4f6f8" }} formatter={(v, name) => [`${format(Number(v))} pieces`, name]} />
          <Bar key={`planned ${month}`} dataKey="planned" name="Planned" fill="#d3dae0" isAnimationActive={false} />
          <Bar key={`produced ${month}`} dataKey="produced" name="Produced" isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.name} fill={r.colour} className={unitClass(r.name)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export type Dot = { x: number; y: number; label: string };

export function Dots({ groups, xName, yName, xFormat, yFormat, title }: {
  groups: (Series & { dots: Dot[] })[]; xName: string; yName: string; xFormat: (v: number) => string; yFormat: (v: number) => string; title: string;
}) {
  const all = groups.flatMap((g) => g.dots);
  return (
    <figure aria-label={title}>
      <Legend series={groups} />
      <ResponsiveContainer width="100%" height={250}>
        <ScatterChart margin={{ top: 12, right: 16, bottom: 18, left: 0 }}>
          <CartesianGrid stroke="#e9edf0" />
          <XAxis type="number" dataKey="x" name={xName} tick={tick} tickLine={false} axisLine={{ stroke: "#cfd6dc" }} tickFormatter={xFormat} {...axis(niceTicks(0, Math.max(...all.map((d) => d.x))))}
            label={{ value: xName, position: "insideBottom", offset: -12, fontSize: 12, fill: "#56616a" }} />
          <YAxis type="number" dataKey="y" name={yName} tick={tick} tickLine={false} axisLine={false} tickFormatter={yFormat} width={48} {...axis(niceTicks(0, Math.max(...all.map((d) => d.y))))} />
          <Tooltip cursor={false} content={({ active, payload }) => {
            const d = payload?.[0]?.payload as Dot | undefined;
            return active && d ? <div className="tip"><b>{d.label}</b><br />{xName}: {xFormat(d.x)}<br />{yName}: {yFormat(d.y)}</div> : null;
          }} />
          {groups.map((g) => <Scatter key={g.key} className={unitClass(g.key)} name={g.label} data={g.dots} fill={g.colour} stroke="#fff" strokeWidth={1.5} isAnimationActive={false} />)}
          {groups.map((g) => <Scatter key={`front ${g.key}`} className={`front front-${g.key}`} name={g.label} data={g.dots} fill={g.colour} stroke="#fff" strokeWidth={1.5} tooltipType="none" isAnimationActive={false} />)}
        </ScatterChart>
      </ResponsiveContainer>
    </figure>
  );
}
