import test from "node:test";
import assert from "node:assert/strict";
import { scheduleStats, monday } from "../src/modules/habits/metrics.ts";

const d = (s) => new Date(s + "T00:00:00Z");
const daily = (start) => ({ frequency: "DAILY", targetPerWeek: 7, startDate: d(start) });
const weekly = (target, start) => ({
  frequency: "WEEKLY",
  targetPerWeek: target,
  startDate: d(start),
});
const stats = (schedule, dates, today) => scheduleStats(schedule, dates.map(d), d(today));

// 2026-12-21 is a Monday.
test("weeks run Monday to Sunday", () => {
  const mon = +d("2026-12-21") / 86400000;
  for (let i = 0; i < 7; i++) assert.equal(monday(mon + i), mon);
  assert.equal(monday(mon + 7), mon + 7);
});

test("daily streak counts consecutive days and survives an unfinished today", () => {
  const dates = ["2026-12-21", "2026-12-22", "2026-12-23"];
  const done = stats(daily("2026-12-21"), dates, "2026-12-23");
  assert.deepEqual([done.current, done.longest, done.doneToday], [3, 3, true]);
  assert.equal(done.canComplete, false);
  const pending = stats(daily("2026-12-21"), dates, "2026-12-24");
  assert.deepEqual([pending.current, pending.longest, pending.doneToday], [3, 3, false]);
  assert.equal(pending.canComplete, true);
});

test("a missed day resets the current streak but keeps the longest one", () => {
  const dates = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-18"];
  const missed = stats(daily("2026-12-14"), dates, "2026-12-20");
  assert.deepEqual([missed.current, missed.longest], [0, 3]);
  const restarted = stats(daily("2026-12-14"), [...dates, "2026-12-19"], "2026-12-19");
  assert.deepEqual([restarted.current, restarted.longest], [2, 3]);
});

test("a habit is never counted before its start or after today", () => {
  const early = stats(daily("2026-12-22"), ["2026-12-20", "2026-12-22"], "2026-12-22");
  assert.equal(early.longest, 1);
  const future = stats(daily("2026-12-30"), ["2026-12-31"], "2026-12-22");
  assert.deepEqual(
    [future.started, future.canComplete, future.longest],
    [false, false, 0],
  );
  assert.equal(future.weeklyRate, 0);
  const ahead = stats(daily("2026-12-21"), ["2026-12-21", "2026-12-25"], "2026-12-22");
  assert.equal(ahead.longest, 1);
});

test("daily weekly-rate uses all days of the week from the start date", () => {
  const rate = stats(daily("2026-12-21"), ["2026-12-21", "2026-12-23"], "2026-12-23");
  assert.deepEqual([rate.weekCount, rate.weekTarget, rate.weeklyRate], [2, 7, 29]);
  const midweek = stats(daily("2026-12-23"), ["2026-12-23"], "2026-12-23");
  assert.deepEqual([midweek.weekTarget, midweek.weeklyRate], [5, 20]);
});

test("weekly streak counts consecutive weeks that met the target", () => {
  const dates = ["2026-12-07", "2026-12-09", "2026-12-14", "2026-12-16", "2026-12-21"];
  const open = stats(weekly(2, "2026-12-07"), dates, "2026-12-22");
  // The current week is still open, so it cannot break the streak yet.
  assert.deepEqual([open.current, open.longest, open.weekCount], [2, 2, 1]);
  assert.equal(open.canComplete, true);
  const met = stats(weekly(2, "2026-12-07"), [...dates, "2026-12-22"], "2026-12-22");
  assert.deepEqual([met.current, met.longest, met.weeklyRate], [3, 3, 100]);
  assert.equal(met.canComplete, false, "target reached for the week");
});

test("a week below target breaks the weekly streak without erasing history", () => {
  const dates = ["2026-12-07", "2026-12-08", "2026-12-14", "2026-12-21"];
  const result = stats(weekly(2, "2026-12-07"), dates, "2026-12-27");
  assert.deepEqual([result.current, result.longest], [0, 1]);
  const gap = stats(
    weekly(1, "2026-11-30"),
    ["2026-11-30", "2026-12-14", "2026-12-15"],
    "2026-12-15",
  );
  assert.deepEqual([gap.current, gap.longest], [1, 1]);
});

test("a weekly habit can only be completed once per day", () => {
  const result = stats(weekly(3, "2026-12-21"), ["2026-12-22"], "2026-12-22");
  assert.deepEqual([result.doneToday, result.canComplete], [true, false]);
  const next = stats(weekly(3, "2026-12-21"), ["2026-12-22"], "2026-12-23");
  assert.deepEqual([next.doneToday, next.canComplete, next.weekCount], [false, true, 1]);
});
