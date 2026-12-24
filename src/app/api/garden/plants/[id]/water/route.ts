import { endpoint } from "@/lib/http";
import { water } from "@/modules/garden/service";
import { Problem } from "@/lib/errors";
export const POST = endpoint(async (user, request, plantId) => {
  if ((await request.text()).trim())
    throw new Problem(400, "Check-ins do not accept a date or progress amount.");
  return water(user, { plantId });
});
