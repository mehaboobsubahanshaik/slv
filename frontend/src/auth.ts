import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";

/**
 * Auth.js configuration.
 *
 * Google handles sign-in. Its ID token is handed to the FastAPI backend, which
 * verifies it, creates or loads the customer and returns the API access token
 * used for every later request. No passwords are ever stored.
 *
 * The "dev-login" provider exists only for local testing before Google
 * credentials are configured; it must stay disabled in production
 * (NEXT_PUBLIC_ENABLE_DEV_LOGIN unset, and the backend refuses it as well).
 */
const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const googleReady = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
const devLogin = process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";

type BackendAuth = {
  access_token: string;
  user: { id: number; email: string; name?: string | null; picture_url?: string | null; role: string };
};

async function backend(path: string, body: unknown): Promise<BackendAuth> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Backend auth failed (${res.status})`);
  return res.json();
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: "/login", error: "/login" },
  providers: [
    ...(googleReady ? [Google] : []),
    ...(devLogin
      ? [
          Credentials({
            id: "dev-login",
            name: "Developer login",
            credentials: { email: {}, name: {} },
            async authorize(credentials) {
              const email = String(credentials?.email ?? "").trim().toLowerCase();
              if (!email) return null;
              const data = await backend("/api/auth/dev-login", {
                email,
                name: String(credentials?.name ?? "") || email.split("@")[0],
              });
              return {
                id: String(data.user.id),
                email: data.user.email,
                name: data.user.name ?? null,
                image: data.user.picture_url ?? null,
                backendToken: data.access_token,
                role: data.user.role,
              };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    async jwt({ token, account, user }) {
      if (account?.provider === "google" && account.id_token) {
        const data = await backend("/api/auth/verify", { id_token: account.id_token });
        token.backendToken = data.access_token;
        token.role = data.user.role;
        token.uid = data.user.id;
      } else if (account?.provider === "dev-login" && user) {
        token.backendToken = user.backendToken;
        token.role = user.role;
        token.uid = Number(user.id);
      }
      return token;
    },
    async session({ session, token }) {
      session.backendToken = token.backendToken as string | undefined;
      if (session.user) {
        session.user.role = (token.role as string | undefined) ?? "customer";
        session.user.uid = token.uid as number | undefined;
      }
      return session;
    },
  },
});
