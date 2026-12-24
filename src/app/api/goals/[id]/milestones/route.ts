import { endpoint, body } from "@/lib/http";
import * as g from "@/modules/goals/service";
import * as v from "@/validations/input";
export const GET = endpoint(async (u, r, id) => (await g.detail(u, id)).milestones);
export const POST = endpoint(
  async (u, r, id) => g.saveMilestone(u, id, await body(r, v.milestone)),
  201,
);
