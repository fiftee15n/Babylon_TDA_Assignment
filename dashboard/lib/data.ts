import raw from "@/data/dashboard.json";

export type Measure =
  | "output_vs_plan" | "rework_rate" | "ot_per_present_day" | "absence_rate"
  | "pcs_per_person_day" | "present_per_day" | "downtime_per_day" | "safety_incidents";
export type Status = "Act now" | "Watch" | "Stable";
export type Values = Record<Measure, number>;
export type MonthRow = Values & {
  month: string; unit_name: string; status: Status; leavers: number; unmatched_pay_bdt: number; unsupported_ot_bdt: number;
};
export type WeekRow = Values & { week: string; unit_name: string };

export const data = raw;
export const monthly = raw.monthly as MonthRow[];
export const weekly = raw.weekly as WeekRow[];
export const others = raw.others as (Values & { month: string })[];
export const k = raw.kpis;

// Colour follows the unit everywhere, so Jamuna is always red
export const colour: Record<string, string> = { Padma: "#5f6b75", Meghna: "#257de0", Jamuna: "#d0393a", Karnaphuli: "#a3adb5" };

export const pct = (v: number, digits = 0) => `${(v * 100).toFixed(digits)}%`;
export const num = (v: number, digits = 0) =>
  v.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const monthName = (m: string, style: "long" | "short" = "long") =>
  date(`${m}-01`).toLocaleDateString("en-US", { month: style, timeZone: "UTC" });
export const dayName = (d: string) => date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export const measures: Record<Measure, { label: string; meaning: string; format: (v: number) => string }> = {
  output_vs_plan: { label: "Output vs plan", meaning: "Pieces produced ÷ pieces planned", format: (v) => pct(v) },
  rework_rate: { label: "Rework rate", meaning: "Pieces that failed the first quality check ÷ pieces produced", format: (v) => pct(v, 1) },
  ot_per_present_day: { label: "Overtime hours per person per day", meaning: "Recorded overtime hours ÷ days people were present", format: (v) => num(v, 1) },
  absence_rate: { label: "Absence rate", meaning: "Absent days ÷ all attendance records (present, absent and leave)", format: (v) => pct(v, 1) },
  pcs_per_person_day: { label: "Pieces per person per day", meaning: "Pieces produced ÷ days people were present", format: (v) => num(v, 1) },
  present_per_day: { label: "People at work per day", meaning: "Average number of people present each working day", format: (v) => num(v) },
  downtime_per_day: { label: "Downtime minutes per day", meaning: "Lost production minutes ÷ working days", format: (v) => num(v) },
  safety_incidents: { label: "Safety incidents", meaning: "Number of incidents logged", format: (v) => num(v) },
};
