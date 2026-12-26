import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const PATCH = endpoint(async (u, r, id) =>
  s.editBudget(u.id, id, await body(r, v.budgetEdit)),
);
export const DELETE = endpoint(async (u, r, id) => s.deleteBudget(u.id, id));
