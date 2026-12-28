import crypto from 'node:crypto';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { db } from './index.ts';
import { sessions, users, type UserRecord } from './schema.ts';
import { generateSessionToken, hashSessionToken } from '../lib/password.ts';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export class AuthConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthConflictError';
  }
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);
  return user ?? null;
}

export async function createOrClaimLocalUser(input: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<UserRecord> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanedName = input.name.trim();

  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    if (existing.passwordHash) {
      throw new AuthConflictError(
        'An account with this email already exists. Please sign in.',
      );
    }
    // Atomically allow a migrated passwordless account to set its password once.
    const [claimed] = await db
      .update(users)
      .set({
        passwordHash: input.passwordHash,
        displayName: cleanedName || existing.displayName,
      })
      .where(and(eq(users.id, existing.id), isNull(users.passwordHash)))
      .returning();

    if (!claimed) {
      throw new AuthConflictError(
        'An account with this email already exists. Please sign in.',
      );
    }
    return claimed;
  }

  const uid = `local:${crypto.randomUUID()}`;
  try {
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: cleanedName,
        passwordHash: input.passwordHash,
      })
      .returning();
    return created;
  } catch (error) {
    const err = error as { code?: string; cause?: { code?: string } };
    const code = err?.code ?? err?.cause?.code;
    if (code === '23505') {
      throw new AuthConflictError(
        'An account with this email already exists. Please sign in.',
      );
    }
    throw error;
  }
}

export async function createSession(userId: number): Promise<{ token: string; expiresAt: Date }> {
  const { raw, hash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await db.insert(sessions).values({
    userId,
    tokenHash: hash,
    expiresAt,
  });

  // Opportunistically purge expired sessions for hygiene (non-blocking)
  void db
    .delete(sessions)
    .where(lt(sessions.expiresAt, new Date()))
    .catch(() => {});

  return { token: raw, expiresAt };
}

export async function getUserBySessionToken(
  rawToken: string,
): Promise<UserRecord | null> {
  const hash = hashSessionToken(rawToken);
  const now = new Date();
  const [row] = await db
    .select({
      user: users,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hash), gt(sessions.expiresAt, now)))
    .limit(1);

  return row ? row.user : null;
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  const hash = hashSessionToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, hash));
}
