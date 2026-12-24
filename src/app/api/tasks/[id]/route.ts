import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/garden/service";
import * as v from "@/validations/input";
export const PATCH = endpoint(async (u, r, id) =>
  s.editTask(u, id, await body(r, v.editTask)),
);
