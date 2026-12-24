import { body, respond } from "@/lib/http";
import { register } from "@/modules/auth/accounts";
import { registration } from "@/validations/input";
export function POST(req: Request) {
  return respond(async () => register(await body(req, registration)), 201);
}
