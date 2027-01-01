"use client";

import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type Series = { key: string; label: string; colour: string; strong?: boolean };
export type Point = { x: string } & Record<string, string | number>;

const tick = { fontSize: 12, fill: "#56616a" };
const box = { borderRadius: 8, border: "1px solid #dfe4e8", fontSize: 13 };

/** Round axis steps (1, 2, 2.5 or 5 times a power of ten). */
export function niceTicks(min: number, max: number): number[] {
  const rough = (max - min || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= rough)!;
  const first = Math.floor(min / step + 1e-9), last = Math.ceil(max / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(10)));
}
const axis = (ticks: number[]) => ({ ticks, domain: [ticks[0], ticks[ticks.length - 1]] as [number, number] });

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="legend">
      {series.map((s) => <li key={s.key}><i style={{ background: s.colour }} />{s.label}</li>)}
    </ul>
  );
}

export function Lines({ points, series, format, height = 300, fromZero = false, plan = false, title }: {
  points: Point[]; series: Series[]; format: (v: number) => string; height?: number; fromZero?: boolean; plan?: boolean; title: string;
}) {
  const values = points.flatMap((p) => series.map((s) => Number(p[s.key])));
  const ticks = niceTicks(fromZero ? 0 : Math.min(...values), Math.max(...values, plan ? 1 : -Infinity));
  return (
    <figure aria-label={title}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={points} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e9edf0" />
          <XAxis dataKey="x" tick={tick} tickLine={false} axisLine={{ stroke: "#cfd6dc" }} minTickGap={18} padding={{ left: 10, right: 10 }} />
          <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={format} width={48} {...axis(ticks)} />
          <Tooltip contentStyle={box} formatter={(v, name) => [format(Number(v)), name]} />
          {plan && <ReferenceLine y={1} stroke="#7d8890" label={{ value: "Plan", position: "insideBottomLeft", fontSize: 12, fill: "#56616a" }} />}
          {series.map((s) => (
            <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.colour} strokeWidth={s.strong ? 3 : 2}
              dot={points.length > 10 ? false : { r: 3.5, fill: s.colour, strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function StackedBars({ points, series, format, title }: { points: Point[]; series: Series[]; format: (v: number) => string; title: string }) {
  const ticks = niceTicks(0, Math.max(...points.map((p) => series.reduce((sum, s) => sum + Number(p[s.key]), 0))));
  return (
    <figure aria-label={title}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={points} margin={{ top: 12, right: 8, bottom: 0, left: 0 }} barSize={38}>
          <CartesianGrid vertical={false} stroke="#e9edf0" />
          <XAxis dataKey="x" tick={tick} tickLine={false} axisLine={{ stroke: "#cfd6dc" }} />
          <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={48} {...axis(ticks)} />
          <Tooltip contentStyle={box} cursor={{ fill: "#f4f6f8" }} formatter={(v, name) => [format(Number(v)), name]} />
          {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.colour} stroke="#fff" strokeWidth={2} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function RankedBars({ rows, colour, title }: { rows: { name: string; value: number }[]; colour: string; title: string }) {
  return (
    <figure aria-label={title}>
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
