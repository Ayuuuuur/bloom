import { useForm } from "react-hook-form";
import type { Goal } from "@/modules/garden/service";

export type Save = (
  url: string,
  method: string,
  fields?: object,
  taskId?: string,
) => Promise<void>;
type Props = { goal?: Goal; save: Save; busy: boolean };
type Fields = {
  title: string;
  category: string;
  description: string;
  unit: string;
  targetValue: number;
  currentValue: number;
  deadline: string;
  plantType: string;
};
export function GoalForm({ goal, save, busy }: Props) {
  const { register, handleSubmit } = useForm<Fields>({
    defaultValues: {
      title: goal?.name,
      description: goal?.description,
      category: goal?.category ?? "Personal",
      targetValue: goal?.targetValue ?? 10,
      currentValue: goal?.currentValue ?? 0,
      unit: goal?.unit ?? "sessions",
      deadline: goal?.deadline,
      plantType: goal?.plant ?? "",
    },
  });
  return (
    <form
      className="space-y-3"
      onSubmit={handleSubmit((fields) =>
        save(goal ? "/api/goals/" + goal.id : "/api/goals", goal ? "PATCH" : "POST", {
          ...fields,
          deadline: fields.deadline || null,
          plantType: fields.plantType || undefined,
        }),
      )}
    >
      <h2>{goal ? "Edit goal" : "Plant a goal"}</h2>
      <label>
        Goal title
        <input className="field" required maxLength={100} {...register("title")} />
      </label>
      <label>
        Description
        <textarea className="field" maxLength={2000} {...register("description")} />
      </label>
      <label>
        Category
        <input className="field" required {...register("category")} />
      </label>
      <div className="flex gap-2">
        <label>
          Current
          <input
            className="field"
            required
            type="number"
            min="0"
            step=".001"
            {...register("currentValue", { valueAsNumber: true })}
          />
        </label>
        <label>
          Target
          <input
            className="field"
            required
            type="number"
            min=".001"
            step=".001"
            {...register("targetValue", { valueAsNumber: true })}
          />
        </label>
      </div>
      <label>
        Unit
        <input className="field" required maxLength={40} {...register("unit")} />
      </label>
      <label>
        Deadline
        <input className="field" type="date" {...register("deadline")} />
      </label>
      <label>
        Plant
        <select className="field" {...register("plantType")}>
          <option value="">Choose for me</option>
          {["aster", "lotus", "daisy", "tulip"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <button disabled={busy} className="action">
        Save goal
      </button>
    </form>
  );
}

export function Details({
  goal: g,
  save,
  busy,
  edit,
  water,
  date,
}: Required<Props> & { edit: () => void; water: (id: string) => void; date: string }) {
  const next = g.milestones.find((m) => !m.completed);
  return (
    <>
      <h2>{g.name}</h2>
      <p>{g.description}</p>
      <small>
        {g.category} {g.deadline && "· Due " + g.deadline}
      </small>
      <strong>
        {g.currentValue} / {g.targetValue} {g.unit} · {g.stage} · {g.progress}%
      </strong>
      <progress max="100" value={g.progress} />
      <h3>Completed milestones</h3>
      {g.milestones
        .filter((m) => m.completed)
        .map((m) => m.title)
        .join(" · ") || "None yet"}
      <h3>Next milestone</h3>
      {next ? next.title + " · " + next.targetValue + " " + g.unit : "None pending"}
      <details>
        <summary>Add milestone</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void save("/api/goals/" + g.id + "/milestones", "POST", {
              title: f.get("title"),
              targetValue: Number(f.get("target")),
            });
          }}
        >
          <input
            className="field"
            name="title"
            placeholder="Milestone title"
            aria-label="Milestone title"
            required
          />
          <input
            className="field"
            type="number"
            min=".001"
            max={g.targetValue}
            step=".001"
            name="target"
            placeholder="Target"
            aria-label="Milestone target"
            required
          />
          <button disabled={busy} className="action">
            Save milestone
          </button>
        </form>
      </details>
      <h3>Today’s tasks</h3>
      {g.tasks.map((t) => (
        <button
          key={t.id}
          className="action block"
          disabled={busy || t.completed}
          onClick={() => water(t.id)}
        >
          {t.completed ? "✓ " : ""}
          {t.title}
        </button>
      ))}
      {g.progress < 100 && (
        <details>
          <summary>Add daily task</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void save("/api/tasks", "POST", {
                goalId: g.id,
                title: f.get("title"),
                scheduledDate: f.get("date"),
                progressValue: Number(f.get("credit")),
              });
            }}
          >
            <label>
              Task
              <input className="field" required name="title" />
            </label>
            <label>
              Schedule
              <input
                className="field"
                name="date"
                type="date"
                min={date}
                defaultValue={date}
                required
              />
            </label>
            <label>
              Progress per completion ({g.unit})
              <input
                className="field"
                type="number"
                min="0"
                step=".001"
                name="credit"
                defaultValue={0}
                required
              />
            </label>
            <small>Use 0 to water without adding units.</small>
            <br />
            <button disabled={busy} className="action">
              Save task
            </button>
          </form>
        </details>
      )}
      <div className="flex justify-between mt-5 underline">
        <button onClick={edit}>Edit goal</button>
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
