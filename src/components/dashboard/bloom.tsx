"use client";
import { useEffect, useState, useRef } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { X, Sprout } from "lucide-react";
import { Sidebar, Topbar } from "@/components/layout/navigation";
import { Scene } from "@/components/garden/scene";
import type { Garden, Goal } from "@/modules/garden/service";
import { signOut } from "next-auth/react";
import { GoalForm, Details, type Save } from "./goals";
import { Today, Stats, Weekly, Motivation } from "./widgets";
function Panel({ close, children }: { close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <motion.dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
    >
      <div className="p-8">
        <button className="absolute right-4 top-4" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </motion.dialog>
  );
}

export default function Bloom({ initial }: { initial: Garden }) {
  const [garden, setGarden] = useState(initial);
  const { day, goals, user } = garden;
  const [panel, setPanel] = useState<string>();
  const [active, setActive] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(false);
  const reduced = useReducedMotion();
  const timers = useRef<number[]>([]);
  const busy = saving || !!active;
  const pending = goals.flatMap((g) => g.tasks.filter((t) => !t.completed));
  const selected = goals.find((g) => g.id === panel);
  const count = Math.max(1, Math.ceil(goals.length / 4));
  const current = Math.min(page, count - 1);
  const date = new Date(day * 86400000).toISOString().slice(0, 10);
  function show(name?: string) {
    setPanel(name);
    setEditing(false);
    setError("");
  }
  function close() {
    show();
  }
  function select(g: Goal) {
    show(g.id);
  }
  useEffect(() => {
    const ids = timers.current;
    const refresh = async () => {
      try {
        const latest = await request<Garden>("/api/garden", "GET");
        if (latest.user.id !== initial.user.id || latest.day !== initial.day)
          window.location.reload();
      } catch {
        setError("Could not refresh the garden.");
      }
    };
    const interval = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      ids.forEach(clearTimeout);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [initial]);
  const save: Save = async (url, method, fields, taskId) => {
    if (busy) return;
    setSaving(true);
    setError("");
    try {
      const result = await request<{
        id: string;
        plant?: { id: string };
        completion?: { progressAdded: string };
      }>(url, method, fields);
      const latest = await request<Garden>("/api/garden", "GET");
      if (latest.user.id !== user.id) {
        window.location.reload();
        return;
      }
      setGarden(latest);
      const target = latest.goals.findIndex((g) =>
        taskId ? g.plantId === result.plant?.id : g.id === result.id,
      );
      if (target >= 0) setPage(Math.floor(target / 4));
      timers.current.forEach(clearTimeout);
      setToast("");
      if (taskId && result.plant) {
        const plantId = result.plant.id;
        close();
        setActive(plantId);
        requestAnimationFrame(() =>
          document.getElementById("plant-" + plantId)?.scrollIntoView({
            block: "center",
            behavior: reduced ? "instant" : "smooth",
          }),
        );
        timers.current = [
          window.setTimeout(
            () =>
              setToast(
                Number(result.completion?.progressAdded)
                  ? "Your plant is growing!"
                  : "Your plant is watered!",
              ),
            reduced ? 0 : 1100,
          ),
          window.setTimeout(() => setActive(undefined), reduced ? 100 : 2300),
          window.setTimeout(() => setToast(""), 4000),
        ];
      } else {
        if (method === "DELETE") close();
        else if (target >= 0) show(result.id);
        else {
          setToast(method === "PATCH" ? "Changes saved" : "Saved to your garden");
          timers.current = [window.setTimeout(() => setToast(""), 2200)];
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };
  function water(id: string) {
    void save("/api/tasks/" + id + "/complete", "POST", undefined, id);
  }
  const tasks = { day, garden, water, busy };
  const message = error ? (
    <p role="alert" className="text-red-900 p-3">
      {error}
    </p>
  ) : saving ? (
    <p role="status">Saving…</p>
  ) : null;
  return (
    <MotionConfig reducedMotion="user">
      <div className="bloom">
        <Sidebar show={show} close={close} />
        <main>
          <Scene
            garden={{ ...garden, goals: goals.slice(current * 4, current * 4 + 4) }}
            active={active}
            select={select}
          />
          <Topbar
            name={user.name}
            goals={goals}
            menu={() => show("Menu")}
            show={show}
            select={select}
          />
          <div className="welcome">
            <h1>
              Good morning, {user.name}! <Sprout />
            </h1>
            <em>Another step towards your dreams...</em>
            <small>Day {day - garden.start + 1} of your journey</small>
          </div>
          <div className="garden-tools glass">
            {count > 1 && (
              <button disabled={busy} onClick={() => setPage((current + 1) % count)}>
                Garden {current + 1}/{count} →
              </button>
            )}
            <button onClick={() => show("New")}>+ Plant a goal</button>
          </div>
          {!goals.length && (
            <button className="first-goal glass" onClick={() => show("New")}>
              Plant your first goal
            </button>
          )}
          <section className="widgets">
            <Today {...tasks} />
            <Stats garden={garden} />
            <Weekly {...tasks} />
            <Motivation />
          </section>
        </main>
        {!panel && message && <div className="glass toast">{message}</div>}
        <AnimatePresence>
          {toast && !panel && (
            <motion.div
              className="glass toast"
              role="status"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {toast} <Sprout className="inline" />
            </motion.div>
          )}
          {panel && (
            <Panel close={close}>
              {message}
              {toast && <p role="status">{toast}</p>}
              {panel === "New" || editing ? (
                <GoalForm goal={selected} save={save} busy={busy} />
              ) : selected ? (
                <Details
                  key={
                    selected.id + selected.tasks.length + ":" + selected.milestones.length
                  }
                  goal={selected}
                  date={date}
                  save={save}
                  edit={() => setEditing(true)}
                  water={water}
                  busy={busy}
                />
              ) : panel === "Menu" ? (
                <Sidebar close={close} show={show} />
              ) : (
                <>
                  <h2>{panel}</h2>
                  {panel === "Goals" ? (
                    <>
                      {goals.map((g) => (
                        <button
                          key={g.id}
                          className="block py-2"
                          onClick={() => select(g)}
                        >
                          {g.name} · {g.progress}%
                        </button>
                      ))}
                      <button className="action" onClick={() => show("New")}>
                        Plant a goal
                      </button>
                    </>
                  ) : panel === "Notifications" ? (
                    pending.map((t) => (
                      <button
                        key={t.id}
                        className="block py-2"
                        onClick={() => show(t.goalId)}
                      >
                        {t.title}
                      </button>
                    ))
                  ) : panel === "Habits" ? (
                    <Today {...tasks} />
                  ) : panel === "Analytics" ? (
                    <Weekly {...tasks} />
                  ) : panel === "Profile" || panel === "Settings" ? (
                    <>
                      <p>{user.name}</p>
                      <button
                        className="action"
                        onClick={() => signOut({ redirectTo: "/login" })}
                      >
                        Sign out
                      </button>
                    </>
                  ) : (
                    "This section is planned for a future release."
                  )}
                  {panel === "Notifications" && !pending.length && "All caught up!"}
                </>
              )}
            </Panel>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
async function request<T>(url: string, method: string, fields?: object): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
    cache: "no-store",
  });
  if (response.status === 401) window.location.replace("/login");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Try again.");
  return result.data;
}
