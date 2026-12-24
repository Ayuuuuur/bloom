import "server-only";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import type { Owner } from "@/lib/auth";
import { found, Problem } from "@/lib/errors";
import { growth } from "@/modules/garden/growth";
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
  return new Date(now.toLocaleDateString("sv-SE", { timeZone: owner.timezone }));
}
export function owned(user: Owner) {
  return { userId: user.id, status: { not: "ARCHIVED" as const } };
}
const include = {
  plant: true,
  tasks: { orderBy: { scheduledDate: "asc" } },
  milestones: { orderBy: { targetValue: "asc" } },
} as const;
export function list(user: Owner, db: Tx = prisma) {
  return db.goal.findMany({
    where: owned(user),
    include,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}
export async function detail(user: Owner, id: string, db: Tx = prisma) {
  return found(await db.goal.findFirst({ where: { id, ...owned(user) }, include }));
}
const slots = [
  [17, 67],
  [42, 63],
  [63, 68],
  [82, 71],
];
function values(currentValue: number, targetValue: number) {
  if (currentValue > targetValue)
    throw new Problem(400, "Current progress exceeds the target.");
  return {
    currentValue,
    targetValue,
    status: currentValue === targetValue ? ("COMPLETED" as const) : ("ACTIVE" as const),
  };
}
export function create(
  user: Owner,
  { plantType, ...fields }: z.output<typeof input.goal>,
) {
  return atomic(async (db) => {
    const count = await db.goal.count({ where: owned(user) });
    const slot = count % slots.length;
    const [positionX, positionY] = slots[slot];
    const progress = values(fields.currentValue ?? 0, fields.targetValue);
    return db.goal.create({
      data: {
        ...fields,
        ...progress,
        userId: user.id,
        plant: {
          create: {
            plantType: plantType ?? (["aster", "lotus", "daisy", "tulip"] as const)[slot],
            positionX,
            positionY,
            ...growth(progress.currentValue, progress.targetValue),
          },
        },
      },
      include,
    });
  });
}
export async function update(
  db: Tx,
  user: Owner,
  id: string,
  changes: z.output<typeof input.editGoal>,
) {
  const goal = await detail(user, id, db);
  const { plantType, ...fields } = changes;
  const progress = values(
    fields.currentValue ?? Number(goal.currentValue),
    fields.targetValue ?? Number(goal.targetValue),
  );
  if (goal.milestones.some((m) => m.targetValue.gt(progress.targetValue)))
    throw new Problem(400, "A milestone exceeds this target.");
  await db.goal.update({
    where: { id, userId: user.id },
    data: {
      ...fields,
      ...progress,
      plant: {
        update: { plantType, ...growth(progress.currentValue, progress.targetValue) },
      },
    },
  });
  await db.milestone.updateMany({
    where: { goalId: id, completed: false, targetValue: { lte: progress.currentValue } },
    data: { completed: true, completedAt: new Date() },
  });
  await db.milestone.updateMany({
    where: { goalId: id, completed: true, targetValue: { gt: progress.currentValue } },
    data: { completed: false, completedAt: null },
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
    if (targetValue > Number(g.targetValue))
      throw new Problem(400, "Milestone exceeds the goal target.");
    const completed = g.currentValue.gte(targetValue);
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
