const dayMs = 86400000;
export function monday(day: number) {
  return day - ((((day + 3) % 7) + 7) % 7);
}
export function scheduleStats(
  schedule: { frequency: "DAILY" | "WEEKLY"; targetPerWeek: number; startDate: Date },
  dates: Date[],
  date: Date,
) {
  const today = +date / dayMs;
  const start = +schedule.startDate / dayMs;
  const week = monday(today);
  const weekly = schedule.frequency === "WEEKLY";
  const buckets = new Map<number, number>();
  let weekCount = 0,
    doneToday = false;
  for (const value of dates) {
    const day = +value / dayMs;
    if (day < start || day > today) continue;
    if (day >= week) weekCount++;
    if (day === today) doneToday = true;
    const period = weekly ? monday(day) : day;
    buckets.set(period, (buckets.get(period) ?? 0) + 1);
  }
  const step = weekly ? 7 : 1;
  let last = -Infinity,
    run = 0,
    longest = 0;
  for (const period of [...buckets.keys()].sort((a, b) => a - b)) {
    if (weekly && buckets.get(period)! < schedule.targetPerWeek) continue;
    run = period === last + step ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = period;
  }
  // A pending period can still be completed until local midnight or Sunday night.
  const current = (weekly ? week : today) - last <= step ? run : 0;
  const target =
    start > week + 6
      ? 0
      : weekly
        ? schedule.targetPerWeek
        : week + 7 - Math.max(week, start);
  const reached = weekly && weekCount >= target;
  return {
    current,
    longest,
    weekCount,
    weekTarget: target,
    weeklyRate: target ? Math.min(100, Math.round((100 * weekCount) / target)) : 0,
    doneToday,
    started: start <= today,
    canComplete: start <= today && !doneToday && !reached,
  };
}
