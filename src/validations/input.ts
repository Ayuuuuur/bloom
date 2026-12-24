import { z } from "zod";
const text = z.string().trim().min(1).max(100);
export const login = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(12).max(128),
});
export const registration = login
  .extend({
    name: text,
    timezone: z
      .string()
      .max(80)
      .refine((zone) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: zone });
          return true;
        } catch {
          return false;
        }
      })
      .default("UTC"),
  })
  .strict();
export const id = z.cuid();
const amount = z.number().min(0).max(1e10).multipleOf(0.001);
const targetValue = amount.positive();
const description = z.string().trim().max(2000);
const date = z.iso.date().transform((s) => new Date(s));
export const goal = z.strictObject({
  title: text,
  description: description.optional(),
  category: text.optional(),
  targetValue,
  currentValue: amount.optional(),
  unit: text.max(40),
  deadline: date.nullable().optional(),
  plantType: z.enum(["aster", "lotus", "daisy", "tulip"]).optional(),
});
export const task = z.strictObject({
  goalId: id,
  title: text,
  description: description.optional(),
  scheduledDate: date,
  progressValue: amount.optional(),
});
export const milestone = z.strictObject({ title: text, targetValue });
const nonempty = (value: object) => Object.keys(value).length > 0;
export const editGoal = goal.partial().refine(nonempty);
export const editTask = task.omit({ goalId: true }).partial().refine(nonempty);
export const editMilestone = milestone.partial().refine(nonempty);
export const water = z.strictObject({ taskId: id });
