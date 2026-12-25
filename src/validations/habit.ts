import { z } from "zod";
import { id } from "./input";
const fields = z.strictObject({
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000),
  category: z.string().trim().min(1).max(40),
  frequency: z.enum(["DAILY", "WEEKLY"]),
  targetPerWeek: z.int().min(1).max(7),
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  startDate: z.iso.date().transform((s) => new Date(s)),
  goalId: id.nullable(),
});
export const createHabit = fields.extend({
  description: fields.shape.description.default(""),
  category: fields.shape.category.default("Personal"),
  goalId: id.nullable().default(null),
  reminderTime: fields.shape.reminderTime.default(null),
  targetPerWeek: fields.shape.targetPerWeek.optional(),
});
export const changeHabit = fields
  .partial()
  .refine((value) => Object.keys(value).length > 0);
