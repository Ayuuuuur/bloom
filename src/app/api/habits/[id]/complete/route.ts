import { endpoint } from "@/lib/http";
import { complete } from "@/modules/habits/service";
import { Problem } from "@/lib/errors";
export const POST = endpoint(async (u, r, id) => {
  if ((await r.text()).trim())
    throw new Problem(400, "Check-ins use today's date and require no request body.");
  return complete(u, id);
});
