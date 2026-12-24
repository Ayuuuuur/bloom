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
    const fields = { title: "Read", targetValue: 12, currentValue: 5, unit: "books" };
    const goal = await a.api("goals", "POST", fields);
    assert.equal(goal.plant.goalId, goal.id);
    assert.equal(goal.plant.growthPercentage, 41);
    const goalPath = "goals/" + goal.id;
    const plant = "garden/plants/" + goal.plant.id;
    assert.equal((await a.api(plant)).goalId, goal.id);
    assert.equal(
      (await a.api(goalPath, "PATCH", { title: "Read more" })).title,
      "Read more",
    );
    assert.equal((await a.api("goals")).length, 1);
    assert.equal((await b.api("goals")).length, 0);
    const m = await a.api(goalPath + "/milestones", "POST", {
      title: "Half",
      targetValue: 6,
    });
    await a.api("milestones/" + m.id, "PATCH", { title: "Halfway" });
    const taskData = {
      title: "Finish a book",
      scheduledDate: new Date().toISOString().slice(0, 10),
      goalId: goal.id,
      progressValue: 1,
    };
    const task = await a.api("tasks", "POST", taskData);
    const complete = "tasks/" + task.id + "/complete";
    await a.api("tasks/" + task.id, "PATCH", { description: "Last chapter" });
    assert.equal((await a.api("tasks/today")).length, 1);
    for (const [path, method, data] of [
      [goalPath, "GET"],
      [goalPath, "DELETE"],
      [plant, "GET"],
      [complete, "POST"],
      ["tasks", "POST", taskData],
      ["milestones/" + m.id, "PATCH", { title: "Other" }],
    ]) {
      assert.equal((await b.send(path, method, data)).status, 404);
    }
    const second = await a.api("goals", "POST", {
      ...fields,
      plantType: goal.plant.plantType,
    });
    assert.notEqual(second.plant.id, goal.plant.id);
    assert.equal(
      (
        await a.send("garden/plants/" + second.plant.id + "/water", "POST", {
          taskId: task.id,
        })
      ).status,
      404,
    );
    assert.equal((await a.send(goalPath, "PATCH", { currentValue: 13 })).status, 400);
    const results = await Promise.all([
      a.send(complete, "POST"),
      a.send(plant + "/water", "POST", { taskId: task.id }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const state = await a.api(goalPath);
    assert.equal(Number(state.currentValue), 6);
    assert.equal(state.plant.growthStage, "Growing");
    assert.equal(state.milestones[0].completed, true);
    assert.equal((await a.send(complete, "POST")).status, 409);
    const events = await db.query('SELECT * FROM "WateringEvent" WHERE "plantId"=$1', [
      goal.plant.id,
    ]);
    assert.equal(events.rowCount, 1);
    assert.equal(events.rows[0].growthAfter, 50);
    const other = await a.api("tasks", "POST", { ...taskData, title: "Next book" });
    // Fail the last insert for this plant, then verify the entire transaction rolled back.
    assert.match(goal.plant.id, /^[a-z0-9]+$/);
    const constraint = "fail_" + goal.plant.id;
    await db.query(
      `ALTER TABLE "WateringEvent" ADD CONSTRAINT ${constraint} CHECK ("plantId" <> '${goal.plant.id}') NOT VALID`,
    );
    try {
      assert.equal((await a.send("tasks/" + other.id + "/complete", "POST")).status, 500);
      assert.equal(
        (await db.query('SELECT id FROM "TaskCompletion" WHERE "taskId"=$1', [other.id]))
          .rowCount,
        0,
      );
      const after = await a.api(goalPath);
      assert.equal(Number(after.currentValue), 6);
      assert.equal(after.tasks.find((t) => t.id === other.id).completed, false);
      assert.equal(after.plant.growthPercentage, 50);
    } finally {
      await db.query(`ALTER TABLE "WateringEvent" DROP CONSTRAINT ${constraint}`);
    }
    const zero = await a.api("tasks", "POST", { ...taskData, progressValue: 0 });
    const noCredit = await a.api(plant + "/water", "POST", { taskId: zero.id });
    assert.equal(noCredit.event.growthBefore, noCredit.event.growthAfter);
    assert.equal(Number(noCredit.goal.currentValue), 6);
    const finish = await a.api("tasks", "POST", { ...taskData, progressValue: 10 });
    const finished = await a.api("tasks/" + finish.id + "/complete", "POST");
    assert.equal(Number(finished.completion.progressAdded), 6);
    assert.equal(finished.goal.status, "COMPLETED");
    assert.equal(finished.plant.growthPercentage, 100);
    assert.equal(
      (await a.api("garden")).goals.find((g) => g.id === second.id).progress,
      41,
    );
    await a.api(goalPath, "DELETE");
    assert.equal((await a.send(goalPath)).status, 404);
    assert.equal(
      (await db.query('SELECT id FROM "TaskCompletion" WHERE "taskId"=$1', [task.id]))
        .rowCount,
      1,
    );
    await a.session("signout");
    assert.equal((await a.send("auth/me")).status, 401);
  },
);
