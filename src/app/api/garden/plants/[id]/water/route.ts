import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/garden/service";
import * as v from "@/validations/input";
export const POST = endpoint(async (u, r, id) =>
  s.water(u, (await body(r, v.water)).taskId, id),
);
