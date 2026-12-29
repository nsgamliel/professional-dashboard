/** Who is signed in. Kept apart from the dashboard's data, and never part of the history. */
import { and, eq, gt, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { loginSessions } from "./schema";
import { randomSecret, sha256 } from "./secrets";

export const SESSION_DAYS = 30;

const now = () => new Date().toISOString();

/** Returns the secret for the cookie. The database keeps only its hash, which can't be used to sign in. */
export async function startSession(db: D1Database) {
  const secret = randomSecret();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const orm = drizzle(db);
  await orm.batch([
    orm.delete(loginSessions).where(lte(loginSessions.expiresAt, now())),
    orm
      .insert(loginSessions)
      .values({ secretHash: await sha256(secret), createdAt: now(), expiresAt }),
  ]);
  return secret;
}

export async function isSignedIn(db: D1Database, secret: string | undefined) {
  if (!secret) return false;
  const found = await drizzle(db)
    .select({ expiresAt: loginSessions.expiresAt })
    .from(loginSessions)
    .where(
      and(eq(loginSessions.secretHash, await sha256(secret)), gt(loginSessions.expiresAt, now())),
    )
    .get();
  return found !== undefined;
}

/** Signs out every device, so one button also covers a lost phone. */
export async function endAllSessions(db: D1Database) {
  await drizzle(db).delete(loginSessions);
}
