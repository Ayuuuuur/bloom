import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { HabitView } from "@/modules/habits/service";

export function Calendar({ habit, today }: { habit: HabitView; today: string }) {
  const [offset, setOffset] = useState(0);
  const current = new Date(today);
  const date = new Date(
    Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1),
  );
  const month = date.toISOString().slice(0, 7);
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const dates = new Set(habit.dates);
  return (
    <div className="calendar">
      <div className="flex justify-between items-center">
        <button
          aria-label="Previous month"
          onClick={() => setOffset(offset - 1)}
          disabled={month <= habit.startDate.slice(0, 7)}
        >
          <ChevronLeft />
        </button>
        <b>
          {date.toLocaleDateString("en", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </b>
        <button
          aria-label="Next month"
          onClick={() => setOffset(offset + 1)}
          disabled={offset >= 0}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
          <small key={day}>{day}</small>
        ))}
        {Array.from({ length: last }, (_, i) => {
          const key = month + "-" + String(i + 1).padStart(2, "0");
          const done = dates.has(key);
          return (
            <span
              key={key}
              style={
                i === 0
                  ? { gridColumnStart: ((date.getUTCDay() + 6) % 7) + 1 }
                  : undefined
              }
              className={
                done ? "marked" : key > today || key < habit.startDate ? "muted" : ""
              }
              aria-current={key === today ? "date" : undefined}
              title={key + (done ? " · Completed" : "")}
            >
              {i + 1}
              {done && <span className="sr-only"> Completed</span>}
            </span>
          );
        })}
      </div>
      <small>
        {habit.dates.filter((d) => d.startsWith(month)).length} check-ins this month ·
        Green means completed
      </small>
    </div>
  );
}
