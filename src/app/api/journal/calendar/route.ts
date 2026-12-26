import { endpoint } from "@/lib/http";
import { calendar } from "@/modules/journal/service";
import { monthInput } from "@/validations/journal";
import { iso, localDate } from "@/modules/garden/growth";
export const GET = endpoint((user, req) =>
  calendar(
    user.id,
    monthInput.parse(
      new URL(req.url).searchParams.get("month") ??
        iso(localDate(user.timezone)).slice(0, 7),
    ),
  ),
);
