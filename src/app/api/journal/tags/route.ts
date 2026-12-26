import { endpoint, body } from "@/lib/http";
import { tagInput } from "@/validations/journal";
import { createTag } from "@/modules/journal/service";
export const POST = endpoint(
  async (user, req) => createTag(user.id, (await body(req, tagInput)).name),
  201,
);
