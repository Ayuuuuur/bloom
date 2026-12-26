import { endpoint, body } from "@/lib/http";
import * as s from "@/modules/finance/service";
import * as v from "@/validations/finance";
export const GET = endpoint(async (u) => s.categories(u.id));
export const POST = endpoint(
  async (u, r) => s.createCategory(u.id, await body(r, v.category)),
  201,
);
