import { z } from "zod";
import { currentUser, type Owner } from "./auth";
import { Problem } from "./errors";
import { Prisma } from "@/generated/prisma/client";
import { id } from "@/validations/input";

export async function respond(work: () => Promise<unknown>, status = 200) {
  try {
    return Response.json(
      { data: await work() },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    let error = new Problem(500, "Unable to process this request.");
    if (e instanceof Problem) error = e;
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      error = new Problem(400, "Check the submitted fields.");
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002" || e.code === "P2034")
        error = new Problem(409, "Conflicting request. Refresh and try again.");
      if (e.code === "P2025") error = new Problem(404, "Record not found.");
    }
    return Response.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
export async function body<T>(req: Request, schema: z.ZodType<T>) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new Problem(415, "Send JSON.");
  return schema.parse(await req.json());
}
export function endpoint(
  work: (owner: Owner, req: Request, key: string) => Promise<unknown>,
  status = 200,
) {
  return (req: Request, context: { params: Promise<Record<string, string>> }) =>
    respond(async () => {
      if (req.headers.get("sec-fetch-site") === "cross-site" && req.method !== "GET")
        throw new Problem(403, "Invalid origin.");
      const owner = await currentUser();
      if (!owner) throw new Problem(401, "Sign in again.");
      const params = await context.params;
      return work(owner, req, params?.id ? id.parse(params.id) : "");
    }, status);
}
