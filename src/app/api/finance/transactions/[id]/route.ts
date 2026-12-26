import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const GET = endpoint(async (u, r, id) => s.transactionById(u.id, id));
export const PATCH = endpoint(async (u, r, id) =>
  s.editTransaction(u.id, id, await body(r, v.transactionEdit)),
);
export const DELETE = endpoint(async (u, r, id) => s.deleteTransaction(u.id, id));
