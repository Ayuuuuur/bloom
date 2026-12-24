import test from "node:test";
import assert from "node:assert/strict";
import { award, growth, stage } from "../src/modules/garden/growth.ts";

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

test("progress uses units and caps at the remaining amount", () => {
  assert.deepEqual(award(11.75, 12, 1), { currentValue: 12, progressAdded: 0.25 });
  assert.equal(award(0.1, 1, 0.2).currentValue, 0.3);
  assert.equal(award(5, 12, 0).currentValue, 5);
  assert.equal(growth(5, 12).growthPercentage, 41);
  assert.equal(growth(6, 12).growthStage, "Growing");
});
