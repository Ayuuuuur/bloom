import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const PATCH = endpoint(async (u, r, id) =>
  s.editSubscription(u.id, id, await body(r, v.subscriptionEdit)),
);
export const DELETE = endpoint(async (u, r, id) => s.deleteSubscription(u.id, id));
