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
    assert.equal((await a.send("garden")).status, 401);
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
