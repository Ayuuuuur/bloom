import { endpoint } from "@/lib/http";
import { analyticsRange } from "@/modules/analytics/range";
import { overview } from "@/modules/analytics/service";
export const GET = endpoint(async (user, request) => {
  const range = analyticsRange(user, request);
  return { range, data: await overview(user.id, range) };
});
