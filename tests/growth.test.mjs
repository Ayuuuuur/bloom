import test from "node:test";
import assert from "node:assert/strict";
import { complete, initial, stage } from "../src/modules/garden/demo.ts";

test("growth boundaries", () => {
  assert.deepEqual([0, 24, 25, 49, 50, 84, 85, 100].map(stage), [
    "Seed",
    "Seed",
    "Sprout",
    "Sprout",
    "Growing",
    "Growing",
    "Blooming",
    "Blooming",
  ]);
});

test("only one watering per task per day, missed days retain progress", () => {
  const first = complete(initial(10), 10, "code");
  assert.equal(first.progress.code, 50);
  assert.equal(first.progress.italian, 20);
  assert.equal(complete(first, 10, "code"), first);
  assert.equal(complete(first, 15, "code").progress.code, 55);
});

test("growth stops at 100%", () => {
  const full = complete(complete(initial(10), 11, "books"), 12, "books");
  assert.equal(full.progress.books, 100);
  assert.equal(complete(full, 13, "books"), full);
});
