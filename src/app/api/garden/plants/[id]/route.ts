import { endpoint } from "@/lib/http";
import * as s from "@/modules/garden/service";
export const GET = endpoint(async (u, r, id) => s.plants(u, id));
