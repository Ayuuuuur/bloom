import "server-only";
import type { Owner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Problem, found } from "@/lib/errors";
import { atomic, detail, list, owned, today, update } from "@/modules/goals/service";
import { award } from "./growth";
import type { z } from "zod";
import type * as input from "@/validations/input";

export function plants(user: Owner, id: string) {
  return prisma.plant
    .findFirst({ where: { id, goal: owned(user) }, include: { goal: true } })
    .then(found);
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
export function water(user: Owner, taskId: string, plantId?: string) {
  return atomic(async (db) => {
    const task = found(
      await db.dailyTask.findFirst({
        where: { id: taskId, goal: owned(user) },
        include: { goal: { include: { plant: true } } },
      }),
    );
    const goal = task.goal,
      plant = found(goal.plant);
    if (plantId && plant.id !== plantId) throw new Problem(404, "Record not found.");
    if (
      task.completed ||
      goal.status !== "ACTIVE" ||
      +task.scheduledDate !== +today(user)
    )
      throw new Problem(409, "This task is not available for watering.");
    const { currentValue, progressAdded } = award(
      Number(goal.currentValue),
      Number(goal.targetValue),
      Number(task.progressValue),
    );
    const updatedTask = await db.dailyTask.update({
      where: { id: taskId, completed: false },
      data: { completed: true },
    });
    const completion = await db.taskCompletion.create({
      data: { taskId, userId: user.id, progressAdded },
    });
    const updated = await update(db, user, goal.id, { currentValue });
    const after = found(updated.plant);
    const event = await db.wateringEvent.create({
      data: {
        taskCompletionId: completion.id,
        userId: user.id,
        plantId: plant.id,
        growthBefore: plant.growthPercentage,
        growthAfter: after.growthPercentage,
      },
    });
    return { goal: updated, task: updatedTask, plant: after, completion, event };
  });
}
export function garden(user: Owner) {
  return atomic(async (db) => {
    const date = today(user);
    const day = +date / 86400000;
    const records = await list(user, db);
    const history: Record<number, string[]> = {};
    const completions = await db.taskCompletion.findMany({
      where: {
        userId: user.id,
        task: { scheduledDate: { gte: new Date(+date - 6 * 86400000) } },
      },
      select: { taskId: true, task: { select: { scheduledDate: true } } },
    });
    for (const c of completions)
      (history[+c.task.scheduledDate / 86400000] ??= []).push(c.taskId);
    const goals = records.map((g) => {
      const p = found(g.plant);
      return {
        id: g.id,
        name: g.title,
        description: g.description,
        unit: g.unit,
        category: g.category,
        deadline: g.deadline?.toISOString().slice(0, 10) ?? "",
        currentValue: Number(g.currentValue),
        targetValue: Number(g.targetValue),
        plantId: p.id,
        plant: p.plantType,
        stage: p.growthStage,
        x: p.positionX,
        y: p.positionY,
        progress: p.growthPercentage,
        milestones: g.milestones.map((m) => ({
          id: m.id,
          title: m.title,
          targetValue: Number(m.targetValue),
          completed: m.completed,
        })),
        tasks: g.tasks
          .filter(
            (t) => +t.scheduledDate === +date && (t.completed || g.status === "ACTIVE"),
          )
          .map((t) => ({
            id: t.id,
            title: t.title,
            completed: t.completed,
            goalId: g.id,
          })),
      };
    });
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
