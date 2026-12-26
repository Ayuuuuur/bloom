import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
import { selectedMonth } from "@/modules/finance/month";
export const GET = endpoint(async (u, r) => s.budgets(u.id, selectedMonth(u, r)));
export const POST = endpoint(
  async (u, r) => s.createBudget(u.id, await body(r, v.budget)),
  201,
);
