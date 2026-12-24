import { endpoint, body } from "@/lib/http";
import * as g from "@/modules/goals/service";
import * as v from "@/validations/input";
export const PATCH = endpoint(async (u, r, id) =>
  g.saveMilestone(u, id, await body(r, v.editMilestone), true),
);
