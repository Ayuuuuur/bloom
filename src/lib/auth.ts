import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authenticate, profile } from "@/modules/auth/accounts";
import { prisma } from "./prisma";

export const { handlers, auth } = NextAuth({
  providers: [Credentials({ authorize: authenticate })],
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  callbacks: {
    session({ session, token }) {
      session.user.id = token.sub!;
      return session;
    },
  },
});
export async function currentUser() {
  const id = (await auth())?.user?.id;
  return id ? prisma.user.findUnique({ where: { id }, select: profile }) : null;
}
export type Owner = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
