import "server-only";
import type { Owner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Problem, found } from "@/lib/errors";
import { atomic, type Tx } from "@/lib/transaction";
import { detail, list, owned, today } from "@/modules/goals/service";
import { growth } from "./growth";
import type { z } from "zod";
import type * as input from "@/validations/input";

export async function plants(user: Owner, id: string) {
  const plant = found(
    await prisma.plant.findFirst({
      where: { id, goal: owned(user) },
      select: { goalId: true },
    }),
  );
  const goal = await detail(user, plant.goalId);
  return { ...goal.plant, goal };
}
export function due(user: Owner) {
  return prisma.dailyTask.findMany({
    where: {
      scheduledDate: today(user),
      goal: owned(user),
      OR: [{ completed: true }, { goal: { status: "ACTIVE" } }],
    },
  });
}
export function schedule(
  user: Owner,
  { goalId, ...fields }: z.output<typeof input.task>,
) {
  return atomic(async (db) => {
    const goal = await detail(user, goalId, db);
    if (goal.status !== "ACTIVE" || fields.scheduledDate < today(user))
      throw new Problem(400, "Choose an active goal and today or a future date.");
    return db.dailyTask.create({ data: { ...fields, goalId } });
  });
}
export function editTask(
  user: Owner,
  id: string,
  fields: z.output<typeof input.editTask>,
) {
  return atomic(async (db) => {
    const task = found(
      await db.dailyTask.findFirst({ where: { id, goal: owned(user) } }),
    );
    if (task.completed) throw new Problem(409, "Completed tasks are locked.");
    if (fields.scheduledDate && fields.scheduledDate < today(user))
      throw new Problem(400, "Choose today or a future date.");
    return db.dailyTask.update({ where: { id }, data: fields });
  });
}

type Target = { plantId: string } | { taskId: string };
export function water(user: Owner, target: Target) {
  const date = today(user);
  return atomic(async (db) => {
    const task =
      "taskId" in target
        ? found(
            await db.dailyTask.findFirst({
              where: { id: target.taskId, goal: owned(user) },
            }),
          )
        : null;
    if (task && (task.completed || +task.scheduledDate !== +date))
      throw new Problem(409, "This task is not due today.");
    const plant = found(
      await db.plant.findFirst({
        where: {
          ...("plantId" in target
            ? { id: target.plantId }
            : { goalId: found(task).goalId }),
          goal: owned(user),
        },
      }),
    );
    const goal = await detail(user, plant.goalId, db, date);
    if (!goal.canComplete)
      throw new Problem(409, "No further check-in is available today.");
    const updatedTask = task
      ? await db.dailyTask.update({ where: { id: task.id }, data: { completed: true } })
      : null;
    const reward = await creditDay(db, user, date, goal, plant.id, task?.id);
    return { ...reward, task: updatedTask };
  });
}

// The caller verifies eligibility in the same serializable transaction.
export async function creditDay(
  db: Tx,
  user: Owner,
  date: Date,
  goal: { id: string; durationDays: number },
  plantId: string,
  taskId?: string,
) {
  const goalId = goal.id;
  const completion = await db.taskCompletion.create({
    data: {
      goalId,
      userId: user.id,
      taskId,
      completionDate: date,
      progressAdded: 1,
    },
  });
  const daysAfter = await db.taskCompletion.count({
    where: { goalId, completionDate: { not: null } },
  });
  const { growthStage, status } = growth(daysAfter, goal.durationDays);
  await db.goal.update({
    where: { id: goalId, userId: user.id },
    data: { status, plant: { update: { growthStage } } },
  });
  await db.milestone.updateMany({
    where: { goalId, completed: false, targetValue: { lte: daysAfter } },
    data: { completed: true, completedAt: new Date() },
  });
  const event = await db.wateringEvent.create({
    data: {
      plantId,
      userId: user.id,
      taskCompletionId: completion.id,
      daysBefore: daysAfter - 1,
      daysAfter,
    },
  });
  const updated = await detail(user, goalId, db, date);
  return { goal: updated, plant: updated.plant, completion, event };
}
export function garden(user: Owner) {
  return atomic(async (db) => {
    const date = today(user);
    const day = +date / 86400000;
    const records = await list(user, db, date);
    const history: Record<number, string[]> = {};
    const completions = await db.taskCompletion.findMany({
      where: {
        userId: user.id,
        completionDate: { gte: new Date(+date - 6 * 86400000), lte: date },
      },
      select: { goalId: true, completionDate: true },
    });
    for (const c of completions)
      if (c.completionDate) (history[+c.completionDate / 86400000] ??= []).push(c.goalId);
    const goals = records.map(
      ({
        id,
        title,
        plant,
        completedDays,
        durationDays,
        dates,
        start,
        expected,
        doneToday,
        canComplete,
      }) => {
        const p = found(plant);
        return {
          id,
          name: title,
          plantId: p.id,
          plant: p.plantType,
          stage: p.growthStage,
          x: p.positionX,
          y: p.positionY,
          completedDays,
          durationDays,
          dates,
          start,
          expected,
          doneToday,
          canComplete,
        };
      },
    );
    return {
      user: { id: user.id, name: user.name },
      goals,
      day,
      start: +today(user, user.createdAt) / 86400000,
      history,
    };
  });
}
export type Garden = Awaited<ReturnType<typeof garden>>;
export type Goal = Garden["goals"][number];
