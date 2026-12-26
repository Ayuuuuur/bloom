import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const GET = endpoint(async (u, r) =>
  s.transactions(u.id, v.filters.parse(Object.fromEntries(new URL(r.url).searchParams))),
);
export const POST = endpoint(
  async (u, r) => s.createTransaction(u.id, await body(r, v.transaction)),
  201,
);
