import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const GET = endpoint(async (u) => s.savings(u.id));
export const POST = endpoint(
  async (u, r) => s.createSavings(u.id, await body(r, v.savings)),
  201,
);
