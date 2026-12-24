import Image from "next/image";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { CheckCircle2, Circle } from "lucide-react";
import type { Goal } from "@/modules/garden/service";
import { appearance, days } from "@/components/garden/appearance";

export type Save = (
  url: string,
  method: string,
  fields?: object,
  watering?: boolean,
) => Promise<void>;
type Props = { goal?: Goal; save: Save; busy: boolean };
export function GoalForm({ goal, save, busy }: Props) {
  const { register, handleSubmit } = useForm<{ title: string; durationDays: number }>({
    defaultValues: { title: goal?.name, durationDays: goal?.durationDays },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit((fields) =>
        save(
          goal ? "/api/goals/" + goal.id : "/api/goals",
          goal ? "PATCH" : "POST",
          fields,
        ),
      )}
    >
      <h2>{goal ? "Edit goal" : "Plant a goal"}</h2>
      <label className="block">
        Goal name
        <input
          className="field"
          placeholder="Learn backend development"
          required
          maxLength={100}
          {...register("title")}
        />
      </label>
      <label className="block">
        Number of days
        <input
          className="field"
          placeholder="10"
          type="number"
          min={Math.max(1, goal?.completedDays ?? 0)}
          max={36500}
          required
          {...register("durationDays", { valueAsNumber: true })}
        />
      </label>
      <button className="action" disabled={busy}>
        Save goal
      </button>
    </form>
  );
}
const format = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
function display(date: string) {
  return format.format(new Date(date));
}

function Journey({ goal: g }: { goal: Goal }) {
  const length = 14;
  const [page, setPage] = useState(Math.floor(Math.max(0, g.completedDays - 1) / length));
  const offset = page * length;
  return (
    <>
      <h3>Daily progress</h3>
      <ol className="max-h-52 overflow-y-auto my-2" aria-label="Daily progress">
        {Array.from({ length: Math.min(length, g.durationDays - offset) }, (_, i) => {
          const n = offset + i,
            date = g.dates[n];
          return (
            <li
              key={n}
              className="flex items-center gap-2 py-1.5 border-b border-border text-sm"
            >
              Day {n + 1}
              <span className="ml-auto text-xs">{date && display(date)}</span>
              {date ? (
                <>
                  <CheckCircle2 size={16} color="#586b47" />
                  Completed
                </>
              ) : (
                <>
                  <Circle size={16} color="#a3ad83" />
                  Pending
                </>
              )}
            </li>
          );
        })}
      </ol>
      {g.durationDays > length && (
        <div className="flex justify-between text-sm">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button
            disabled={offset + length >= g.durationDays}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
export function Details({
  goal: g,
  save,
  busy,
  edit,
  water,
}: Required<Props> & { edit: () => void; water: (id: string) => void }) {
  const plant = appearance(g);
  const finished = g.completedDays === g.durationDays;
  return (
    <>
      <h2>{g.name}</h2>
      <div className="flex items-center gap-3">
        <Image
          src={plant.src}
          alt={g.plant}
          unoptimized
          width={88}
          height={88}
          style={{ scale: plant.size }}
        />
        <div>
          <b className="text-xl">{days(g)}</b>
          <p>{plant.label}</p>
        </div>
      </div>
      <p>Started {display(g.start)}</p>
      <p>
        {finished ? "Completed" : "Expected finish"} {g.expected && display(g.expected)}
      </p>
      <button
        className="action w-full"
        disabled={busy || !g.canComplete}
        onClick={() => water(g.plantId)}
      >
        {finished
          ? "Goal completed"
          : g.doneToday
            ? "Completed today"
            : "Complete today's progress"}
      </button>
      <Journey goal={g} />
      <div className="flex justify-between mt-5 underline">
        <button disabled={busy} onClick={edit}>
          Edit goal
        </button>
        <button
          disabled={busy}
          onClick={() => {
            if (confirm("Archive this goal and remove its plant?"))
              void save("/api/goals/" + g.id, "DELETE");
          }}
        >
          Archive
        </button>
      </div>
    </>
  );
}
