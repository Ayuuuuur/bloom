import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const PATCH = endpoint(async (u, r, id) =>
  s.editSavings(u.id, id, await body(r, v.savingsEdit)),
);
export const DELETE = endpoint(async (u, r, id) => s.deleteSavings(u.id, id));
