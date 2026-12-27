import "server-only";
import { prisma } from "@/lib/prisma";
import { growth } from "@/modules/garden/growth";
import { moods } from "@/validations/journal";
import {
  bucket,
  bucketEnds,
  counts,
  grain,
  labels,
  length,
  shift,
  type CountDay,
  type Range,
} from "./period";

const percent = (part: number, whole: number) =>
  whole ? Math.round((100 * part) / whole) : null;
const sum = (rows: { count: number }[]) => rows.reduce((n, row) => n + row.count, 0);

type GoalGroup = { date: string; duration: number; days: number; goals: number };
// growth() stays the only definition of a stage and of completion.
function summarize(groups: GoalGroup[]) {
  const stages = { Seed: 0, Sprout: 0, Growing: 0, Developing: 0, Blooming: 0 };
  let total = 0,
    completed = 0,
    progress = 0;
  for (const { days, duration, goals } of groups) {
    const { growthStage, status } = growth(days, duration);
    stages[growthStage] += goals;
    total += goals;
    if (status === "COMPLETED") completed += goals;
    progress += goals * Math.min(1, days / duration);
  }
  return { total, completed, average: percent(progress, total), stages };
}
export async function goals(userId: string, range: Range, details = true) {
  const by = grain(range);
  const before = shift(range.from, -1);
  const ends = details ? bucketEnds(range, by) : [range.to];
  const [groups, activity] = await Promise.all([
    // Goals are grouped by duration and credited days at each point in time.
    prisma.$queryRaw<GoalGroup[]>`
      WITH points AS (
        SELECT finish, LAG(finish) OVER (ORDER BY finish) AS previous
        FROM unnest(${[before, ...ends]}::date[]) AS p(finish)
      ), added AS (
        SELECT g.id, g."durationDays" AS duration, g."startDate", p.finish, COUNT(c.id) AS days
        FROM "Goal" g CROSS JOIN points p
        LEFT JOIN "TaskCompletion" c ON c."goalId" = g.id AND c."userId" = g."userId"
          AND c."completionDate" <= p.finish
          AND (p.previous IS NULL OR c."completionDate" > p.previous)
        WHERE g."userId" = ${userId} AND g.status <> 'ARCHIVED'
          AND g."startDate" <= ${range.to}::date
        GROUP BY g.id, p.finish
      ), running AS (
        SELECT duration, "startDate", finish,
          SUM(days) OVER (PARTITION BY id ORDER BY finish)::int AS days
        FROM added
      )
      SELECT finish::text AS date, duration, days, COUNT(*)::int AS goals
      FROM running WHERE "startDate" <= finish GROUP BY finish, duration, days`,
    prisma.$queryRaw<CountDay[]>`
      SELECT c."completionDate"::text AS date, COUNT(*)::int AS count
      FROM "TaskCompletion" c JOIN "Goal" g ON g.id = c."goalId" AND g."userId" = c."userId"
      WHERE c."userId" = ${userId} AND g.status <> 'ARCHIVED'
        AND c."completionDate" BETWEEN ${range.from}::date AND ${range.to}::date
      GROUP BY c."completionDate" ORDER BY c."completionDate"`,
  ]);
  const at = (date: string) => summarize(groups.filter((row) => row.date === date));
  const { stages, ...now } = at(range.to);
  return {
    ...now,
    active: now.total - now.completed,
    rate: percent(now.completed, now.total),
    completedInRange: now.completed - at(before).completed,
    checkIns: sum(activity),
    stages: Object.entries(stages).map(([stage, count]) => ({ stage, count })),
    progress: ends.map((date) => ({
      label: bucket(date, by),
      average: at(date).average,
    })),
    activity: counts(activity, range, by),
  };
}

type HabitTotal = {
  id: string;
  title: string;
  frequency: "DAILY" | "WEEKLY";
  archived: boolean;
  target: number;
  credited: number;
};
type Streak = { id: string; current: number; longest: number };
// Daily habits are measured on the days inside the range. Weekly habits are measured
// on every whole Monday week the range touches, because their target belongs to a week.
// Targets never exceed the days a habit existed, and extra check-ins earn no credit.
function habitTotals(userId: string, range: Range) {
  return prisma.$queryRaw<HabitTotal[]>`
    WITH live AS (
      SELECT *, GREATEST("startDate", ${range.from}::date) AS first,
        LEAST("archivedDate", ${range.to}::date) AS last,
        CASE WHEN frequency = 'DAILY' THEN 7 ELSE "targetPerWeek" END AS quota
      FROM "Habit" WHERE "userId" = ${userId} AND "startDate" <= ${range.to}::date
    ), owned AS (
      SELECT *,
        date_trunc('week', first::timestamp)::date AS first_week,
        date_trunc('week', last::timestamp)::date AS last_week,
        CASE WHEN frequency = 'DAILY' THEN first
          ELSE GREATEST("startDate", date_trunc('week', first::timestamp)::date) END AS opens,
        CASE WHEN frequency = 'DAILY' THEN last
          ELSE LEAST("archivedDate", date_trunc('week', last::timestamp)::date + 6) END AS closes
      FROM live WHERE first <= last
    ), done AS (
      SELECT h.id, date_trunc('week', c."completionDate"::timestamp)::date AS week,
        COUNT(*)::int AS count
      FROM owned h JOIN "HabitCompletion" c ON c."habitId" = h.id AND c."userId" = h."userId"
      WHERE c."completionDate" BETWEEN h.opens AND h.closes
      GROUP BY h.id, 2
    ), weeks AS (
      SELECT h.id, w.week::date AS week,
        LEAST(h.quota, LEAST(w.week::date + 6, h.closes) - GREATEST(w.week::date, h.opens) + 1)
          AS target
      FROM owned h CROSS JOIN LATERAL
        generate_series(h.first_week::timestamp, h.last_week::timestamp, interval '1 week') AS w(week)
    )
    SELECT h.id, h.title, h.frequency,
      (h.archived AND h."archivedDate" <= ${range.to}::date) AS archived,
      SUM(w.target)::int AS target,
      SUM(LEAST(w.target, COALESCE(d.count, 0)))::int AS credited
    FROM owned h JOIN weeks w ON w.id = h.id
    LEFT JOIN done d ON d.id = w.id AND d.week = w.week
    GROUP BY h.id, h.title, h.frequency, h.archived, h."archivedDate"`;
}
// Same rules as scheduleStats(), computed in SQL so no history is loaded. The
// integration tests compare both. Consecutive periods share one run value.
function habitStreaks(userId: string, range: Range) {
  return prisma.$queryRaw<Streak[]>`
    WITH met AS (
      SELECT h.id, CASE WHEN h.frequency = 'DAILY' THEN 1 ELSE 7 END AS step,
        LEAST(h."archivedDate", ${range.to}::date) AS finish,
        CASE WHEN h.frequency = 'DAILY' THEN c."completionDate"
          ELSE date_trunc('week', c."completionDate"::timestamp)::date END AS period
      FROM "Habit" h JOIN "HabitCompletion" c ON c."habitId" = h.id AND c."userId" = h."userId"
      WHERE h."userId" = ${userId} AND c."completionDate"
        BETWEEN h."startDate" AND LEAST(h."archivedDate", ${range.to}::date)
      GROUP BY h.id, period
      HAVING h.frequency = 'DAILY' OR COUNT(*) >= h."targetPerWeek"
    ), numbered AS (
      SELECT *, period - (step * ROW_NUMBER() OVER (PARTITION BY id ORDER BY period))::int AS run
      FROM met
    ), runs AS (
      SELECT id, step, finish, MAX(period) AS last, COUNT(*)::int AS size
      FROM numbered GROUP BY id, step, finish, run
    )
    SELECT id, MAX(size) AS longest, COALESCE(MAX(size) FILTER (WHERE
      CASE WHEN step = 1 THEN finish ELSE date_trunc('week', finish::timestamp)::date END
        - last <= step), 0) AS current
    FROM runs GROUP BY id`;
}
export async function habits(userId: string, range: Range, details = true) {
  const [totals, streaks, days] = await Promise.all([
    habitTotals(userId, range),
    details ? habitStreaks(userId, range) : [],
    prisma.$queryRaw<CountDay[]>`
      SELECT "completionDate"::text AS date, COUNT(*)::int AS count FROM "HabitCompletion"
      WHERE "userId" = ${userId}
        AND "completionDate" BETWEEN ${range.from}::date AND ${range.to}::date
      GROUP BY "completionDate" ORDER BY "completionDate"`,
  ]);
  const byId = new Map(streaks.map((row) => [row.id, row]));
  const target = totals.reduce((n, row) => n + row.target, 0);
  const credited = totals.reduce((n, row) => n + row.credited, 0);
  return {
    checkIns: sum(days),
    target,
    credited,
    rate: percent(credited, target),
    days,
    weekly: counts(days, range, "weekly"),
    monthly: counts(days, range, "monthly"),
    items: totals
      .map((row) => ({
        ...row,
        rate: percent(row.credited, row.target) ?? 0,
        // An archived habit has no running streak.
        current: row.archived ? null : (byId.get(row.id)?.current ?? 0),
        longest: byId.get(row.id)?.longest ?? 0,
      }))
      .sort(
        (a, b) =>
          b.credited / b.target - a.credited / a.target ||
          b.credited - a.credited ||
          a.title.localeCompare(b.title),
      ),
  };
}

export async function journal(userId: string, range: Range) {
  // One row per day and mood, so at most seven rows for each day. No entry text is read.
  const rows = await prisma.$queryRaw<(CountDay & { mood: string })[]>`
    SELECT "entryDate"::text AS date, mood::text, COUNT(*)::int AS count FROM "JournalEntry"
    WHERE "userId" = ${userId}
      AND "entryDate" BETWEEN ${range.from}::date AND ${range.to}::date
    GROUP BY "entryDate", mood ORDER BY "entryDate"`;
  const by = grain(range);
  const total = sum(rows);
  const byMood = moods.map((mood) => {
    const own = rows.filter((row) => row.mood === mood);
    return { mood, count: sum(own), trend: counts(own, range, by) };
  });
  return {
    total,
    daysWritten: new Set(rows.map((row) => row.date)).size,
    perWeek: Math.round((70 * total) / length(range)) / 10,
    frequency: counts(rows, range, by),
    monthly: counts(rows, range, "monthly"),
    distribution: byMood.map(({ mood, count }) => ({
      mood,
      count,
      share: percent(count, total),
    })),
    trends: labels(range, by).map((label, i) => ({
      label,
      moods: Object.fromEntries(byMood.map(({ mood, trend }) => [mood, trend[i].count])),
    })),
  };
}

// Money is summed as numeric in PostgreSQL and leaves it as text, never as a float.
// Every query groups by currency. Amounts in different currencies are never added.
type Cash = { currency: string; income: string; expenses: string; net: string };
async function cashFlow(userId: string, range: Range) {
  const rows = await prisma.$queryRaw<(Cash & { month: string | null })[]>`
    WITH cash AS (
      SELECT to_char("transactionDate", 'YYYY-MM') AS month, currency,
        CASE WHEN type = 'INCOME' THEN amount ELSE 0 END AS income,
        CASE WHEN type = 'EXPENSE' THEN amount ELSE 0 END AS expense
      FROM "Transaction" WHERE "userId" = ${userId}
        AND "transactionDate" BETWEEN ${range.from}::date AND ${range.to}::date
    )
    SELECT month, currency, SUM(income)::text AS income, SUM(expense)::text AS expenses,
      SUM(income - expense)::text AS net
    FROM cash GROUP BY GROUPING SETS ((currency, month), (currency)) ORDER BY currency, month`;
  return {
    summary: rows
      .filter((row) => row.month === null)
      .map(({ currency, income, expenses, net }): Cash => ({
        currency,
        income,
        expenses,
        net,
      })),
    monthly: rows.flatMap(({ month, ...row }) => (month ? [{ month, ...row }] : [])),
  };
}
type Category = { category: string; currency: string; amount: string };
type Budget = {
  id: string;
  month: string;
  category: string;
  currency: string;
  limit: string;
  spent: string;
  used: number;
};
type Savings = {
  id: string;
  name: string;
  currency: string;
  target: string;
  saved: string;
  progress: number;
};
type Recurring = {
  currency: string;
  subscriptions: number;
  weekly: string;
  monthly: string;
  yearly: string;
  perMonth: string;
};
export async function finance(userId: string, range: Range) {
  const [cash, categories, budgets, savings, subscriptions] = await Promise.all([
    cashFlow(userId, range),
    prisma.$queryRaw<Category[]>`
      SELECT c.name AS category, t.currency, SUM(t.amount)::text AS amount
      FROM "Transaction" t
      JOIN "FinanceCategory" c ON c.id = t."categoryId" AND c."userId" = t."userId"
      WHERE t."userId" = ${userId} AND t.type = 'EXPENSE'
        AND t."transactionDate" BETWEEN ${range.from}::date AND ${range.to}::date
      GROUP BY c.id, t.currency ORDER BY t.currency, SUM(t.amount) DESC, c.name`,
    // Limits are monthly, so spending covers each whole month, as on the Finance page.
    prisma.$queryRaw<Budget[]>`
      WITH months AS (
        SELECT date_trunc('month', ${range.from}::timestamp)::date AS first,
          (date_trunc('month', ${range.to}::timestamp) + interval '1 month')::date AS after
      ), spending AS (
        SELECT date_trunc('month', "transactionDate"::timestamp)::date AS month,
          "categoryId", currency, SUM(amount) AS spent
        FROM "Transaction", months
        WHERE "userId" = ${userId} AND type = 'EXPENSE'
          AND "transactionDate" >= first AND "transactionDate" < after
        GROUP BY 1, 2, 3
      )
      SELECT b.id, to_char(b.month, 'YYYY-MM') AS month, c.name AS category, b.currency,
        b."limit"::text, COALESCE(s.spent, 0)::text AS spent,
        ROUND(100 * COALESCE(s.spent, 0) / b."limit", 1)::float8 AS used
      FROM months, "Budget" b
      JOIN "FinanceCategory" c ON c.id = b."categoryId" AND c."userId" = b."userId"
      LEFT JOIN spending s ON s.month = b.month AND s."categoryId" = b."categoryId"
        AND s.currency = b.currency
      WHERE b."userId" = ${userId} AND b.month >= first AND b.month < after
      ORDER BY b.month DESC, b.currency, c.name`,
    prisma.$queryRaw<Savings[]>`
      SELECT g.id, g.name, g.currency, g.target::text,
        COALESCE(SUM(c.amount), 0)::text AS saved,
        ROUND(100 * COALESCE(SUM(c.amount), 0) / g.target, 1)::float8 AS progress
      FROM "SavingsGoal" g
      LEFT JOIN "SavingsContribution" c ON c."userId" = g."userId" AND c."goalId" = g.id
        AND c."contributionDate" <= ${range.to}::date
      WHERE g."userId" = ${userId} GROUP BY g.id ORDER BY g.name, g.id`,
    // A year holds 52 weekly, 12 monthly or 1 yearly charge.
    prisma.$queryRaw<Recurring[]>`
      SELECT currency, COUNT(*)::int AS subscriptions,
        COALESCE(SUM(amount) FILTER (WHERE frequency = 'WEEKLY'), 0)::text AS weekly,
        COALESCE(SUM(amount) FILTER (WHERE frequency = 'MONTHLY'), 0)::text AS monthly,
        COALESCE(SUM(amount) FILTER (WHERE frequency = 'YEARLY'), 0)::text AS yearly,
        ROUND(SUM(amount * CASE frequency WHEN 'WEEKLY' THEN 52 WHEN 'MONTHLY' THEN 12
          ELSE 1 END) / 12, 4)::text AS "perMonth"
      FROM "Subscription" WHERE "userId" = ${userId} AND active
      GROUP BY currency ORDER BY currency`,
  ]);
  return { ...cash, categories, budgets, savings, subscriptions };
}

export async function overview(userId: string, range: Range) {
  const [goal, habit, entries, cash] = await Promise.all([
    goals(userId, range, false),
    habits(userId, range, false),
    journal(userId, range),
    cashFlow(userId, range),
  ]);
  return {
    goals: {
      total: goal.total,
      active: goal.active,
      completed: goal.completed,
      completedInRange: goal.completedInRange,
      average: goal.average,
      checkIns: goal.checkIns,
      stages: goal.stages,
    },
    habits: {
      checkIns: habit.checkIns,
      rate: habit.rate,
      credited: habit.credited,
      target: habit.target,
    },
    journal: { total: entries.total, daysWritten: entries.daysWritten },
    finance: cash.summary,
  };
}
