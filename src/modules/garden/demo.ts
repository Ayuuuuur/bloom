import { z } from "zod";

export const goals = [
  {
    id: "fitness",
    plant: "aster",
    name: "Exercise regularly",
    task: "Exercise for 30 min",
    description: "Build a steady routine of movement and strength.",
    milestones: [
      "Start walking",
      "Add strength days",
      "Train three times a week",
      "Finish the program",
    ],
    x: 17,
    y: 67,
    initial: 65,
  },
  {
    id: "books",
    plant: "lotus",
    name: "Read 12 books",
    task: "Read for 20 minutes",
    description: "Make time for a new book every month.",
    milestones: ["Finish 3 books", "Finish 6 books", "Finish 9 books", "Finish 12 books"],
    x: 42,
    y: 63,
    initial: 90,
  },
  {
    id: "code",
    plant: "daisy",
    name: "Learn backend",
    task: "Practice coding",
    description: "Build and publish a small backend service.",
    milestones: [
      "Learn HTTP",
      "Write an endpoint",
      "Connect a database",
      "Deploy a service",
    ],
    x: 63,
    y: 68,
    initial: 45,
  },
  {
    id: "italian",
    plant: "tulip",
    name: "Learn Italian",
    task: "Review 10 words",
    description: "Speak Italian with confidence while traveling.",
    milestones: [
      "Learn greetings",
      "Order a meal",
      "Ask for directions",
      "Have a conversation",
    ],
    x: 82,
    y: 71,
    initial: 20,
  },
] as const;
export type Goal = (typeof goals)[number];
export function stage(value: number) {
  return value >= 85
    ? "Blooming"
    : value >= 50
      ? "Growing"
      : value >= 25
        ? "Sprout"
        : "Seed";
}

const schema = z.object({
  start: z.number(),
  progress: z.record(z.string(), z.number().min(0).max(100)),
  history: z.record(z.string(), z.array(z.string())),
});
export type Garden = z.infer<typeof schema>;
export const key = "bloom.garden.v1";
export function dayNumber(date = new Date()) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}
export function initial(day: number): Garden {
  return {
    start: day - 27,
    progress: Object.fromEntries(goals.map((g) => [g.id, g.initial])),
    history: Object.fromEntries(
      [1, 2, 2, 3, 2, 3, 2].map((n, i) => [
        day - 6 + i,
        goals.slice(0, n).map((g) => g.id),
      ]),
    ),
  };
}
export function loadGarden(day: number) {
  try {
    const result = schema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
    if (result.success && goals.every((g) => g.id in result.data.progress))
      return result.data;
  } catch {}
  return initial(day);
}
export function complete(state: Garden, day: number, id: Goal["id"]) {
  const done = state.history[day] ?? [];
  if (done.includes(id) || state.progress[id] >= 100) return state;
  return {
    ...state,
    progress: { ...state.progress, [id]: Math.min(100, state.progress[id] + 5) },
    history: { ...state.history, [day]: [...done, id] },
  };
}
