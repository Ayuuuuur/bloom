import { endpoint } from "@/lib/http";
import { getHabit } from "@/modules/habits/service";
export const GET = endpoint(async (u, r, id) => (await getHabit(u, id)).dates);
