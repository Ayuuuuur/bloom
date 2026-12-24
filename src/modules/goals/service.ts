import "server-only";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import type { Owner } from "@/lib/auth";
import { found, Problem } from "@/lib/errors";
import { growth, localDate, journey } from "@/modules/garden/growth";
import type { z } from "zod";
import type * as input from "@/validations/input";

export type Tx = Prisma.TransactionClient;
export async function atomic<T>(work: (tx: Tx) => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: "Serializable" });
    } catch (err) {
      if (!(
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2034" &&
        attempt < 3
      ))
        throw err;
    }
  }
}
export function today(owner: Owner, now = new Date()) {
  return localDate(owner.timezone, now);
}
export function owned(user: Owner) {
  return { userId: user.id, status: { not: "ARCHIVED" as const } };
}

const select = {
  id: true,
  title: true,
  durationDays: true,
  startDate: true,
  status: true,
  createdAt: true,
  plant: {
    select: {
      id: true,
      goalId: true,
      plantType: true,
      growthStage: true,
      positionX: true,
      positionY: true,
    },
  },
  completions: {
    where: { completionDate: { not: null } },
    orderBy: { completionDate: "asc" },
    select: { completionDate: true },
  },
  tasks: { orderBy: { scheduledDate: "asc" } },
  milestones: { orderBy: { targetValue: "asc" } },
} as const;
type Row = Prisma.GoalGetPayload<{ select: typeof select }>;
function project({ completions, ...goal }: Row, date: Date) {
  return {
    ...goal,
    ...journey(
      goal.startDate,
      goal.durationDays,
      completions.flatMap((c) => (c.completionDate ? [c.completionDate] : [])),
      date,
    ),
  };
}
export async function list(user: Owner, db: Tx = prisma, date = today(user)) {
  const rows = await db.goal.findMany({
    where: owned(user),
    select,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => project(row, date));
}
export async function detail(
  user: Owner,
  id: string,
  db: Tx = prisma,
  date = today(user),
) {
  return project(
    found(await db.goal.findFirst({ where: { id, ...owned(user) }, select })),
    date,
  );
}
const slots = [
  [17, 67],
  [42, 63],
  [63, 68],
  [82, 71],
];

export function create(user: Owner, fields: z.output<typeof input.goal>) {
  return atomic(async (db) => {
    const slot = (await db.goal.count({ where: owned(user) })) % slots.length;
    const [positionX, positionY] = slots[slot];
    const startDate = today(user);
    const row = await db.goal.create({
      data: {
        ...fields,
        startDate,
        userId: user.id,
        plant: {
          create: {
            plantType: (["aster", "lotus", "daisy", "tulip"] as const)[slot],
            positionX,
            positionY,
            growthStage: "Seed",
          },
        },
      },
      select,
    });
    return project(row, startDate);
  });
}
export async function update(
  db: Tx,
  user: Owner,
  id: string,
  changes: z.output<typeof input.editGoal>,
) {
  const goal = await detail(user, id, db);
  const total = changes.durationDays ?? goal.durationDays;
  if (total < goal.completedDays)
    throw new Problem(400, "Duration cannot be shorter than completed days.");
  const { growthStage, status } = growth(goal.completedDays, total);
  await db.goal.update({
    where: { id, userId: user.id },
    data: { ...changes, status, plant: { update: { growthStage } } },
  });
  return detail(user, id, db);
}
export function archive(user: Owner, id: string) {
  return atomic(async (db) => {
    await detail(user, id, db);
    await db.goal.update({
      where: { id, userId: user.id },
      data: { status: "ARCHIVED" },
    });
    // Keep the remaining plants in distinct slots after removing a goal.
    const remaining = await list(user, db);
    for (const [i, g] of remaining.entries()) {
      const [positionX, positionY] = slots[i % slots.length];
      if (g.plant?.positionX !== positionX)
        await db.plant.update({
          where: { goalId: g.id },
          data: { positionX, positionY },
        });
    }
    return { id };
  });
}
export function saveMilestone(
  user: Owner,
  id: string,
  fields: z.output<typeof input.editMilestone>,
  editing = false,
) {
  return atomic(async (db) => {
    const previous = editing
      ? found(await db.milestone.findFirst({ where: { id, goal: owned(user) } }))
      : null;
    const g = await detail(user, previous?.goalId ?? id, db);
    const targetValue = fields.targetValue ?? Number(previous?.targetValue);
    if (targetValue > g.durationDays)
      throw new Problem(400, "Milestone exceeds the goal target.");
    const completed = g.completedDays >= targetValue;
    const data = {
      title: fields.title ?? previous!.title,
      targetValue,
      completed,
      completedAt: completed ? (previous?.completedAt ?? new Date()) : null,
    };
    return previous
      ? db.milestone.update({ where: { id }, data })
      : db.milestone.create({ data: { ...data, goalId: g.id } });
  });
}
