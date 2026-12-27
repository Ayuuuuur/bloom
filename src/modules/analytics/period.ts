// Pure calendar rules shared by the analytics service, the charts and unit tests.
// Every date is a YYYY-MM-DD string in the account timezone.
export const periods = ["week", "month", "year", "custom"] as const;
export type Period = (typeof periods)[number];
export type Range = { from: string; to: string; today: string };
export type Grain = "daily" | "weekly" | "monthly";
export type CountDay = { date: string; count: number };

const dayMs = 86400000;
export const maxDays = 366;
export function shift(date: string, days: number) {
  return new Date(+new Date(date) + days * dayMs).toISOString().slice(0, 10);
}
export function length(range: Pick<Range, "from" | "to">) {
  return (+new Date(range.to) - +new Date(range.from)) / dayMs + 1;
}
export function bucket(date: string, grain: Grain) {
  if (grain === "daily") return date;
  if (grain === "monthly") return date.slice(0, 7);
  return shift(date, -((new Date(date).getUTCDay() + 6) % 7));
}
// Presets run from the start of the Monday week, month or year up to today.
export function resolveRange(
  period: Period,
  today: string,
  from?: string,
  to?: string,
): Range | null {
  if (period !== "custom") {
    const start = {
      week: bucket(today, "weekly"),
      month: today.slice(0, 7) + "-01",
      year: today.slice(0, 4) + "-01-01",
    }[period];
    return { from: start, to: today, today };
  }
  if (!from || !to || from > to || to > today || length({ from, to }) > maxDays)
    return null;
  return { from, to, today };
}
export function grain(range: Range): Grain {
  const days = length(range);
  return days <= 31 ? "daily" : days <= 92 ? "weekly" : "monthly";
}
export function dates(range: Pick<Range, "from" | "to">) {
  return Array.from({ length: length(range) }, (_, i) => shift(range.from, i));
}
export function labels(range: Range, by: Grain) {
  return [...new Set(dates(range).map((date) => bucket(date, by)))];
}
// The last date of each bucket. The final one is always the end of the range.
export function bucketEnds(range: Range, by: Grain) {
  return [...new Map(dates(range).map((date) => [bucket(date, by), date])).values()];
}
export function counts(rows: CountDay[], range: Range, by: Grain) {
  const bins = new Map(labels(range, by).map((label) => [label, 0]));
  for (const row of rows) {
    const label = bucket(row.date, by);
    if (bins.has(label)) bins.set(label, bins.get(label)! + row.count);
  }
  return Array.from(bins, ([label, count]) => ({ label, count }));
}
