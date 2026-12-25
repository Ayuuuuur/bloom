import { useState } from "react";
import type { Goal } from "@/modules/garden/service";
import type { HabitView } from "@/modules/habits/service";

export function Editor({
  item,
  today,
  goals,
  save,
  busy,
}: {
  item?: HabitView;
  today: string;
  goals: Goal[];
  save: (data: object) => void;
  busy: boolean;
}) {
  const [weekly, setWeekly] = useState(item?.frequency === "WEEKLY");
  return (
    <form
      className="habit-editor"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save({
          title: f.get("title"),
          description: f.get("description"),
          category: f.get("category"),
          frequency: weekly ? "WEEKLY" : "DAILY",
          targetPerWeek: weekly ? Number(f.get("target")) : 7,
          reminderTime: f.get("time") || null,
          startDate: f.get("start"),
          goalId: f.get("goal") || null,
        });
      }}
    >
      <h2>{item ? "Edit habit" : "New habit"}</h2>
      <label>
        Habit name
        <input
          className="field"
          name="title"
          defaultValue={item?.title}
          required
          maxLength={100}
          pattern=".*\S.*"
          placeholder="Read for 20 minutes"
        />
      </label>
      <label>
        Description (optional)
        <textarea
          className="field"
          name="description"
          defaultValue={item?.description}
          rows={2}
          maxLength={1000}
        />
      </label>
      <label>
        Category
        <select
          name="category"
          className="field"
          defaultValue={item?.category ?? "Personal"}
        >
          {[
            ...new Set([
              "Personal",
              "Wellness",
              "Fitness",
              "Learning",
              "Mindfulness",
              "Creativity",
              "Work",
              "Other",
              item?.category ?? "Personal",
            ]),
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          Frequency
          <select
            value={weekly ? "Weekly" : "Daily"}
            onChange={(e) => setWeekly(e.target.value === "Weekly")}
            className="field"
          >
            <option>Daily</option>
            <option>Weekly</option>
          </select>
        </label>
        {weekly && (
          <label>
            Days per week
            <input
              name="target"
              type="number"
              min="1"
              max="7"
              required
              className="field"
              defaultValue={item?.frequency === "WEEKLY" ? item.targetPerWeek : 3}
            />
          </label>
        )}
        <label>
          Start date
          <input
            name="start"
            type="date"
            required
            max={item?.dates[0]}
            className="field"
            defaultValue={item?.startDate ?? today}
          />
        </label>
        <label>
          Reminder time
          <input
            name="time"
            type="time"
            className="field"
            defaultValue={item?.reminderTime ?? ""}
          />
        </label>
      </div>
      <small>Reminder times appear in your list. No alerts are sent.</small>
      <label>
        Water a goal (optional)
        <select name="goal" className="field" defaultValue={item?.goalId ?? ""}>
          <option value="">Independent habit</option>
          {goals
            .filter((g) => g.completedDays < g.durationDays || g.id === item?.goalId)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          {item?.goalId && !goals.some((g) => g.id === item.goalId) && (
            <option value={item.goalId}>Archived goal</option>
          )}
        </select>
      </label>
      <small>
        The first linked check-in each day waters the goal if it still needs credit.
      </small>
      {item && (
        <small>Changing the schedule recalculates streaks using your saved dates.</small>
      )}
      <button className="action w-full" disabled={busy}>
        Save habit
      </button>
    </form>
  );
}
