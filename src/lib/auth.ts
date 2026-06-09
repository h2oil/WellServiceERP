import { PrismaAdapter } from "@next-auth/prisma-adapter";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";

import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import type { Role } from "@/lib/constants";

const allowedDomains = (process.env.ALLOWED_EMAIL_DOMAINS ?? "")
  .split(",")
  .map((d) => d.trim().toLowerCase())
  .filter(Boolean);

const providers: NextAuthOptions["providers"] = [];

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      allowDangerousEmailAccountLinking: true,
    })
  );
}

if (process.env.ALLOW_DEMO_LOGIN === "true") {
  providers.push(
    CredentialsProvider({
      id: "demo",
      name: "Email & password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials.password) return null;
        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase() },
        });
        if (!user?.passwordHash || !user.isActive) return null;
        if (!verifyPassword(credentials.password, user.passwordHash)) return null;
        return { id: user.id, name: user.name, email: user.email, image: user.image };
      },
    })
  );
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers,
  pages: { signIn: "/signin" },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        const email = user.email?.toLowerCase() ?? "";
        if (allowedDomains.length > 0) {
          const domain = email.split("@")[1] ?? "";
          if (!allowedDomains.includes(domain)) return false;
        }
        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing && !existing.isActive) return false;
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) token.sub = user.id;
      if (token.sub) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.sub },
          select: { role: true, isActive: true, name: true, image: true },
        });
        token.role = (dbUser?.role as Role) ?? "VIEWER";
        token.isActive = dbUser?.isActive ?? false;
        if (dbUser?.name) token.name = dbUser.name;
        if (dbUser?.image) token.picture = dbUser.image;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = (token.role as Role) ?? "VIEWER";
      }
      return session;
    },
  },
};

export function auth() {
  return getServerSession(authOptions);
}

/** First user to sign in becomes ADMIN (bootstrap). Called from the dashboard layout. */
export async function ensureBootstrapAdmin(userId: string) {
  const admins = await prisma.user.count({ where: { role: "ADMIN" } });
  if (admins === 0) {
    await prisma.user.update({ where: { id: userId }, data: { role: "ADMIN" } });
  }
}
