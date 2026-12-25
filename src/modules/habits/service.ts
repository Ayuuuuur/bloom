import "server-only";
import type { z } from "zod";
import type { createHabit, changeHabit } from "@/validations/habit";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { Owner } from "@/lib/auth";
import { atomic, type Tx } from "@/lib/transaction";
import { found, Problem } from "@/lib/errors";
import { today, owned, detail } from "@/modules/goals/service";
import { iso } from "@/modules/garden/growth";
import { creditDay } from "@/modules/garden/service";
import { scheduleStats, monday } from "./metrics";

const include = {
  completions: { select: { completionDate: true }, orderBy: { completionDate: "asc" } },
} as const;
type Row = Prisma.HabitGetPayload<{ include: typeof include }>;
function project({ completions, ...habit }: Row, now: Date) {
  const dates = completions.map((c) => c.completionDate);
  const stats = scheduleStats(habit, dates, habit.archivedDate ?? now);
  return {
    ...habit,
    ...stats,
    canComplete: !habit.archived && stats.canComplete,
    startDate: iso(habit.startDate),
    dates: dates.map(iso),
  };
}
export type HabitView = ReturnType<typeof project>;
async function load(db: Tx, user: Owner, id: string) {
  return found(await db.habit.findFirst({ where: { id, userId: user.id }, include }));
}
export async function getHabit(user: Owner, id: string) {
  return project(await load(prisma, user, id), today(user));
}
export async function habits(user: Owner, archived = false) {
  const date = today(user);
  const rows = await prisma.habit.findMany({
    where: { userId: user.id, archived },
    include,
    orderBy: [{ reminderTime: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => project(row, date));
}
export async function overview(user: Owner) {
  const date = today(user);
  const items = await habits(user);
  const due = items.filter((h) => h.canComplete || h.doneToday);
  const target = items.reduce((n, h) => n + h.weekTarget, 0);
  const count = items.reduce((n, h) => n + h.weekCount, 0);
  const week = monday(+date / 86400000);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = iso(new Date((week + i) * 86400000));
    return { day, count: items.filter((h) => h.dates.includes(day)).length };
  });
  return {
    today: iso(date),
    items,
    days,
    target,
    count,
    rate: target ? Math.min(100, Math.round((count * 100) / target)) : 0,
    due: due.length,
    done: due.filter((h) => h.doneToday).length,
  };
}
export type Overview = Awaited<ReturnType<typeof overview>>;
async function validateLink(db: Tx, user: Owner, goalId?: string | null) {
  if (goalId)
    found(
      await db.goal.findFirst({
        where: { id: goalId, userId: user.id, status: "ACTIVE" },
        select: { id: true },
      }),
    );
}
function target(frequency: Row["frequency"], value?: number) {
  if (frequency === "DAILY") {
    if (value !== undefined && value !== 7)
      throw new Problem(400, "Daily habits run every day.");
    return 7;
  }
  if (!value) throw new Problem(400, "Choose a weekly target from 1 to 7.");
  return value;
}
export function create(user: Owner, input: z.output<typeof createHabit>) {
  return atomic(async (db) => {
    await validateLink(db, user, input.goalId);
    const row = await db.habit.create({
      data: {
        ...input,
        userId: user.id,
        targetPerWeek: target(input.frequency, input.targetPerWeek),
      },
      include,
    });
    return project(row, today(user));
  });
}
export function edit(user: Owner, id: string, input: z.output<typeof changeHabit>) {
  return atomic(async (db) => {
    const row = await load(db, user, id);
    if (row.archived) throw new Problem(409, "Archived habits are read-only.");
    if (input.goalId !== row.goalId) await validateLink(db, user, input.goalId);
    if (
      input.startDate &&
      row.completions.length &&
      input.startDate > row.completions[0].completionDate
    )
      throw new Problem(400, "The start date must include your first check-in.");
    const frequency = input.frequency ?? row.frequency;
    const targetPerWeek = target(
      frequency,
      input.targetPerWeek ??
        (frequency === row.frequency ? row.targetPerWeek : undefined),
    );
    const updated = await db.habit.update({
      where: { id, userId: user.id },
      data: { ...input, targetPerWeek },
      include,
    });
    return project(updated, today(user));
  });
}
export function archive(user: Owner, id: string) {
  return prisma.habit.update({
    where: { id, userId: user.id, archived: false },
    data: { archived: true, archivedDate: today(user) },
    select: { id: true, archived: true },
  });
}
export async function complete(user: Owner, id: string) {
  const date = today(user);
  // Concurrent linked habits can race for the single goal-day record. Recheck
  // eligibility in a new transaction if PostgreSQL rejected that insert.
  for (let attempt = 0; ; attempt++) {
    try {
      return await atomic(async (db) => {
        const habit = await load(db, user, id);
        if (!project(habit, date).canComplete)
          throw new Problem(409, "This habit is not due again today.");
        await db.habitCompletion.create({
          data: { userId: user.id, habitId: id, completionDate: date },
        });
        let plant: null | { id: string } = null;
        if (habit.goalId) {
          const linked = await db.goal.findFirst({
            where: { id: habit.goalId, ...owned(user) },
            select: { id: true },
          });
          if (linked) {
            const goal = await detail(user, linked.id, db, date);
            if (goal.canComplete) {
              const plantId = found(goal.plant).id;
              await creditDay(db, user, date, goal, plantId);
              plant = { id: plantId };
            }
          }
        }
        return { habit: project(await load(db, user, id), date), plant };
      });
    } catch (e) {
      if (
        attempt ||
        !(e instanceof Prisma.PrismaClientKnownRequestError) ||
        e.code !== "P2002"
      )
        throw e;
    }
  }
}
