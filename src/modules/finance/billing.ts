export function nextBilling(
  date: Date,
  frequency: "WEEKLY" | "MONTHLY" | "YEARLY",
  anchor: number,
) {
  const next = new Date(date);
  if (frequency === "WEEKLY") {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + (frequency === "MONTHLY" ? 1 : 12));
  const monthEnd = new Date(next);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  next.setUTCDate(Math.min(anchor, monthEnd.getUTCDate()));
  return next;
}
