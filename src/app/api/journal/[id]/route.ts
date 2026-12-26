import { endpoint, body } from "@/lib/http";
import { editEntry } from "@/validations/journal";
import { getEntry, updateEntry, deleteEntry } from "@/modules/journal/service";
export const GET = endpoint((user, req, id) => getEntry(user.id, id));
export const PATCH = endpoint(async (user, req, id) =>
  updateEntry(user.id, id, await body(req, editEntry)),
);
export const DELETE = endpoint((user, req, id) => deleteEntry(user.id, id));
