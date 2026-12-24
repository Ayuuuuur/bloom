import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { login, registration } from "@/validations/input";
import type { z } from "zod";

export const profile = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  timezone: true,
} as const;
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
export async function register({ password, ...data }: z.output<typeof registration>) {
  const salt = randomBytes(16).toString("hex");
  const hash = await derive(password, salt);
  return prisma.user.create({
    data: { ...data, passwordHash: salt + ":" + hash.toString("hex") },
    select: profile,
  });
}
export async function authenticate(input: unknown) {
  const parsed = login.safeParse(input);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  const [salt, hash] = user?.passwordHash.split(":") ?? ["missing", ""];
  const key = await derive(password, salt);
  if (!user || !timingSafeEqual(key, Buffer.from(hash, "hex"))) return null;
  return { id: user.id, name: user.name, email: user.email };
}
