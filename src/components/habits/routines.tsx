import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Leaf,
  ChevronRight,
  Menu,
  Plus,
  Flame,
  CalendarDays,
  AlarmClock,
} from "lucide-react";
import { motion } from "motion/react";
import type { HabitView, Overview } from "@/modules/habits/service";
import type { Goal } from "@/modules/garden/service";
import { Calendar } from "./calendar";

type Actions = {
  data: Overview;
  busy: boolean;
  complete: (id: string) => void;
  open: (item: HabitView) => void;
};
function CheckIn({
  item,
  busy,
  complete,
}: { item: HabitView } & Pick<Actions, "busy" | "complete">) {
  return (
    <motion.button
      className={"habit-check" + (item.doneToday ? " checked" : "")}
      disabled={busy || !item.canComplete}
      aria-label={(item.doneToday ? "Completed " : "Complete ") + item.title}
      onClick={() => complete(item.id)}
      whileTap={{ scale: 0.9 }}
    >
      {item.doneToday && (
        <motion.span
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <Check size={17} />
        </motion.span>
      )}
    </motion.button>
  );
}

export function TodayHabits({
  data,
  complete,
  busy,
  open,
  compact = false,
}: Actions & { compact?: boolean }) {
  return (
    <article className="glass habit-list">
      <h2 className="flex justify-between items-center">
        <Link href="/habits">Today’s Habits</Link>
        <small>
          {data.done}/{data.due}
        </small>
      </h2>
      <div className={compact ? "max-h-32 overflow-auto" : ""}>
        {data.items
          .filter((h) => h.canComplete || h.doneToday)
          .map((h) => (
            <div className="routine" key={h.id}>
              <CheckIn item={h} complete={complete} busy={busy} />
              <button onClick={() => open(h)} className="flex-1 text-left">
                {h.title}
                {!compact && (
                  <small>
                    {h.category} ·{" "}
                    {h.frequency === "DAILY"
                      ? "Daily"
                      : h.weekCount + "/" + h.weekTarget + " this week"}
                  </small>
                )}
              </button>
              {h.reminderTime && (
                <small className="time">
                  <AlarmClock size={14} />
                  {h.reminderTime}
                </small>
              )}
            </div>
          ))}
        {!data.due && (
          <p>{data.items.length ? "Nothing due today." : "Start your first routine."}</p>
        )}
      </div>
      {compact && (
        <Link className="text-xs underline" href="/habits">
          Manage habits →
        </Link>
      )}
    </article>
  );
}
function WeeklyOverview({ data }: { data: Overview }) {
  return (
    <article className="glass habit-week">
      <h2>Weekly Overview</h2>
      <div className="flex justify-between items-baseline">
        <strong>{data.rate}%</strong>
        <span>
          {data.count} of {data.target} check-ins
        </span>
      </div>
      <div className="week-days">
        {data.days.map(({ day, count }, index) => (
          <div key={day} aria-current={day === data.today ? "date" : undefined}>
            <b>{count}</b>
            <i
              style={{
                height: 4 + (count * 54) / Math.max(1, ...data.days.map((d) => d.count)),
              }}
            />
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}
          </div>
        ))}
      </div>
    </article>
  );
}
export function Routines(
  props: Actions & { menu: () => void; create: () => void; archives: HabitView[] },
) {
  const [archived, setArchived] = useState(false);
  const items = archived ? props.archives : props.data.items;
  return (
    <main className="routines">
      <div className="routine-banner">
        <button className="open-menu" aria-label="Open navigation" onClick={props.menu}>
          <Menu />
        </button>
        <small>
          <Leaf size={15} />{" "}
          {new Date(props.data.today).toLocaleDateString("en", {
            weekday: "long",
            month: "long",
            day: "numeric",
            timeZone: "UTC",
          })}
        </small>
        <h1>Habits & routines</h1>
        <button className="action" onClick={props.create}>
          <Plus size={18} /> New habit
        </button>
      </div>
      <div className="routine-content">
        <div className="routine-grid">
          <TodayHabits {...props} />
          <WeeklyOverview data={props.data} />
        </div>
        <div className="flex items-baseline justify-between mt-7">
          <h2>{archived ? "Archived habits" : "All Habits"}</h2>
          <button className="underline" onClick={() => setArchived(!archived)}>
            {archived ? "Show active" : "View archive"}
          </button>
        </div>
        <div className="routine-grid">
          {items.map((item) => (
            <button
              key={item.id}
              className="glass habit-tile"
              onClick={() => props.open(item)}
            >
              <span className="tile-icon">
                <Leaf />
              </span>
              <span>
                <small>
                  {item.category} ·{" "}
                  {item.frequency === "DAILY" ? "Daily" : item.targetPerWeek + "× a week"}
                </small>
                <b>{item.title}</b>
                <small>
                  {!item.started
                    ? "Starts " + item.startDate
                    : item.weekCount +
                      "/" +
                      item.weekTarget +
                      " this week · " +
                      item.current +
                      (item.frequency === "DAILY" ? " day" : " week") +
                      " streak"}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
        {!items.length && (
          <p>{archived ? "No archived habits yet." : "Choose New habit to begin."}</p>
        )}
      </div>
    </main>
  );
}
export function HabitDetails({
  item: h,
  today,
  goals,
  edit,
  archive,
  busy,
  complete,
}: {
  item: HabitView;
  today: string;
  goals: Goal[];
  edit: () => void;
  archive: () => void;
} & Pick<Actions, "busy" | "complete">) {
  const unit = h.frequency === "DAILY" ? "days" : "weeks";
  return (
    <div className="habit-detail">
      <small>
        {h.category} ·{" "}
        {h.frequency === "DAILY" ? "Daily" : h.targetPerWeek + " times a week"}
      </small>
      <h2>{h.title}</h2>
      <p>{h.description}</p>
      <p>
        Started {h.startDate}
        {h.reminderTime && " · Reminder " + h.reminderTime}
      </p>
      {h.goalId && (
        <p>Linked to {goals.find((g) => g.id === h.goalId)?.name ?? "archived goal"}</p>
      )}
      <div className="streaks">
        <span>
          <Flame /> Current{" "}
          <b>
            {h.current} {unit}
          </b>
        </span>
        <span>
          <Leaf /> Longest{" "}
          <b>
            {h.longest} {unit}
          </b>
        </span>
      </div>
      <p>
        {h.archived ? "Final week" : "This week"} · {h.weekCount}/{h.weekTarget} check-ins
        ({h.weeklyRate}%)
      </p>
      <h3 className="flex gap-2">
        <CalendarDays />
        Habit calendar
      </h3>
      <Calendar habit={h} today={today} />
      {!h.archived && (
        <>
          <button
            className="action w-full"
            disabled={busy || !h.canComplete}
            onClick={() => complete(h.id)}
          >
            {h.doneToday
              ? "Completed today"
              : !h.started
                ? "Starts " + h.startDate
                : h.canComplete
                  ? "Complete today"
                  : "Weekly target met"}
          </button>
          <div className="flex justify-between mt-4 underline">
            <button disabled={busy} onClick={edit}>
              Edit habit
            </button>
            <button
              disabled={busy}
              onClick={() => {
                if (confirm("Archive this habit? Your history will remain available."))
                  archive();
              }}
            >
              Archive
            </button>
          </div>
        </>
      )}
    </div>
  );
}
