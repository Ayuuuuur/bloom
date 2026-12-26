import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const GET = endpoint(async (u) => s.subscriptions(u.id));
export const POST = endpoint(
  async (u, r) => s.createSubscription(u.id, await body(r, v.subscription)),
  201,
);
