import { days } from "@/components/garden/appearance";
import Image from "next/image";
import { Flower2, Star, Sprout, Heart } from "lucide-react";
import type { Garden } from "@/modules/garden/service";

export type Tasks = {
  garden: Garden;
  day: number;
  water: (plantId: string) => void;
  busy: boolean;
};

export function Today({ garden, water, busy }: Tasks) {
  const tasks = garden.goals.filter((g) => g.canComplete || g.doneToday);
  const done = tasks.filter((g) => g.doneToday).length;
  const turns = tasks.length ? done / tasks.length : 0;
  return (
    <article className="glass">
      <h2>Today’s Progress</h2>
      <div className="flex items-center gap-4">
        <strong
          className="ring-chart"
          style={{ background: "conic-gradient(#788b62 " + turns + "turn,#e5d8c2 0)" }}
        >
          <span>
            {done}/{tasks.length}
          </span>
        </strong>
        <div className="max-h-32 overflow-auto">
          {tasks.map((g) => (
            <label key={g.id} className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                checked={g.doneToday}
                disabled={busy || !g.canComplete}
                onChange={() => water(g.plantId)}
              />
              <span>
                {g.name}
                <small>{days(g)}</small>
              </span>
            </label>
          ))}
          {!tasks.length && "No check-ins due"}
        </div>
      </div>
    </article>
  );
}
export function Stats({ garden }: { garden: Garden }) {
  const { goals } = garden;
  const blooming = goals.filter((g) => g.stage === "Blooming").length;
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
          <b>{goals.reduce((n, g) => n + g.completedDays, 0)}</b>Days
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
            <div key={date} title={count + " check-ins"}>
              <span className="sr-only">{count} check-ins </span>
              <i style={{ height: (count * 80) / Math.max(4, ...counts) + 2 }} />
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
