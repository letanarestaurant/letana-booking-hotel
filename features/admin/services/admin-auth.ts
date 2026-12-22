import "server-only";

import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "@/lib/db/database";

const sessionCookie = "letana_admin";
const sessionSeconds = 8 * 60 * 60;

export function isAdminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD?.trim());
}

function tokenHash(token: string, password: string) {
  return createHmac("sha256", password).update(token).digest("hex");
}

export async function signInAdmin(password: string) {
  const expected = process.env.ADMIN_PASSWORD?.trim();
  if (!expected) return false;

  const requestHeaders = await headers();
  const ip = requestHeaders
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const clientKey = process.env.VERCEL && ip && isIP(ip) ? ip : "local";
  const db = await getDatabase();
  const {
    rows: [rate],
  } = await db.query<{ attempts: number }>(
    `INSERT INTO admin_login_attempts (client_key, attempts, expires_at)
      VALUES ($1, 1, now() + interval '15 minutes')
      ON CONFLICT (client_key) DO UPDATE
      SET attempts = CASE WHEN admin_login_attempts.expires_at < now()
        THEN 1 ELSE LEAST(admin_login_attempts.attempts + 1, 9) END,
      expires_at = CASE WHEN admin_login_attempts.expires_at < now()
        THEN EXCLUDED.expires_at ELSE admin_login_attempts.expires_at END
      RETURNING attempts`,
    [clientKey],
  );
  const matches = timingSafeEqual(
    createHash("sha256").update(password).digest(),
    createHash("sha256").update(expected).digest(),
  );
  if (rate.attempts > 8 || !matches) return false;

  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (client) => {
    await client.query(
      "DELETE FROM admin_login_attempts WHERE client_key = $1 OR expires_at < now()",
      [clientKey],
    );
    await client.query("DELETE FROM admin_sessions WHERE expires_at < now()");
    await client.query(
      "INSERT INTO admin_sessions (token_hash, expires_at) VALUES ($1, now() + $2 * interval '1 second')",
      [tokenHash(token, expected), sessionSeconds],
    );
  });

  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    secure:
      Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: sessionSeconds,
  });
  return true;
}

export async function isAdminSignedIn() {
  const password = process.env.ADMIN_PASSWORD?.trim();
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!password || !token || !/^[a-zA-Z0-9_-]{43}$/.test(token)) return false;

  const db = await getDatabase();
  const { rows } = await db.query(
    "SELECT 1 FROM admin_sessions WHERE token_hash = $1 AND expires_at > now()",
    [tokenHash(token, password)],
  );
  return rows.length === 1;
}

export async function requireAdmin() {
  if (!(await isAdminSignedIn())) redirect("/admin");
}

export async function signOutAdmin() {
  const store = await cookies();
  const token = store.get(sessionCookie)?.value;
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (token && password) {
    const db = await getDatabase();
    await db.query("DELETE FROM admin_sessions WHERE token_hash = $1", [
      tokenHash(token, password),
    ]);
  }
  store.delete(sessionCookie);
}
