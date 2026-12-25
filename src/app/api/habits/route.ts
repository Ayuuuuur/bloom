import { endpoint, body } from "@/lib/http";
import { habits, create } from "@/modules/habits/service";
import { createHabit } from "@/validations/habit";
import { z } from "zod";
export const GET = endpoint(async (u, req) =>
  habits(
    u,
    z
      .enum(["true", "false"])
      .parse(new URL(req.url).searchParams.get("archived") ?? "false") === "true",
  ),
);
export const POST = endpoint(async (u, r) => create(u, await body(r, createHabit)), 201);
