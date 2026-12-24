import { endpoint, body } from "@/lib/http";
import * as g from "@/modules/goals/service";
import * as v from "@/validations/input";
export const GET = endpoint(async (u) => g.list(u));
export const POST = endpoint(async (u, r) => g.create(u, await body(r, v.goal)), 201);
