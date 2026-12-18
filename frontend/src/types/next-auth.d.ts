import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    backendToken?: string;
    user: DefaultSession["user"] & { role?: string; uid?: number };
  }
  interface User {
    backendToken?: string;
    role?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    backendToken?: string;
    role?: string;
    uid?: number;
  }
}
