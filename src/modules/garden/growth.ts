const dayMs = 86400000;
export function localDate(timezone: string, instant = new Date()) {
  return new Date(
    instant.toLocaleDateString("sv-SE", { timeZone: timezone }) + "T00:00:00Z",
  );
}
export function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}
export function growth(days: number, total: number) {
  const growthStage =
    days === 0
      ? "Seed"
      : days >= total
        ? "Blooming"
        : days * 10 >= total * 6
          ? "Developing"
          : days * 10 >= total * 3
            ? "Growing"
            : "Sprout";
  return {
    growthStage: growthStage as "Seed" | "Sprout" | "Growing" | "Developing" | "Blooming",
    status: days >= total ? ("COMPLETED" as const) : ("ACTIVE" as const),
  };
}
// Calendar dates are represented as UTC midnights, so DST never changes a step.
export function journey(start: Date, total: number, history: Date[], today: Date) {
  const dates = history.map(iso);
  const completedDays = dates.length;
  const doneToday = dates.includes(iso(today));
  const remaining = total - completedDays;
  const next = Math.max(+start, +today + (doneToday ? dayMs : 0));
  const expected =
    remaining > 0 ? iso(new Date(next + (remaining - 1) * dayMs)) : dates.at(-1);
  return {
    completedDays,
    durationDays: total,
    dates,
    doneToday,
    start: iso(start),
    expected,
    canComplete: remaining > 0 && !doneToday && today >= start,
  };
}
