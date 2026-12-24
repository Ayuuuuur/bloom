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
const targetValue = z.int().positive().max(36500);
const description = z.string().trim().max(2000);
const date = z.iso.date().transform((s) => new Date(s));
export const goal = z.strictObject({ title: text, durationDays: targetValue });
export const task = z.strictObject({
  goalId: id,
  title: text,
  description: description.optional(),
  scheduledDate: date,
});
export const milestone = z.strictObject({ title: text, targetValue });
const nonempty = (value: object) => Object.keys(value).length > 0;
export const editGoal = goal.partial().refine(nonempty);
export const editTask = task.omit({ goalId: true }).partial().refine(nonempty);
export const editMilestone = milestone.partial().refine(nonempty);
