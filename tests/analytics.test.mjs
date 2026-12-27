import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  bucketEnds,
  counts,
  dates,
  grain,
  resolveRange,
  shift,
} from "../src/modules/analytics/period.ts";
import { scheduleStats } from "../src/modules/habits/metrics.ts";

// 2026-12-21 is a Monday.
test("presets start on Monday, the 1st and 1 January, and end today", () => {
  const today = "2026-12-23";
  const from = (period, day = today) => resolveRange(period, day).from;
  assert.equal(from("week"), "2026-12-21");
  assert.equal(from("week", "2026-12-21"), "2026-12-21");
  assert.equal(from("week", "2027-01-03"), "2026-12-28");
  assert.equal(from("month"), "2026-12-01");
  assert.equal(from("year"), "2026-01-01");
  assert.equal(resolveRange("year", today).to, today);
});

test("custom ranges need ordered dates up to today and at most 366 days", () => {
  const custom = (from, to) => resolveRange("custom", "2026-12-23", from, to);
  assert.deepEqual(custom("2026-12-23", "2026-12-23"), {
    from: "2026-12-23",
    to: "2026-12-23",
    today: "2026-12-23",
  });
  assert.equal(custom("2026-12-22", "2026-12-21"), null);
  assert.equal(custom("2026-12-01", "2026-12-24"), null);
  assert.equal(custom("2026-12-01"), null);
  assert.ok(custom("2023-12-31", "2024-12-30"));
  assert.equal(custom("2023-12-30", "2024-12-30"), null);
});

test("buckets cover every day once and finish at the end of the range", () => {
  const range = { from: "2026-11-27", to: "2026-12-23", today: "2026-12-23" };
  assert.equal(grain(range), "daily");
  assert.equal(grain({ ...range, from: "2026-10-01" }), "weekly");
  assert.equal(grain({ ...range, from: "2026-01-01" }), "monthly");
  assert.deepEqual(bucketEnds(range, "monthly"), ["2026-11-30", "2026-12-23"]);
  assert.equal(bucketEnds(range, "weekly").at(0), "2026-11-29");
  const daily = dates(range).map((date) => ({ date, count: 1 }));
  assert.deepEqual(counts(daily, range, "monthly"), [
    { label: "2026-11", count: 4 },
    { label: "2026-12", count: 23 },
  ]);
  const outside = [{ date: "2026-11-26", count: 9 }];
  assert.ok(counts(outside, range, "daily").every((row) => row.count === 0));
});

const base = process.env.AUTH_URL;
const live = { skip: !process.env.BLOOM_TEST };
const password = randomUUID();
let db;
test.before(async () => {
  if (live.skip) return;
  const url = process.env.DATABASE_URL;
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.ok(new URL(url).pathname.endsWith("_test"));
  db = new pg.Client({ connectionString: url });
  await db.connect();
});
test.after(() => db?.end());

async function insert(table, row) {
  const keys = Object.keys(row);
  const names = keys.map((key) => `"${key}"`).join(",");
  const slots = keys.map((_, i) => "$" + (i + 1)).join(",");
  await db.query(
    `INSERT INTO "${table}" (${names}) VALUES (${slots})`,
    Object.values(row),
  );
  return row.id;
}
async function account(timezone = "UTC") {
  const jar = new Map();
  async function send(path, options = {}) {
    const response = await fetch(base + "/api/" + path, {
      redirect: "manual",
      ...options,
      headers: {
        cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
        ...options.headers,
      },
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [k, v] = cookie.split(";")[0].split("=");
      jar.set(k, v);
    }
    return response;
  }
  const email = randomUUID() + "@example.com";
  const registered = await send("auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Analyst", email, password, timezone }),
  });
  assert.equal(registered.status, 201);
  const { id } = (await registered.json()).data;
  const { csrfToken } = await (await send("auth/csrf")).json();
  await send("auth/callback/credentials", {
    method: "POST",
    headers: { "X-Auth-Return-Redirect": "1" },
    body: new URLSearchParams({ csrfToken, email, password }),
  });
  async function view(section, from, to) {
    const query = from ? `?period=custom&from=${from}&to=${to}` : "";
    const response = await send("analytics/" + section + query);
    assert.equal(response.status, 200, section);
    return (await response.json()).data.data;
  }
  const own = (table, row) =>
    insert(table, { id: randomUUID(), userId: id, updatedAt: new Date(), ...row });
  const plain = (table, row) => insert(table, { id: randomUUID(), userId: id, ...row });
  return {
    id,
    send,
    view,
    plain,
    async goal(durationDays, startDate, days, status = "ACTIVE") {
      const goalId = await own("Goal", {
        title: "Goal",
        durationDays,
        startDate,
        status,
      });
      for (const completionDate of days)
        await plain("TaskCompletion", { goalId, completionDate, progressAdded: 1 });
      return goalId;
    },
    async habit(frequency, targetPerWeek, startDate, days, archivedDate = null) {
      const habitId = await own("Habit", {
        title: randomUUID(),
        category: "Personal",
        frequency,
        targetPerWeek,
        startDate,
        archived: !!archivedDate,
        archivedDate,
      });
      for (const completionDate of days)
        await plain("HabitCompletion", { habitId, completionDate });
      return habitId;
    },
    entry: (entryDate, mood) =>
      own("JournalEntry", { title: "Private title", content: "Secret", mood, entryDate }),
    category: (type, name) =>
      plain("FinanceCategory", { type, name, normalizedName: name.toLowerCase() }),
    pay: (type, categoryId, amount, currency, transactionDate) =>
      own("Transaction", {
        type,
        categoryId,
        amount,
        currency,
        transactionDate,
        description: "Test",
      }),
  };
}

test("access, filters and empty datasets", live, async () => {
  const sections = ["overview", "goals", "habits", "journal", "finance"];
  const user = await account("Pacific/Kiritimati");
  for (const section of sections) {
    const denied = await fetch(base + "/api/analytics/" + section);
    assert.equal(denied.status, 401);
    for (const query of [
      "period=decade",
      "period=custom",
      "period=custom&from=2025-02-01&to=2025-01-01",
      "period=custom&from=2025-02-30&to=2025-03-01",
      "period=custom&from=2020-01-01&to=2025-01-01",
      "period=custom&from=2025-01-01&to=2999-01-01",
    ]) {
      const response = await user.send(`analytics/${section}?${query}`);
      assert.equal(response.status, 400, query);
    }
  }
  // Presets end on the account's local date, not the server's.
  const local = () =>
    new Date().toLocaleDateString("sv-SE", { timeZone: "Pacific/Kiritimati" });
  const before = local();
  const response = await user.send("analytics/goals?period=week");
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  const { range } = (await response.json()).data;
  assert.ok([before, local()].includes(range.to));
  assert.equal(new Date(range.from).getUTCDay(), 1);

  const goals = await user.view("goals");
  assert.deepEqual(
    [goals.total, goals.completed, goals.average, goals.rate, goals.checkIns],
    [0, 0, null, null, 0],
  );
  const habits = await user.view("habits");
  assert.deepEqual([habits.rate, habits.target, habits.items], [null, 0, []]);
  const journal = await user.view("journal");
  assert.equal(journal.total, 0);
  assert.ok(journal.distribution.every((row) => row.count === 0 && row.share === null));
  const finance = await user.view("finance");
  assert.ok(Object.values(finance).every((rows) => rows.length === 0));
  const overview = await user.view("overview");
  assert.equal(overview.goals.average, null);
  assert.equal(overview.habits.rate, null);
  assert.deepEqual(overview.finance, []);
});

test("goal totals, progress over time and stages at the range end", live, async () => {
  const user = await account();
  await user.goal(2, "2025-01-01", ["2025-01-05", "2025-01-10"], "COMPLETED");
  await user.goal(10, "2025-01-01", ["2025-01-09", "2025-01-10", "2025-01-11"]);
  await user.goal(5, "2025-01-12", []);
  await user.goal(1, "2025-01-01", ["2025-01-10"], "ARCHIVED");
  const all = await user.view("goals", "2025-01-10", "2025-01-12");
  assert.deepEqual(
    [all.total, all.active, all.completed, all.completedInRange, all.rate, all.checkIns],
    [3, 2, 1, 1, 33, 3],
  );
  assert.equal(all.average, 43); // (100% + 30% + 0%) / 3
  assert.deepEqual(all.progress, [
    { label: "2025-01-10", average: 60 },
    { label: "2025-01-11", average: 65 },
    { label: "2025-01-12", average: 43 },
  ]);
  const stages = Object.fromEntries(all.stages.map((row) => [row.stage, row.count]));
  assert.deepEqual(stages, {
    Seed: 1,
    Sprout: 0,
    Growing: 1,
    Developing: 0,
    Blooming: 1,
  });
  // A later check-in and a later goal do not leak into an earlier range.
  const early = await user.view("goals", "2025-01-06", "2025-01-09");
  assert.deepEqual([early.total, early.completed, early.average], [2, 0, 30]);
  const done = await user.view("goals", "2025-01-11", "2025-01-12");
  assert.deepEqual([done.completed, done.completedInRange], [1, 0]);
  const overview = await user.view("overview", "2025-01-10", "2025-01-12");
  for (const key of ["total", "completed", "completedInRange", "average", "checkIns"])
    assert.equal(overview.goals[key], all[key], key);
});

test("habit rates respect schedules, partial weeks and archiving", live, async () => {
  const user = await account();
  // 2025-01-06 is a Monday.
  const daily = await user.habit("DAILY", 7, "2025-01-08", ["2025-01-08", "2025-01-10"]);
  const weekly = await user.habit("WEEKLY", 3, "2025-01-01", [
    "2025-01-06",
    "2025-01-07",
    "2025-01-08",
    "2025-01-17",
    "2025-01-18",
    "2025-01-19",
  ]);
  const archived = await user.habit(
    "DAILY",
    7,
    "2025-01-06",
    ["2025-01-06", "2025-01-07"],
    "2025-01-07",
  );
  const find = (data, id) => data.items.find((row) => row.id === id);
  const week = await user.view("habits", "2025-01-06", "2025-01-12");
  assert.deepEqual(
    [find(week, daily).credited, find(week, daily).target, find(week, daily).rate],
    [2, 5, 40],
  );
  assert.equal(find(week, weekly).rate, 100);
  assert.deepEqual(
    [
      find(week, archived).target,
      find(week, archived).rate,
      find(week, archived).current,
    ],
    [2, 100, null],
  );
  assert.deepEqual(
    [week.credited, week.target, week.rate, week.checkIns],
    [7, 10, 70, 7],
  );
  assert.equal(week.items.at(-1).id, daily);
  // Seven days across two weeks: the target stays three for each week, both met.
  const across = await user.view("habits", "2025-01-09", "2025-01-15");
  assert.deepEqual([find(across, weekly).credited, find(across, weekly).target], [6, 6]);
  assert.equal(across.checkIns, 1);
  assert.equal(find(across, archived), undefined);
  // Before it was archived, the habit still had a running streak.
  const then = await user.view("habits", "2025-01-06", "2025-01-06");
  assert.deepEqual(
    [find(then, archived).archived, find(then, archived).current],
    [false, 1],
  );
  // A weekly habit that began on Saturday can only ask for two days that week.
  const late = await user.habit("WEEKLY", 5, "2025-01-11", ["2025-01-11", "2025-01-12"]);
  const first = await user.view("habits", "2025-01-06", "2025-01-12");
  assert.deepEqual([find(first, late).target, find(first, late).rate], [2, 100]);
});

test("SQL streaks match the habit page calculation", live, async () => {
  const user = await account();
  const start = "2025-01-01";
  const expected = new Map();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 12; i++) {
    const weekly = i % 2 === 1;
    const target = weekly ? 1 + (i % 4) : 7;
    const days = Array.from({ length: 60 }, (_, day) => shift(start, day)).filter(
      () => random() < 0.45 + i / 25,
    );
    const id = await user.habit(weekly ? "WEEKLY" : "DAILY", target, start, days);
    expected.set(id, { weekly, target, days });
  }
  for (const to of ["2025-02-05", "2025-02-09", "2025-02-10", "2025-03-01"]) {
    const { items } = await user.view("habits", start, to);
    assert.equal(items.length, expected.size);
    for (const { id, current, longest } of items) {
      const { weekly, target, days } = expected.get(id);
      const stats = scheduleStats(
        {
          frequency: weekly ? "WEEKLY" : "DAILY",
          targetPerWeek: target,
          startDate: new Date(start),
        },
        days.map((day) => new Date(day)),
        new Date(to),
      );
      assert.deepEqual(
        { current, longest },
        {
          current: stats.current,
          longest: stats.longest,
        },
      );
    }
  }
});

test("journal frequency, months and moods", live, async () => {
  const user = await account();
  for (const [date, mood] of [
    ["2024-12-31", "Sad"],
    ["2025-01-01", "Happy"],
    ["2025-01-01", "Calm"],
    ["2025-01-31", "Happy"],
    ["2025-02-01", "Stressed"],
  ])
    await user.entry(date, mood);
  const data = await user.view("journal", "2025-01-01", "2025-02-01");
  assert.deepEqual([data.total, data.daysWritten, data.perWeek], [4, 3, 0.9]);
  assert.deepEqual(data.monthly, [
    { label: "2025-01", count: 3 },
    { label: "2025-02", count: 1 },
  ]);
  const moods = Object.fromEntries(data.distribution.map((row) => [row.mood, row]));
  assert.deepEqual(moods.Happy, { mood: "Happy", count: 2, share: 50 });
  assert.equal(moods.Sad.count, 0);
  const january = await user.view("journal", "2025-01-01", "2025-01-31");
  assert.equal(january.total, 3);
  assert.equal(january.trends.length, 31);
  assert.equal(january.trends[0].moods.Happy, 1);
  assert.equal(january.trends[0].moods.Calm, 1);
  assert.ok(!JSON.stringify(data).includes("Secret"));
});

test("money stays exact and currencies stay apart", live, async () => {
  const user = await account();
  const food = await user.category("EXPENSE", "Food");
  const home = await user.category("EXPENSE", "Home");
  const salary = await user.category("INCOME", "Salary");
  await user.pay("INCOME", salary, "99999999999999.9999", "USD", "2025-01-31");
  await user.pay("EXPENSE", food, "0.1", "USD", "2025-01-10");
  await user.pay("EXPENSE", food, "0.2", "USD", "2025-02-01");
  await user.pay("EXPENSE", food, "50", "EUR", "2025-01-10");
  await user.pay("EXPENSE", home, "7", "EUR", "2024-12-31");
  for (const [currency, limit] of [
    ["USD", "0.4"],
    ["EUR", "40"],
  ])
    await user.plain("Budget", {
      categoryId: food,
      currency,
      limit,
      month: "2025-01-01",
    });
  const goalId = await user.plain("SavingsGoal", {
    name: "Trip",
    target: "300",
    currency: "EUR",
  });
  for (const [amount, contributionDate] of [
    ["100", "2025-01-15"],
    ["50", "2025-03-01"],
  ])
    await user.plain("SavingsContribution", { goalId, amount, contributionDate });
  for (const [amount, currency, frequency, active] of [
    ["3", "USD", "WEEKLY", true],
    ["10", "USD", "MONTHLY", true],
    ["120", "USD", "YEARLY", true],
    ["999", "USD", "MONTHLY", false],
    ["8", "EUR", "MONTHLY", true],
  ])
    await user.plain("Subscription", {
      name: "Service",
      amount,
      currency,
      frequency,
      active,
      categoryId: food,
      nextBillingDate: "2025-01-01",
      billingAnchor: 1,
    });

  const data = await user.view("finance", "2025-01-01", "2025-02-01");
  assert.deepEqual(data.summary, [
    { currency: "EUR", income: "0", expenses: "50.0000", net: "-50.0000" },
    {
      currency: "USD",
      income: "99999999999999.9999",
      expenses: "0.3000",
      net: "99999999999999.6999",
    },
  ]);
  assert.deepEqual(
    data.monthly.map((row) => [row.currency, row.month, row.expenses]),
    [
      ["EUR", "2025-01", "50.0000"],
      ["USD", "2025-01", "0.1000"],
      ["USD", "2025-02", "0.2000"],
    ],
  );
  assert.deepEqual(data.categories, [
    { category: "Food", currency: "EUR", amount: "50.0000" },
    { category: "Food", currency: "USD", amount: "0.3000" },
  ]);
  assert.deepEqual(
    data.budgets.map((row) => [row.currency, row.used]),
    [
      ["EUR", 125],
      ["USD", 25],
    ],
  );
  assert.deepEqual([data.savings[0].saved, data.savings[0].progress], ["100.0000", 33.3]);
  assert.deepEqual(
    data.subscriptions.map((row) => [row.currency, row.subscriptions, row.perMonth]),
    [
      ["EUR", 1, "8.0000"],
      ["USD", 3, "33.0000"], // (3 × 52 + 10 × 12 + 120) / 12
    ],
  );
  // A partial range filters transactions, but a budget still covers its whole month.
  const day = await user.view("finance", "2025-01-20", "2025-01-20");
  assert.deepEqual(day.summary, []);
  assert.equal(day.budgets[0].used, 125);
  const overview = await user.view("overview", "2025-01-01", "2025-02-01");
  assert.deepEqual(overview.finance, data.summary);
});

test("one account never sees another account's records", live, async () => {
  const [owner, other] = [await account(), await account()];
  await owner.goal(1, "2025-01-01", ["2025-01-02"], "COMPLETED");
  await owner.habit("DAILY", 7, "2025-01-01", ["2025-01-02"]);
  await owner.entry("2025-01-02", "Happy");
  const food = await owner.category("EXPENSE", "Food");
  await owner.pay("EXPENSE", food, "5", "USD", "2025-01-02");
  await owner.plain("Budget", {
    categoryId: food,
    currency: "USD",
    limit: "9",
    month: "2025-01-01",
  });
  const range = ["2025-01-01", "2025-01-31"];
  for (const [user, size] of [
    [owner, 1],
    [other, 0],
  ]) {
    const overview = await user.view("overview", ...range);
    assert.equal(overview.goals.total, size);
    assert.equal(overview.habits.checkIns, size);
    assert.equal(overview.journal.total, size);
    assert.equal(overview.finance.length, size);
    assert.equal((await user.view("goals", ...range)).checkIns, size);
    assert.equal((await user.view("habits", ...range)).items.length, size);
    assert.equal((await user.view("journal", ...range)).total, size);
    const finance = await user.view("finance", ...range);
    assert.equal(finance.budgets.length, size);
    assert.equal(finance.categories.length, size);
  }
  // A forged owner parameter is ignored.
  const forged = await other.send("analytics/goals?period=year&userId=" + owner.id);
  assert.equal((await forged.json()).data.data.total, 0);
});
