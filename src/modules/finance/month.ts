import type { Owner } from "@/lib/auth";
import { localDate, iso } from "@/modules/garden/growth";
import { month } from "@/validations/finance";
export function selectedMonth(user: Owner, request: Request) {
  return month.parse(
    new URL(request.url).searchParams.get("month") ??
      iso(localDate(user.timezone)).slice(0, 7),
  );
}
