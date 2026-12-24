import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/garden/service";
import * as v from "@/validations/input";
export const POST = endpoint(async (u, r) => s.schedule(u, await body(r, v.task)), 201);
