import { z } from "zod";
import type { Owner } from "@/lib/auth";
import { Problem } from "@/lib/errors";
import { iso, localDate } from "@/modules/garden/growth";
import { maxDays, periods, resolveRange } from "./period";

const input = z.object({
  period: z.enum(periods).default("month"),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export function analyticsRange(user: Owner, request: Request) {
  const { period, from, to } = input.parse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const range = resolveRange(period, iso(localDate(user.timezone)), from, to);
  if (!range)
    throw new Problem(400, `Choose up to ${maxDays} days ending today or earlier.`);
  return range;
}
