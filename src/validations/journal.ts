import { z } from "zod";
export const moods = [
  "Happy",
  "Calm",
  "Grateful",
  "Motivated",
  "Neutral",
  "Sad",
  "Stressed",
] as const;
const date = z.iso.date();
const tagName = z.string().trim().min(1).max(32);
export const tagInput = z.strictObject({ name: tagName });
export const entryInput = z.strictObject({
  title: z.string().trim().min(1).max(150),
  content: z.string().trim().min(1).max(20000),
  mood: z.enum(moods),
  entryDate: date,
  isFavorite: z.boolean().optional(),
  tags: z.array(tagName).max(12).optional(),
});
export const editEntry = entryInput
  .partial()
  .refine((value) => Object.keys(value).length > 0);
export const listInput = z
  .object({
    q: z.string().trim().max(150).optional(),
    from: date.optional(),
    to: date.optional(),
    favorite: z.enum(["true", "false"]).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to);
export const monthInput = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/);
