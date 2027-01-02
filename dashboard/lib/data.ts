import raw from "@/data/dashboard.json";

export type Measure =
  | "output_vs_plan" | "rework_rate" | "ot_per_present_day" | "absence_rate"
  | "pcs_per_person_day" | "present_per_day" | "downtime_per_day" | "safety_incidents";
/** These need payroll or HR data, so they exist by month only. */
export type MonthlyMeasure = "turnover_rate" | "gap_per_day" | "ot_cost_per_piece" | "pay_cost_per_piece" | "long_week_share";
export type AnyMeasure = Measure | MonthlyMeasure;
export type Status = "Act now" | "Watch" | "Stable";
export type Values = Record<Measure, number>;
export type MonthValues = Record<AnyMeasure, number>;
export type MonthRow = MonthValues & {
  month: string; unit_name: string; status: Status; leavers: number; unmatched_pay_bdt: number; unsupported_ot_bdt: number;
};
export type WeekRow = Values & { week: string; unit_name: string };

export const data = raw;
export const monthly = raw.monthly as MonthRow[];
export const weekly = raw.weekly as WeekRow[];
export const others = raw.others as (MonthValues & { month: string })[];
export const k = raw.kpis;

// Colour follows the unit everywhere, so Jamuna is always red
export const colour: Record<string, string> = { Padma: "#c98500", Meghna: "#257de0", Jamuna: "#d0393a", Karnaphuli: "#6b4aa8" };
// Grey is never a unit: it means a plan, an average or a total of other units
export const GREY = "#a3adb5";

export const pct = (v: number, digits = 0) => `${(v * 100).toFixed(digits)}%`;
export const num = (v: number, digits = 0) =>
  (Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v).toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const monthName = (m: string, style: "long" | "short" = "long") =>
  date(`${m}-01`).toLocaleDateString("en-US", { month: style, timeZone: "UTC" });
export const dayName = (d: string) => date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export const monthOnly: AnyMeasure[] = ["ot_cost_per_piece", "pay_cost_per_piece", "turnover_rate", "gap_per_day", "long_week_share"];

export const measures: Record<AnyMeasure, { label: string; meaning: string; format: (v: number) => string }> = {
  output_vs_plan: { label: "Output vs plan", meaning: "Pieces produced ÷ pieces planned", format: (v) => pct(v, 1) },
  rework_rate: { label: "Rework rate", meaning: "Pieces that failed the first quality check ÷ pieces produced", format: (v) => pct(v, 1) },
  ot_per_present_day: { label: "Overtime hours per person per day", meaning: "Recorded overtime hours ÷ days people were present", format: (v) => num(v, 1) },
  absence_rate: { label: "Absence rate", meaning: "Absent days ÷ all attendance records (present, absent and leave)", format: (v) => pct(v, 1) },
  pcs_per_person_day: { label: "Pieces per person per day", meaning: "Pieces produced ÷ days people were present", format: (v) => num(v, 1) },
  present_per_day: { label: "People at work per day", meaning: "Average number of people present each working day", format: (v) => num(v) },
  downtime_per_day: { label: "Downtime minutes per day", meaning: "Lost production minutes ÷ working days", format: (v) => num(v) },
  ot_cost_per_piece: { label: "Overtime cost per piece (BDT)", meaning: "Overtime pay ÷ pieces produced", format: (v) => num(v, 1) },
  pay_cost_per_piece: { label: "Payroll cost per piece (BDT)", meaning: "Total net pay ÷ pieces produced", format: (v) => num(v, 1) },
  turnover_rate: { label: "Turnover rate", meaning: "People who left in the month ÷ average headcount that month", format: (v) => pct(v, 1) },
  gap_per_day: { label: "Production gap (pieces per day)", meaning: "Planned pieces − produced pieces, per working day. Below zero means ahead of plan", format: (v) => num(v) },
  long_week_share: { label: "Working weeks over 60 hours", meaning: "Person-weeks above 60 hours, overtime included ÷ all person-weeks worked. Part-weeks at the start and end of the data are left out", format: (v) => pct(v, 1) },
  safety_incidents: { label: "Safety incidents", meaning: "Number of incidents logged", format: (v) => num(v) },
};
