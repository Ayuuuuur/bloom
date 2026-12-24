import { endpoint } from "@/lib/http";
import * as s from "@/modules/garden/service";
export const POST = endpoint(async (u, r, id) => s.water(u, { taskId: id }));
