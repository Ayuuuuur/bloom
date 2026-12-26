import { endpoint } from "@/lib/http";
import * as s from "@/modules/finance/service";
import { selectedMonth } from "@/modules/finance/month";
export const GET = endpoint(async (u, r) => s.overview(u.id, selectedMonth(u, r)));
