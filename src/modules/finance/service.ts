import "server-only";
import type { z } from "zod";
import { Prisma, type FinanceType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { atomic, type Tx } from "@/lib/transaction";
import { found, Problem } from "@/lib/errors";
import type * as input from "@/validations/finance";
import { nextBilling } from "./billing";

const defaultNames = {
  EXPENSE: [
    "Food",
    "Transport",
    "Shopping",
    "Education",
    "Entertainment",
    "Health",
    "Housing",
    "Other",
  ],
  INCOME: ["Salary", "Freelance", "Business", "Gifts", "Other"],
} as const;
export async function categories(userId: string) {
  await prisma.financeCategory.createMany({
    data: Object.entries(defaultNames).flatMap(([type, names]) =>
      names.map((name) => ({
        userId,
        type: type as FinanceType,
        name,
        normalizedName: name.toLowerCase(),
      })),
    ),
    skipDuplicates: true,
  });
  return prisma.financeCategory.findMany({ where: { userId }, orderBy: { name: "asc" } });
}
export function createCategory(userId: string, data: z.output<typeof input.category>) {
  return prisma.financeCategory.create({
    data: { ...data, userId, normalizedName: data.name.toLowerCase() },
  });
}
async function requireCategory(db: Tx, userId: string, id: string, type: FinanceType) {
  return found(
    await db.financeCategory.findFirst({
      where: { id, userId, type },
      select: { id: true },
    }),
  );
}
export const transactionById = (userId: string, id: string) =>
  prisma.transaction
    .findUnique({ where: { id, userId }, include: { category: true } })
    .then(found);
export async function transactions(
  userId: string,
  { from, to, q, categoryId, page }: z.output<typeof input.filters>,
) {
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      categoryId,
      transactionDate: { gte: from, lte: to },
      ...(q
        ? {
            OR: [
              { description: { contains: q, mode: "insensitive" } },
              { category: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: { category: true },
    orderBy: [{ transactionDate: "desc" }, { id: "desc" }],
    skip: (page - 1) * 20,
    take: 21,
  });
  return { items: rows.slice(0, 20), hasMore: page < 10000 && rows.length > 20 };
}
export function createTransaction(
  userId: string,
  data: z.output<typeof input.transaction>,
) {
  return atomic(async (db) => {
    await requireCategory(db, userId, data.categoryId, data.type);
    return db.transaction.create({ data: { ...data, userId } });
  });
}
export function editTransaction(
  userId: string,
  id: string,
  data: z.output<typeof input.transactionEdit>,
) {
  return atomic(async (db) => {
    const row = found(await db.transaction.findUnique({ where: { id, userId } }));
    await requireCategory(
      db,
      userId,
      data.categoryId ?? row.categoryId,
      data.type ?? row.type,
    );
    return db.transaction.update({ where: { id, userId }, data });
  });
}
export const deleteTransaction = (userId: string, id: string) =>
  prisma.transaction.delete({ where: { id, userId }, select: { id: true } });

function period(month: string) {
  const start = new Date(month + "-01");
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { gte: start, lt: end };
}
export async function budgets(userId: string, month: string) {
  const range = period(month);
  const [limits, expenses] = await Promise.all([
    prisma.budget.findMany({
      where: { userId, month: range.gte },
      include: { category: true },
      orderBy: { category: { name: "asc" } },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId", "currency"],
      where: { userId, type: "EXPENSE", transactionDate: range },
      _sum: { amount: true },
    }),
  ]);
  const spentByKey = new Map(
    expenses.map((expense) => [
      expense.categoryId + expense.currency,
      expense._sum.amount,
    ]),
  );
  return limits.map((row) => {
    const spent = spentByKey.get(row.categoryId + row.currency) ?? new Prisma.Decimal(0);
    return {
      ...row,
      spent,
      remaining: row.limit.minus(spent),
      warning: spent.gte(row.limit)
        ? "LIMIT_REACHED"
        : spent.gte(row.limit.times("0.8"))
          ? "APPROACHING"
          : null,
    };
  });
}
export function createBudget(userId: string, data: z.output<typeof input.budget>) {
  return atomic(async (db) => {
    await requireCategory(db, userId, data.categoryId, "EXPENSE");
    return db.budget.create({ data: { ...data, userId } });
  });
}
export function editBudget(
  userId: string,
  id: string,
  data: z.output<typeof input.budgetEdit>,
) {
  return atomic(async (db) => {
    const row = found(await db.budget.findUnique({ where: { id, userId } }));
    await requireCategory(db, userId, data.categoryId ?? row.categoryId, "EXPENSE");
    return db.budget.update({ where: { id, userId }, data });
  });
}
export const deleteBudget = (userId: string, id: string) =>
  prisma.budget.delete({ where: { id, userId }, select: { id: true } });

const history = {
  contributions: { orderBy: [{ contributionDate: "desc" }, { id: "desc" }] },
} satisfies Prisma.SavingsGoalInclude;
export async function savings(userId: string) {
  const goals = await prisma.savingsGoal.findMany({
    where: { userId },
    include: history,
    orderBy: { name: "asc" },
  });
  return goals.map((row) => ({
    ...row,
    saved: row.contributions.reduce(
      (sum, entry) => sum.plus(entry.amount),
      new Prisma.Decimal(0),
    ),
  }));
}
export const createSavings = (userId: string, data: z.output<typeof input.savings>) =>
  prisma.savingsGoal.create({ data: { ...data, userId } });
// Acquire the owner-scoped row lock before reading contribution totals.
async function lockSavingsGoal(db: Tx, userId: string, id: string) {
  const rows = await db.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "SavingsGoal" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
  found(rows[0]);
}
export function editSavings(
  userId: string,
  id: string,
  data: z.output<typeof input.savingsEdit>,
) {
  return prisma.$transaction(async (db) => {
    await lockSavingsGoal(db, userId, id);
    if (data.target) {
      const { _sum } = await db.savingsContribution.aggregate({
        where: { userId, goalId: id },
        _sum: { amount: true },
      });
      if (_sum.amount?.gt(data.target))
        throw new Problem(409, "The target cannot be below recorded contributions.");
    }
    return db.savingsGoal.update({ where: { id, userId }, data });
  });
}
export const deleteSavings = (userId: string, id: string) =>
  prisma.savingsGoal.delete({ where: { id, userId }, select: { id: true } });
export function contribute(
  userId: string,
  goalId: string,
  data: z.output<typeof input.contribution>,
) {
  return prisma.$transaction(async (db) => {
    await lockSavingsGoal(db, userId, goalId);
    const goal = found(
      await db.savingsGoal.findUnique({ where: { id: goalId, userId } }),
    );
    const { _sum } = await db.savingsContribution.aggregate({
      where: { userId, goalId },
      _sum: { amount: true },
    });
    if ((_sum.amount ?? new Prisma.Decimal(0)).plus(data.amount).gt(goal.target))
      throw new Problem(409, "This contribution would exceed your target.");
    return db.savingsContribution.create({ data: { ...data, userId, goalId } });
  });
}
export const subscriptions = (userId: string) =>
  prisma.subscription.findMany({
    where: { userId },
    include: { category: true },
    orderBy: { nextBillingDate: "asc" },
  });
export function createSubscription(
  userId: string,
  data: z.output<typeof input.subscription>,
) {
  return atomic(async (db) => {
    await requireCategory(db, userId, data.categoryId, "EXPENSE");
    return db.subscription.create({
      data: { ...data, userId, billingAnchor: data.nextBillingDate.getUTCDate() },
    });
  });
}
export function editSubscription(
  userId: string,
  id: string,
  data: z.output<typeof input.subscriptionEdit>,
) {
  return atomic(async (db) => {
    const row = found(await db.subscription.findUnique({ where: { id, userId } }));
    await requireCategory(db, userId, data.categoryId ?? row.categoryId, "EXPENSE");
    return db.subscription.update({
      where: { id, userId },
      data: { ...data, billingAnchor: data.nextBillingDate?.getUTCDate() },
    });
  });
}
export const deleteSubscription = (userId: string, id: string) =>
  prisma.subscription.delete({ where: { id, userId }, select: { id: true } });
export function advance(userId: string, id: string, expected: Date) {
  return atomic(async (db) => {
    const row = found(await db.subscription.findUnique({ where: { id, userId } }));
    if (!row.active || +row.nextBillingDate !== +expected)
      throw new Problem(409, "This billing date is no longer current.");
    return db.subscription.update({
      where: { id, userId },
      data: { nextBillingDate: nextBilling(expected, row.frequency, row.billingAnchor) },
    });
  });
}
export async function overview(userId: string, month: string) {
  const range = period(month);
  const [all, monthly] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["currency", "type"],
      where: { userId },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["currency", "type"],
      where: { userId, transactionDate: range },
      _sum: { amount: true },
    }),
  ]);
  const amounts = (items: typeof all, currency: string, type: FinanceType) =>
    items.find((row) => row.currency === currency && row.type === type)?._sum.amount ??
    new Prisma.Decimal(0);
  return [...new Set(all.map((row) => row.currency))].sort().map((currency) => ({
    currency,
    income: amounts(monthly, currency, "INCOME"),
    expenses: amounts(monthly, currency, "EXPENSE"),
    balance: amounts(all, currency, "INCOME").minus(amounts(all, currency, "EXPENSE")),
  }));
}
