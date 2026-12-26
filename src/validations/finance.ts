import { z } from "zod";
import { id } from "./input";

export const money = z
  .string()
  .regex(/^\d{1,14}(\.\d{1,4})?$/)
  .refine((value) => /[1-9]/.test(value));
const currency = z
  .string()
  .refine((value) => Intl.supportedValuesOf("currency").includes(value));
const label = z.string().trim().min(1).max(100);
const date = z.iso.date().transform((value) => new Date(value));
export const month = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/);
const type = z.enum(["INCOME", "EXPENSE"]);
export const transaction = z.strictObject({
  type,
  amount: money,
  currency,
  categoryId: id,
  description: z.string().trim().min(1).max(500),
  transactionDate: date,
});
export const category = z.strictObject({ type, name: label });
export const budget = z.strictObject({
  categoryId: id,
  currency,
  limit: money,
  month: month.transform((value) => new Date(value + "-01")),
});
export const savings = z.strictObject({
  name: label,
  target: money,
  currency,
  deadline: date.nullable(),
});
export const contribution = z.strictObject({ amount: money, contributionDate: date });
export const subscription = z.strictObject({
  name: label,
  amount: money,
  currency,
  frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]),
  nextBillingDate: date,
  categoryId: id,
  active: z.boolean(),
});
export const transactionEdit = transaction
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const budgetEdit = budget.partial().refine((v) => Object.keys(v).length > 0);
export const savingsEdit = savings
  .omit({ currency: true })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const subscriptionEdit = subscription
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const filters = z
  .object({
    from: date.optional(),
    to: date.optional(),
    categoryId: id.optional(),
    q: z.string().trim().max(150).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to);
export const billingDate = z.strictObject({ expected: date });
