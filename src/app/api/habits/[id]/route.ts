import { endpoint, body } from "@/lib/http";
import { getHabit, edit, archive } from "@/modules/habits/service";
import { changeHabit } from "@/validations/habit";
export const GET = endpoint((u, r, id) => getHabit(u, id));
export const PATCH = endpoint(async (u, r, id) =>
  edit(u, id, await body(r, changeHabit)),
);
export const DELETE = endpoint((u, r, id) => archive(u, id));
