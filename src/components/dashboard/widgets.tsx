import Image from "next/image";
import { Flower2, Star, Sprout, Heart } from "lucide-react";
import { goals, stage, type Garden, type Goal } from "@/modules/garden/demo";

export type Tasks = {
  garden: Garden;
  day: number;
  water: (goal: Goal) => void;
  busy: boolean;
};

export function Today({ garden, day, water, busy }: Tasks) {
  const done = garden.history[day] ?? [];
  const tasks = goals.filter((g) => garden.progress[g.id] < 100 || done.includes(g.id));
  const percent = tasks.length ? Math.round((100 * done.length) / tasks.length) : 100;
  return (
    <article className="glass">
      <h2>Today’s Progress</h2>
      <div className="flex items-center gap-4">
        <strong
          className="ring-chart"
          style={{ background: "conic-gradient(#788b62 " + percent + "%,#e5d8c2 0)" }}
        >
          <span>{percent}%</span>
        </strong>
        <div>
          {tasks.map((g) => (
            <label key={g.id} className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                checked={done.includes(g.id)}
                disabled={busy || done.includes(g.id)}
                onChange={() => water(g)}
              />
              {g.task}
            </label>
          ))}
          {!tasks.length && "All goals complete!"}
        </div>
      </div>
    </article>
  );
}
export function Stats({ garden }: { garden: Garden }) {
  const blooming = goals.filter(
    (g) => stage(garden.progress[g.id]) === "Blooming",
  ).length;
  return (
    <article className="glass">
      <h2>Your Garden Stats</h2>
      <div className="stats">
        <div>
          <Sprout fill="#a3ad83" />
          <b>{goals.length}</b>Plants
        </div>
        <div>
          <Flower2 fill="#e9a9a5" color="#bc655b" />
          <b>{blooming}</b>Blooming
        </div>
        <div>
          <Star fill="#f6c764" color="#ca8b38" />
          <b>{goals.length}</b>Goals
        </div>
      </div>
    </article>
  );
}
export function Weekly({ garden, day }: Pick<Tasks, "garden" | "day">) {
  const counts = Array.from(
    { length: 7 },
    (_, i) => garden.history[day - 6 + i]?.length ?? 0,
  );
  return (
    <article className="glass">
      <h2>Weekly Growth</h2>
      <div className="bars">
        {counts.map((count, i) => {
          const date = new Date((day - 6 + i) * 86400000).toLocaleDateString("en", {
            weekday: "short",
            timeZone: "UTC",
          });
          return (
            <div key={date} title={count + " tasks"}>
              <span className="sr-only">{count} tasks </span>
              <i style={{ height: count * 20 + 2 }} />
              {date}
            </div>
          );
        })}
      </div>
    </article>
  );
}
export function Motivation() {
  return (
    <article className="glass motivation">
      <em>
        Small steps...
        <br />
        big changes.
      </em>
      <Heart fill="#e9a9a5" color="#e9a9a5" />
      <Image
        src="/images/plants/lotus.webp"
        alt=""
        width={150}
        height={150}
        unoptimized
      />
    </article>
  );
}
