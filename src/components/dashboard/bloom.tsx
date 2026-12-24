"use client";
import { useEffect, useState, useRef } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { X, Sprout } from "lucide-react";
import { Sidebar, Topbar } from "@/components/layout/navigation";
import { Scene } from "@/components/garden/scene";
import {
  goals,
  complete,
  key,
  initial,
  dayNumber,
  stage,
  loadGarden,
  type Goal,
} from "@/modules/garden/demo";
import { Today, Stats, Weekly, Motivation, type Tasks } from "./widgets";

function Details({ goal, garden, day, water, busy }: Tasks & { goal: Goal }) {
  const p = garden.progress[goal.id],
    index = Math.floor(p / 25);
  const done = garden.history[day]?.includes(goal.id);
  return (
    <>
      <h2>{goal.name}</h2>
      <p>{goal.description}</p>
      <strong>
        {stage(p)} · {p}%
      </strong>
      <progress max="100" value={p} />
      <h3>Completed milestones</h3>
      {goal.milestones.slice(0, index).join(" · ") || "Your first milestone is ahead."}
      <h3>Next milestone</h3>
      {goal.milestones[index] ?? "Goal complete!"}
      <h3>Today’s task</h3>
      <button
        className="action"
        disabled={done || busy || p === 100}
        onClick={() => water(goal)}
      >
        {done ? "✓ " : ""}
        {goal.task}
      </button>
    </>
  );
}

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

export default function Bloom() {
  const [day, setDay] = useState(0);
  const [garden, setGarden] = useState(() => initial(0));
  const [panel, setPanel] = useState<Goal | string>();
  const [active, setActive] = useState<string>();
  const [toast, setToast] = useState(false);
  const reduced = useReducedMotion();
  const timers = useRef<number[]>([]);
  useEffect(() => {
    function refresh() {
      const now = dayNumber();
      setDay(now);
    }
    const today = dayNumber();
    const demo = loadGarden(today);
    queueMicrotask(() => {
      setDay(today);
      setGarden(demo);
    });
    const interval = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      timers.current.forEach(clearTimeout);
    };
  }, []);
  useEffect(() => {
    if (day)
      try {
        localStorage.setItem(key, JSON.stringify(garden));
      } catch {
        /* Private browsing may disable storage. */
      }
  }, [garden, day]);
  function water(goal: Goal) {
    const now = dayNumber();
    const next = complete(garden, now, goal.id);
    if (!day || active || next === garden) return;
    timers.current.forEach(clearTimeout);
    setDay(now);
    setPanel(undefined);
    setGarden(next);
    setActive(goal.id);
    setToast(false);
    document
      .querySelector(".plant." + goal.plant)
      ?.scrollIntoView({ block: "center", behavior: reduced ? "instant" : "smooth" });
    timers.current = [
      window.setTimeout(() => setToast(true), reduced ? 0 : 1100),
      window.setTimeout(() => setActive(undefined), reduced ? 100 : 2300),
      window.setTimeout(() => setToast(false), 4000),
    ];
  }
  const tasks = { day, garden, water, busy: !!active || !day };
  const close = () => setPanel(undefined);
  const pending = goals.filter(
    (g) => garden.progress[g.id] < 100 && !garden.history[day]?.includes(g.id),
  );
  return (
    <MotionConfig reducedMotion="user">
      <div className="bloom">
        <Sidebar show={setPanel} close={close} />
        <main>
          <Scene garden={garden} active={active} select={setPanel} />
          <Topbar menu={() => setPanel("Menu")} show={setPanel} select={setPanel} />
          <div className="welcome">
            <h1>
              Good morning, Nada! <Sprout />
            </h1>
            <em>Another step towards your dreams...</em>
            <small>Day {day ? day - garden.start + 1 : 28} of your journey</small>
          </div>
          <section className="widgets">
            <Today {...tasks} />
            <Stats garden={garden} />
            <Weekly {...tasks} />
            <Motivation />
          </section>
        </main>
        <AnimatePresence>
          {toast && (
            <motion.div
              className="glass toast"
              role="status"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              Your plant is growing!{" "}
              <Sprout className="inline" color="#586b47" fill="#a3ad83" />
            </motion.div>
          )}
          {panel && (
            <Panel close={close}>
              {typeof panel !== "string" ? (
                <Details goal={panel} {...tasks} />
              ) : panel === "Menu" ? (
                <Sidebar close={close} show={setPanel} />
              ) : (
                <>
                  <h2>{panel}</h2>
                  {panel === "Goals" || panel === "Notifications" ? (
                    (panel === "Goals" ? goals : pending).map((g) => (
                      <button
                        key={g.id}
                        className="block py-2"
                        onClick={() => setPanel(g)}
                      >
                        {panel === "Goals" ? g.name : g.task} · {garden.progress[g.id]}%
                      </button>
                    ))
                  ) : panel === "Habits" ? (
                    <Today {...tasks} />
                  ) : panel === "Analytics" ? (
                    <Weekly {...tasks} />
                  ) : panel === "Profile" ? (
                    "Nada · Local demo profile"
                  ) : panel === "Settings" ? (
                    "This demo saves your garden in this browser. Motion follows your device settings."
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
