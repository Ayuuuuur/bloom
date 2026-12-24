import test from "node:test";
import assert from "node:assert/strict";
import { growth, journey, localDate, iso } from "../src/modules/garden/growth.ts";

test("all eleven states of a ten-day goal", () => {
  assert.deepEqual(
    Array.from({ length: 11 }, (_, n) => growth(n, 10).growthStage),
    [
      "Seed",
      "Sprout",
      "Sprout",
      "Growing",
      "Growing",
      "Growing",
      "Developing",
      "Developing",
      "Developing",
      "Developing",
      "Blooming",
    ],
  );
  assert.equal(growth(1, 1).status, "COMPLETED");
  assert.equal(growth(29, 30).status, "ACTIVE");
});
test("local calendar date around midnight and daylight savings", () => {
  const date = (instant) => iso(localDate("America/New_York", new Date(instant)));
  assert.equal(date("2026-03-08T04:59Z"), "2026-03-07");
  assert.equal(date("2026-03-08T05:00Z"), "2026-03-08");
  assert.equal(date("2026-03-09T04:00Z"), "2026-03-09");
});
test("missed days extend the forecast without adding credit", () => {
  const start = new Date("2026-12-01"),
    now = new Date("2026-12-05");
  assert.equal(journey(start, 10, [], start).expected, "2026-12-10");
  const state = journey(start, 10, [start], now);
  assert.equal(state.completedDays, 1);
  assert.equal(state.expected, "2026-12-13");
  assert.equal(state.canComplete, true);
  assert.equal(journey(start, 10, [start, now], now).canComplete, false);
  assert.equal(journey(now, 10, [], start).canComplete, false);
  assert.equal(journey(start, 1, [start], now).expected, "2026-12-01");
});
