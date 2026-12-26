import { endpoint, body } from "@/lib/http";
import { entryInput, listInput } from "@/validations/journal";
import { createEntry, listEntries } from "@/modules/journal/service";
export const GET = endpoint((user, req) =>
  listEntries(
    user.id,
    listInput.parse(Object.fromEntries(new URL(req.url).searchParams)),
  ),
);
export const POST = endpoint(
  async (user, req) => createEntry(user.id, await body(req, entryInput)),
  201,
);
