import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
const base = process.env.AUTH_URL;
const url = process.env.DATABASE_URL;

function client() {
  const jar = new Map();
  async function send(path, method = "GET", payload) {
    const form = payload instanceof URLSearchParams;
    const response = await fetch(base + "/api/" + path, {
      method,
      headers: {
        cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
        ...(form
          ? { "X-Auth-Return-Redirect": "1" }
          : { "Content-Type": "application/json" }),
      },
      body: form ? payload : JSON.stringify(payload),
      redirect: "manual",
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [k, v] = cookie.split(";")[0].split("=");
      jar.set(k, v);
    }
    return response;
  }
  async function api(...args) {
    const response = await send(...args);
    assert.ok(response.ok, args[0] + " " + response.status);
    return (await response.json()).data;
  }
  async function session(path, fields = {}) {
    const { csrfToken } = await (await send("auth/csrf")).json();
    return send("auth/" + path, "POST", new URLSearchParams({ csrfToken, ...fields }));
  }
  return { send, api, session };
}

test(
  "Auth.js, ownership, progress, concurrent watering, rollback and history",
  { skip: !process.env.BLOOM_TEST },
  async (t) => {
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.ok(new URL(url).pathname.endsWith("_test"));
    const db = new pg.Client({ connectionString: url });
    await db.connect();
    t.after(() => db.end());
    const a = client(),
      b = client();
    const denied = await a.send("garden");
    assert.equal(denied.status, 401);
    for (const { headers } of [denied, await fetch(base + "/login")]) {
      assert.equal(headers.get("content-security-policy"), "frame-ancestors 'none'");
      assert.equal(headers.get("x-frame-options"), "DENY");
      assert.equal(headers.get("x-content-type-options"), "nosniff");
      assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    }
    for (const user of [a, b]) {
      const credentials = {
        email: randomUUID() + "@example.com",
        password: randomUUID(),
      };
      const profile = await user.api("auth/register", "POST", {
        ...credentials,
        name: "Test",
      });
      assert.ok(!("passwordHash" in profile));
      await user.session("callback/credentials", {
        ...credentials,
        password: randomUUID(),
      });
      assert.equal((await user.send("auth/me")).status, 401);
      await user.session("callback/credentials", credentials);
      assert.equal((await user.api("auth/me")).id, profile.id);
    }
    const fields = { title: "Learn backend", durationDays: 10 };
    for (const invalid of [
      { ...fields, durationDays: 0 },
      { ...fields, durationDays: 1.5 },
      { ...fields, currentValue: 9 },
    ]) {
      assert.equal((await a.send("goals", "POST", invalid)).status, 400);
    }
    const goal = await a.api("goals", "POST", fields);
    const path = "goals/" + goal.id;
    const plant = "garden/plants/" + goal.plant.id;
    const water = plant + "/water";
    assert.equal(goal.plant.goalId, goal.id);
    assert.equal(goal.completedDays, 0);
    assert.equal(goal.plant.growthStage, "Seed");
    assert.equal((await a.api(plant)).goalId, goal.id);
    assert.equal((await a.api(path, "PATCH", { title: "Study" })).title, "Study");
    assert.equal((await a.api("goals")).length, 1);
    assert.equal((await b.api("goals")).length, 0);
    const milestone = await a.api(path + "/milestones", "POST", {
      title: "Day one",
      targetValue: 1,
    });
    await a.api("milestones/" + milestone.id, "PATCH", { title: "Started" });
    const taskData = {
      goalId: goal.id,
      title: "Practice",
      scheduledDate: new Date().toISOString().slice(0, 10),
    };
    const task = await a.api("tasks", "POST", taskData);
    await a.api("tasks/" + task.id, "PATCH", { description: "First lesson" });
    assert.equal((await a.api("tasks/today")).length, 1);
    const complete = "tasks/" + task.id + "/complete";
    for (const [url, method, data] of [
      [path, "GET"],
      [path, "DELETE"],
      [plant, "GET"],
      [water, "POST"],
      [complete, "POST"],
      ["tasks", "POST", taskData],
      ["milestones/" + milestone.id, "PATCH", { title: "Other" }],
    ]) {
      assert.equal((await b.send(url, method, data)).status, 404);
    }
    const second = await a.api("goals", "POST", { title: "Second", durationDays: 1 });
    const future = await a.api("tasks", "POST", {
      ...taskData,
      scheduledDate: "2099-01-01",
    });
    assert.equal((await a.send("tasks/" + future.id + "/complete", "POST")).status, 409);
    assert.equal(
      (await a.send(water, "POST", { completionDate: "2099-01-01" })).status,
      400,
    );
    const results = await Promise.all([
      a.send(water, "POST"),
      a.send(water, "POST"),
      a.send(complete, "POST"),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
    const state = await a.api(path);
    assert.equal(state.completedDays, 1);
    assert.equal(state.canComplete, false);
    assert.equal(state.plant.growthStage, "Sprout");
    assert.equal(state.milestones[0].completed, true);
    assert.equal((await a.send(complete, "POST")).status, 409);
    assert.equal((await a.send(water, "POST")).status, 409);
    assert.equal((await a.api("goals/" + second.id)).completedDays, 0);
    const events = await db.query('SELECT * FROM "WateringEvent" WHERE "plantId"=$1', [
      goal.plant.id,
    ]);
    assert.equal(events.rowCount, 1);
    assert.equal(events.rows[0].daysAfter, 1);
    const other = "garden/plants/" + second.plant.id + "/water";
    assert.match(second.plant.id, /^[a-z0-9]+$/);
    const constraint = "fail_" + second.plant.id;
    await db.query(
      `ALTER TABLE "WateringEvent" ADD CONSTRAINT ${constraint} CHECK ("plantId" <> '${second.plant.id}') NOT VALID`,
    );
    try {
      assert.equal((await a.send(other, "POST")).status, 500);
      const rollback = await a.api("goals/" + second.id);
      assert.equal(rollback.completedDays, 0);
      assert.equal(rollback.plant.growthStage, "Seed");
    } finally {
      await db.query(`ALTER TABLE "WateringEvent" DROP CONSTRAINT ${constraint}`);
    }
    const finished = await a.api(other, "POST");
    assert.equal(finished.goal.status, "COMPLETED");
    assert.equal(finished.plant.growthStage, "Blooming");
    assert.equal(
      (await a.api("garden")).goals.find((g) => g.id === goal.id).completedDays,
      1,
    );
    await a.api(path, "DELETE");
    assert.equal((await a.send(path)).status, 404);
    assert.equal(
      (await db.query('SELECT id FROM "TaskCompletion" WHERE "goalId"=$1', [goal.id]))
        .rowCount,
      1,
    );
    await a.session("signout");
    assert.equal((await a.send("auth/me")).status, 401);
  },
);

const day = 86400000;
const stamp = (offset = 0) =>
  new Date(Date.now() + offset * day).toISOString().slice(0, 10);
const weekStart = (offset = 0) => {
  const now = new Date(stamp() + "T00:00:00Z");
  const sinceMonday = (now.getUTCDay() + 6) % 7;
  return stamp(offset - sinceMonday);
};

test(
  "Habits: CRUD, schedules, duplicates, streaks, history, ownership and goal rules",
  { skip: !process.env.BLOOM_TEST },
  async (t) => {
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.ok(new URL(url).pathname.endsWith("_test"));
    const db = new pg.Client({ connectionString: url });
    await db.connect();
    t.after(() => db.end());
    const [a, b] = [client(), client()];
    for (const user of [a, b]) {
      const credentials = {
        email: randomUUID() + "@example.com",
        password: randomUUID(),
      };
      await user.api("auth/register", "POST", { ...credentials, name: "Habit tester" });
      await user.session("callback/credentials", credentials);
    }
    assert.equal((await client().send("habits")).status, 401);
    assert.equal((await client().send("habits/overview")).status, 401);

    // Validation
    const base1 = {
      title: "Read for 20 minutes",
      frequency: "DAILY",
      startDate: stamp(),
    };
    for (const invalid of [
      {},
      { ...base1, title: "   " },
      { ...base1, frequency: "MONTHLY" },
      { ...base1, startDate: "tomorrow" },
      { ...base1, reminderTime: "25:00" },
      { ...base1, targetPerWeek: 3 },
      { ...base1, frequency: "WEEKLY" },
      { ...base1, frequency: "WEEKLY", targetPerWeek: 8 },
      { ...base1, frequency: "WEEKLY", targetPerWeek: 0 },
      { ...base1, frequency: "WEEKLY", targetPerWeek: 2.5 },
      { ...base1, userId: "someone-else" },
      { ...base1, goalId: "not a valid id" },
    ]) {
      assert.equal(
        (await a.send("habits", "POST", invalid)).status,
        400,
        JSON.stringify(invalid),
      );
    }
    assert.equal((await a.send("habits?archived=maybe")).status, 400);

    // CRUD
    const read = await a.api("habits", "POST", {
      ...base1,
      description: "Before bed",
      category: "Learning",
      reminderTime: "21:30",
    });
    assert.equal(read.frequency, "DAILY");
    assert.equal(read.targetPerWeek, 7);
    assert.equal(read.reminderTime, "21:30");
    assert.equal(read.doneToday, false);
    assert.equal(read.canComplete, true);
    const exercise = await a.api("habits", "POST", {
      title: "Exercise",
      frequency: "WEEKLY",
      targetPerWeek: 3,
      startDate: stamp(),
    });
    assert.equal(exercise.category, "Personal");
    assert.equal((await a.api("habits")).length, 2);
    assert.equal((await b.api("habits")).length, 0);
    assert.equal((await a.api("habits/" + read.id)).title, read.title);
    const edited = await a.api("habits/" + read.id, "PATCH", { title: "Read daily" });
    assert.equal(edited.title, "Read daily");
    assert.equal(edited.reminderTime, "21:30");
    assert.equal((await a.send("habits/" + read.id, "PATCH", {})).status, 400);
    assert.equal(
      (await a.send("habits/" + read.id, "PATCH", { frequency: "WEEKLY" })).status,
      400,
      "switching to weekly needs a target",
    );
    const switched = await a.api("habits/" + exercise.id, "PATCH", {
      frequency: "DAILY",
    });
    assert.equal(switched.targetPerWeek, 7);
    const back = await a.api("habits/" + exercise.id, "PATCH", {
      frequency: "WEEKLY",
      targetPerWeek: 4,
    });
    assert.equal(back.targetPerWeek, 4);

    // Ownership: every route answers 404 for another account.
    for (const [path, method, data] of [
      ["habits/" + read.id, "GET"],
      ["habits/" + read.id, "PATCH", { title: "Hijacked" }],
      ["habits/" + read.id, "DELETE"],
      ["habits/" + read.id + "/complete", "POST"],
      ["habits/" + read.id + "/history", "GET"],
    ]) {
      assert.equal((await b.send(path, method, data)).status, 404, method + " " + path);
    }
    assert.equal((await a.api("habits/" + read.id)).title, "Read daily");

    // Completion, duplicate prevention and request shape
    assert.equal(
      (
        await a.send("habits/" + read.id + "/complete", "POST", {
          completionDate: "2020-01-01",
        })
      ).status,
      400,
      "clients cannot choose the date",
    );
    const results = await Promise.all([
      a.send("habits/" + read.id + "/complete", "POST"),
      a.send("habits/" + read.id + "/complete", "POST"),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await a.send("habits/" + read.id + "/complete", "POST")).status, 409);
    const done = await a.api("habits/" + read.id);
    assert.deepEqual(
      [done.doneToday, done.canComplete, done.current, done.longest],
      [true, false, 1, 1],
    );
    assert.deepEqual(await a.api("habits/" + read.id + "/history"), [stamp()]);
    assert.equal(
      (await db.query('SELECT 1 FROM "HabitCompletion" WHERE "habitId"=$1', [read.id]))
        .rowCount,
      1,
    );
    assert.equal((await b.api("habits/overview")).items.length, 0);

    // Weekly habits stop at their target
    const once = await a.api("habits", "POST", {
      title: "Long walk",
      frequency: "WEEKLY",
      targetPerWeek: 1,
      startDate: stamp(),
    });
    assert.equal(
      (await a.api("habits/" + once.id + "/complete", "POST")).habit.weekCount,
      1,
    );
    const reached = await a.api("habits/" + once.id);
    assert.deepEqual([reached.canComplete, reached.weeklyRate], [false, 100]);
    assert.equal((await a.send("habits/" + once.id + "/complete", "POST")).status, 409);

    // A habit that starts later cannot be completed early
    const later = await a.api("habits", "POST", {
      ...base1,
      title: "Later",
      startDate: stamp(3),
    });
    assert.equal(later.started, false);
    assert.equal((await a.send("habits/" + later.id + "/complete", "POST")).status, 409);

    // Daily streaks use saved history; a missed day keeps the longest run.
    const run = await a.api("habits", "POST", {
      ...base1,
      title: "Practice coding",
      startDate: stamp(-6),
    });
    async function seed(habitId, days) {
      for (const offset of days)
        await db.query(
          'INSERT INTO "HabitCompletion"(id,"habitId","userId","completionDate") SELECT $1,$2,"userId",$3 FROM "Habit" WHERE id=$2',
          [randomUUID(), habitId, stamp(offset)],
        );
    }
    await seed(run.id, [-6, -5, -4, -3, -1]);
    const before = await a.api("habits/" + run.id);
    assert.deepEqual([before.current, before.longest, before.doneToday], [1, 4, false]);
    const after = (await a.api("habits/" + run.id + "/complete", "POST")).habit;
    assert.deepEqual([after.current, after.longest, after.doneToday], [2, 4, true]);
    assert.deepEqual(
      await a.api("habits/" + run.id + "/history"),
      [-6, -5, -4, -3, -1, 0].map(stamp),
    );
    assert.equal(
      (await a.send("habits/" + run.id, "PATCH", { startDate: stamp(-1) })).status,
      400,
      "start date cannot hide recorded check-ins",
    );

    // Weekly streaks count consecutive weeks that met the target.
    const lift = await a.api("habits", "POST", {
      title: "Lift",
      frequency: "WEEKLY",
      targetPerWeek: 2,
      startDate: weekStart(-21),
    });
    await seed(lift.id, [-21, -20, -14, -13, -7]);
    const weeks = await a.api("habits/" + lift.id);
    assert.deepEqual([weeks.current, weeks.longest, weeks.weekCount], [0, 2, 0]);
    const lifted = (await a.api("habits/" + lift.id + "/complete", "POST")).habit;
    assert.deepEqual([lifted.longest, lifted.weekCount, lifted.weekTarget], [2, 1, 2]);
    assert.equal((await a.api("habits/" + lift.id + "/history")).length, 6);

    // Overview combines the real data
    const overview = await a.api("habits/overview");
    assert.equal(overview.today, stamp());
    assert.equal(overview.days.length, 7);
    assert.equal(overview.days[0].day, weekStart());
    assert.equal(overview.items.length, 6);
    assert.ok(overview.done >= 4 && overview.done <= overview.due);
    assert.ok(overview.rate >= 0 && overview.rate <= 100);
    assert.equal(
      overview.days.find((d) => d.day === stamp()).count,
      overview.items.filter((h) => h.doneToday).length,
    );

    // Goals: habits never water unrelated goals, and links are validated.
    const goal = await a.api("goals", "POST", {
      title: "Learn backend",
      durationDays: 10,
    });
    const other = await a.api("goals", "POST", { title: "Other", durationDays: 10 });
    const foreign = await b.api("goals", "POST", { title: "Private", durationDays: 5 });
    assert.equal(
      (await a.send("habits", "POST", { ...base1, goalId: foreign.id })).status,
      404,
      "cannot link another user's goal",
    );
    const free = await a.api("habits", "POST", { ...base1, title: "Independent" });
    const none = await a.api("habits/" + free.id + "/complete", "POST");
    assert.equal(none.plant, null);
    const linked = await a.api("habits", "POST", {
      ...base1,
      title: "Linked one",
      goalId: goal.id,
    });
    const twin = await a.api("habits", "POST", {
      ...base1,
      title: "Linked two",
      goalId: goal.id,
    });
    assert.equal(
      (await a.send("habits/" + linked.id, "PATCH", { goalId: foreign.id })).status,
      404,
    );
    const water = await a.api("habits/" + linked.id + "/complete", "POST");
    assert.equal(water.plant.id, goal.plant.id);
    const second = await a.api("habits/" + twin.id + "/complete", "POST");
    assert.equal(second.plant, null, "only the first linked check-in waters the goal");
    assert.equal(second.habit.doneToday, true);
    assert.equal((await a.api("goals/" + goal.id)).completedDays, 1);
    assert.equal((await a.api("goals/" + other.id)).completedDays, 0);
    assert.equal(
      (await db.query('SELECT 1 FROM "TaskCompletion" WHERE "goalId"=$1', [goal.id]))
        .rowCount,
      1,
    );

    // Concurrent linked habits credit the goal day exactly once.
    const race = await a.api("goals", "POST", { title: "Race", durationDays: 10 });
    const pair = [];
    for (const n of [1, 2])
      pair.push(
        await a.api("habits", "POST", { ...base1, title: "Race " + n, goalId: race.id }),
      );
    const raced = await Promise.all(
      pair.map((h) => a.send("habits/" + h.id + "/complete", "POST")),
    );
    assert.deepEqual(
      raced.map((r) => r.status),
      [200, 200],
    );
    assert.equal((await a.api("goals/" + race.id)).completedDays, 1);
    for (const h of pair) assert.equal((await a.api("habits/" + h.id)).doneToday, true);

    // A failed goal credit rolls the habit check-in back with it.
    const fail = await a.api("goals", "POST", { title: "Rollback", durationDays: 3 });
    const risky = await a.api("habits", "POST", {
      ...base1,
      title: "Risky",
      goalId: fail.id,
    });
    assert.match(fail.plant.id, /^[a-z0-9]+$/);
    const constraint = "fail_" + fail.plant.id;
    await db.query(
      `ALTER TABLE "WateringEvent" ADD CONSTRAINT ${constraint} CHECK ("plantId" <> '${fail.plant.id}') NOT VALID`,
    );
    try {
      assert.equal(
        (await a.send("habits/" + risky.id + "/complete", "POST")).status,
        500,
      );
      assert.equal((await a.api("habits/" + risky.id)).doneToday, false);
      assert.equal((await a.api("goals/" + fail.id)).completedDays, 0);
    } finally {
      await db.query(`ALTER TABLE "WateringEvent" DROP CONSTRAINT ${constraint}`);
    }
    assert.equal(
      (await a.api("habits/" + risky.id + "/complete", "POST")).plant.id,
      fail.plant.id,
    );

    // Archiving keeps history, stops edits and check-ins, and leaves the goal alone.
    assert.deepEqual(await a.api("habits/" + run.id, "DELETE"), {
      id: run.id,
      archived: true,
    });
    assert.equal((await a.send("habits/" + run.id, "DELETE")).status, 404);
    assert.equal(
      (await a.api("habits")).some((h) => h.id === run.id),
      false,
    );
    const archive = await a.api("habits?archived=true");
    assert.equal(archive.length, 1);
    assert.equal(archive[0].dates.length, 6);
    assert.equal((await a.api("habits/" + run.id + "/history")).length, 6);
    assert.equal((await a.send("habits/" + run.id + "/complete", "POST")).status, 409);
    assert.equal(
      (await a.send("habits/" + run.id, "PATCH", { title: "Edited" })).status,
      409,
    );
    await a.api("goals/" + goal.id, "DELETE");
    const orphan = await a.api("habits/" + linked.id);
    assert.equal(
      orphan.goalId,
      goal.id,
      "history keeps its link after a goal is archived",
    );
    assert.equal(
      (await a.send("habits/" + linked.id, "PATCH", { title: "Still editable" })).status,
      200,
    );
  },
);

test(
  "Note CRUD, moods, tags, filters, calendar and privacy",
  { skip: !process.env.BLOOM_TEST },
  async () => {
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.ok(new URL(url).pathname.endsWith("_test"));
    const guest = client(),
      owner = client(),
      other = client();
    for (const path of ["journal", "journal/calendar", "journal/moods"]) {
      const response = await guest.send(path);
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
    }
    for (const account of [owner, other]) {
      const login = { email: randomUUID() + "@example.com", password: randomUUID() };
      await account.api("auth/register", "POST", { ...login, name: "Journal test" });
      await account.session("callback/credentials", login);
      await account.api("auth/me");
    }
    const entry = {
      title: "Sunday reflection",
      content: "A secluded spot by the river",
      entryDate: "2026-12-20",
      mood: "Calm",
      tags: ["Outside", "outside", "Memory"],
    };
    for (const invalid of [
      { title: " " },
      { content: " " },
      { mood: "Unknown" },
      { entryDate: "2026-02-30" },
      { userId: "spoof" },
    ]) {
      assert.equal(
        (await owner.send("journal", "POST", { ...entry, ...invalid })).status,
        400,
      );
    }
    const created = await owner.api("journal", "POST", entry);
    const path = "journal/" + created.id;
    assert.equal(created.tags.length, 2);
    assert.equal(created.mood, "Calm");
    assert.equal((await owner.api(path)).content, entry.content);
    const tag = await owner.api("journal/tags", "POST", { name: "OUTSIDE" });
    assert.equal(tag.id, created.tags.find((tag) => tag.name === "outside").id);
    assert.notEqual(
      (await other.api("journal/tags", "POST", { name: "outside" })).id,
      tag.id,
    );
    for (const method of ["GET", "PATCH", "DELETE"]) {
      assert.equal(
        (
          await other.send(
            path,
            method,
            method === "PATCH" ? { isFavorite: true } : undefined,
          )
        ).status,
        404,
      );
    }
    assert.equal((await owner.send(path, "PATCH", {})).status, 400);
    assert.equal((await other.api("journal?q=river")).entries.length, 0);
    assert.deepEqual(await other.api("journal/calendar?month=2026-12"), []);
    assert.deepEqual(await other.api("journal/moods?month=2026-12"), []);
    for (const query of ["q=RIVER", "q=outside", "from=2026-12-20&to=2026-12-20"]) {
      const { entries } = await owner.api("journal?" + query);
      assert.equal(entries[0].id, created.id);
      assert.ok(!("content" in entries[0]));
    }
    assert.equal((await owner.api("journal?to=2026-12-19")).entries.length, 0);
    assert.equal((await owner.send("journal?from=2026-12-22&to=2026-12-20")).status, 400);
    assert.equal((await owner.send("journal/calendar?month=2026-13")).status, 400);
    const changed = await owner.api(path, "PATCH", {
      mood: "Grateful",
      isFavorite: true,
      tags: ["Memory"],
    });
    assert.equal(changed.tags.length, 1);
    assert.equal((await owner.api("journal?favorite=true")).entries[0].id, created.id);
    for (const route of ["calendar", "moods"]) {
      assert.deepEqual(await owner.api("journal/" + route + "?month=2026-12"), [
        { date: entry.entryDate, mood: "Grateful", count: 1 },
      ]);
    }
    for (let i = 0; i < 12; i++)
      await owner.api("journal", "POST", { ...entry, title: "Another entry", tags: [] });
    const first = await owner.api("journal");
    const second = await owner.api("journal?page=2");
    assert.equal(first.entries.length, 12);
    assert.equal(first.hasMore, true);
    assert.equal(second.entries.length, 1);
    assert.ok(!first.entries.some((row) => row.id === second.entries[0].id));
    await owner.api(path, "DELETE");
    assert.equal((await owner.send(path)).status, 404);
    assert.equal((await owner.api("journal?favorite=true")).entries.length, 0);
  },
);

test(
  "Finance decimal totals, transactions, budgets, savings, subscriptions and ownership",
  { skip: !process.env.BLOOM_TEST },
  async () => {
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.ok(new URL(url).pathname.endsWith("_test"));
    const owner = client(),
      other = client();
    assert.equal((await owner.send("finance/overview")).status, 401);
    for (const c of [owner, other]) {
      const credentials = {
        email: randomUUID() + "@example.com",
        password: randomUUID(),
      };
      await c.api("auth/register", "POST", { name: "Finance test", ...credentials });
      await c.session("callback/credentials", credentials);
      await c.api("auth/me");
    }
    const f = "finance/";
    const categories = await owner.api(f + "categories");
    assert.equal(categories.length, 13);
    assert.equal((await owner.api(f + "categories")).length, 13);
    const food = categories.find((row) => row.name === "Food");
    const salary = categories.find((row) => row.name === "Salary");
    const custom = await owner.api(f + "categories", "POST", {
      name: "Books",
      type: "EXPENSE",
    });
    assert.equal(
      (await owner.send(f + "categories", "POST", { name: "books", type: "EXPENSE" }))
        .status,
      409,
    );
    const row = {
      amount: "0.1",
      currency: "MAD",
      type: "EXPENSE",
      categoryId: food.id,
      description: "Tea",
      transactionDate: "2026-12-10",
    };
    for (const amount of [0.1, "0", "-1", "1e2", "0.00001"]) {
      assert.equal(
        (await owner.send(f + "transactions", "POST", { ...row, amount })).status,
        400,
      );
    }
    assert.equal(
      (await owner.send(f + "transactions", "POST", { ...row, currency: "ZZZ" })).status,
      400,
    );
    assert.equal(
      (await owner.send(f + "transactions", "POST", { ...row, categoryId: salary.id }))
        .status,
      404,
    );
    assert.equal((await other.send(f + "transactions", "POST", row)).status, 404);
    const tea = await owner.api(f + "transactions", "POST", row);
    assert.equal((await owner.api(f + "transactions/" + tea.id)).amount, "0.1");
    await owner.api(f + "transactions", "POST", {
      ...row,
      amount: "0.2",
      description: "Lunch",
    });
    await owner.api(f + "transactions", "POST", { ...row, amount: "3", currency: "EUR" });
    await owner.api(f + "transactions", "POST", {
      ...row,
      amount: "20",
      transactionDate: "2026-11-30",
    });
    await owner.api(f + "transactions", "POST", {
      ...row,
      amount: "100",
      type: "INCOME",
      categoryId: salary.id,
    });
    const overview = f + "overview?month=2026-12";
    assert.deepEqual(await other.api(overview), []);
    assert.deepEqual(await owner.api(overview), [
      { currency: "EUR", income: "0", expenses: "3", balance: "-3" },
      { currency: "MAD", income: "100", expenses: "0.3", balance: "79.7" },
    ]);
    assert.equal(
      (
        await owner.api(
          f +
            "transactions?q=lunch&categoryId=" +
            food.id +
            "&from=2026-12-01&to=2026-12-31",
        )
      ).items.length,
      1,
    );
    for (const method of ["GET", "PATCH", "DELETE"]) {
      assert.equal(
        (
          await other.send(
            f + "transactions/" + tea.id,
            method,
            method === "PATCH" ? { amount: "3" } : undefined,
          )
        ).status,
        404,
      );
    }
    const budget = {
      month: "2026-12",
      categoryId: food.id,
      currency: "MAD",
      limit: "0.35",
    };
    const limit = await owner.api(f + "budgets", "POST", budget);
    assert.equal((await other.send(f + "budgets", "POST", budget)).status, 404);
    const budgetList = f + "budgets?month=2026-12";
    assert.equal((await owner.api(budgetList))[0].warning, "APPROACHING");
    assert.equal((await owner.api(budgetList))[0].remaining, "0.05");
    await owner.api(f + "budgets/" + limit.id, "PATCH", { limit: "0.3" });
    assert.equal((await owner.api(budgetList))[0].warning, "LIMIT_REACHED");
    await owner.api(f + "transactions/" + tea.id, "PATCH", {
      categoryId: custom.id,
      amount: "0.15",
    });
    assert.equal((await owner.api(budgetList))[0].spent, "0.2");
    await owner.api(f + "transactions/" + tea.id, "DELETE");
    assert.equal((await owner.api(overview))[1].expenses, "0.2");
    const goal = await owner.api(f + "savings", "POST", {
      name: "Travel",
      currency: "EUR",
      target: "10",
      deadline: "2027-02-01",
    });
    const add = f + "savings/" + goal.id + "/contributions";
    assert.equal(
      (await other.send(add, "POST", { amount: "1", contributionDate: "2026-12-26" }))
        .status,
      404,
    );
    const contribution = { amount: "6", contributionDate: "2026-12-26" };
    const results = await Promise.all([
      owner.send(add, "POST", contribution),
      owner.send(add, "POST", contribution),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal((await owner.api(f + "savings"))[0].saved, "6");
    assert.equal(
      (await owner.send(f + "savings/" + goal.id, "PATCH", { target: "5" })).status,
      409,
    );
    const sub = await owner.api(f + "subscriptions", "POST", {
      name: "Library",
      amount: "4",
      currency: "EUR",
      categoryId: custom.id,
      frequency: "MONTHLY",
      nextBillingDate: "2027-01-31",
      active: true,
    });
    const advance = f + "subscriptions/" + sub.id + "/advance";
    assert.equal(
      (await other.send(advance, "POST", { expected: "2027-01-31" })).status,
      404,
    );
    assert.match(
      (await owner.api(advance, "POST", { expected: "2027-01-31" })).nextBillingDate,
      /2027-02-28/,
    );
    assert.equal(
      (await owner.send(advance, "POST", { expected: "2027-01-31" })).status,
      409,
    );
    assert.match(
      (await owner.api(advance, "POST", { expected: "2027-02-28" })).nextBillingDate,
      /2027-03-31/,
    );
    assert.equal((await owner.api(overview))[0].expenses, "3");
    assert.deepEqual(await other.api(f + "subscriptions"), []);
  },
);
