import { atomic } from "@/lib/transaction";
import { endpoint, body } from "@/lib/http";
import * as g from "@/modules/goals/service";
import * as v from "@/validations/input";
export const GET = endpoint(async (u, r, id) => g.detail(u, id));
export const PATCH = endpoint(async (u, r, id) => {
  const changes = await body(r, v.editGoal);
  return atomic((db) => g.update(db, u, id, changes));
});
export const DELETE = endpoint(async (u, r, id) => g.archive(u, id));
