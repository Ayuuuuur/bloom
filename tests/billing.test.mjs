import test from "node:test";
import assert from "node:assert/strict";
import { nextBilling } from "../src/modules/finance/billing.ts";

test("billing advances weekly, preserves monthly anchor, and returns to leap day", () => {
  const next = (date, frequency, anchor) =>
    nextBilling(new Date(date), frequency, anchor).toISOString().slice(0, 10);
  assert.equal(next("2026-12-29", "WEEKLY", 29), "2027-01-05");
  assert.equal(next("2026-01-31", "MONTHLY", 31), "2026-02-28");
  assert.equal(next("2026-02-28", "MONTHLY", 31), "2026-03-31");
  assert.equal(next("2027-02-28", "YEARLY", 29), "2028-02-29");
});
