import { ChevronLeft, ChevronRight } from "lucide-react";
import { moods } from "@/validations/journal";
import type { calendar } from "@/modules/journal/service";
export type Timeline = Awaited<ReturnType<typeof calendar>>;
const dayName = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });
export const formatDay = (day: string) => dayName.format(new Date(day));
export function TimelineView({
  mode,
  month,
  shift,
  records,
  openDay,
}: {
  mode: "Calendar" | "Mood history";
  month: string;
  shift: (direction: number) => void;
  records: Timeline;
  openDay: (date: string) => void;
}) {
  const start = new Date(month + "-01");
  const days = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const monthName = start.toLocaleDateString("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <section className="glass journal-surface">
      <div className="journal-row">
        <button aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft />
        </button>
        <h2>{monthName}</h2>
        <button aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight />
        </button>
      </div>
      {mode === "Calendar" ? (
        <div className="journal-calendar">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
            <small key={day}>{day}</small>
          ))}
          {Array.from({ length: days }, (_, index) => {
            const date = month + "-" + String(index + 1).padStart(2, "0");
            const count = records
              .filter((row) => row.date === date)
              .reduce((sum, row) => sum + row.count, 0);
            return (
              <button
                key={date}
                aria-label={formatDay(date) + ", " + count + " entries"}
                className={count ? "has-entries" : ""}
                style={
                  index === 0
                    ? { gridColumnStart: ((start.getUTCDay() + 6) % 7) + 1 }
                    : undefined
                }
                onClick={() => openDay(date)}
              >
                {index + 1}
                {count > 0 && <small>{count}</small>}
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <div className="mood-options">
            {moods.map((mood) => (
              <span key={mood} className="journal-pill">
                {mood} ·{" "}
                {records
                  .filter((record) => record.mood === mood)
                  .reduce((sum, record) => sum + record.count, 0)}
              </span>
            ))}
          </div>
          <ul className="journal-history">
            {[...new Set(records.map((row) => row.date))].reverse().map((date) => (
              <li key={date}>
                <button onClick={() => openDay(date)}>{formatDay(date)}</button>
                <span>
                  {records
                    .filter((row) => row.date === date)
                    .map((row) => row.mood + (row.count > 1 ? " × " + row.count : ""))
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
          {!records.length && <p>No moods recorded this month.</p>}
        </>
      )}
    </section>
  );
}
