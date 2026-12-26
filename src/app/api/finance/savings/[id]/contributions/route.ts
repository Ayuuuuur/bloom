import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const POST = endpoint(
  async (u, r, id) => s.contribute(u.id, id, await body(r, v.contribution)),
  201,
);
