import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { SignJWT, jwtVerify } from 'jose';
import type { UserRole } from '@lms/shared';

const scryptAsync = promisify(scrypt);

export interface AuthTokenPayload {
  sub: string;
  sessionId: string;
  email: string;
  role: UserRole;
}

export interface MediaTokenPayload {
  sub: string;
  sessionId: string;
  materialId: string;
  mode: 'stream' | 'download';
  uaHash?: string;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim() || 'dev-only-lms-secret-change-in-production';
  return new TextEncoder().encode(secret);
}

export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return timingSafeEqual(derived, keyBuf);
}

export async function signAccessToken(
  payload: AuthTokenPayload,
  ttlMinutes = 60 * 24 * 7,
): Promise<{ token: string; expiresAt: Date }> {
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
  const token = await new SignJWT({
    sid: payload.sessionId,
    email: payload.email,
    role: payload.role,
    typ: 'access',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(getSecretKey());
  return { token, expiresAt };
}

export async function verifyAccessToken(token: string): Promise<AuthTokenPayload> {
  const { payload } = await jwtVerify(token, getSecretKey());
  if (
    payload.typ !== 'access' ||
    !payload.sub ||
    typeof payload.sid !== 'string' ||
    typeof payload.email !== 'string' ||
    typeof payload.role !== 'string'
  ) {
    throw new Error('Invalid access token claims');
  }
  return {
    sub: payload.sub,
    sessionId: payload.sid,
    email: payload.email,
    role: payload.role as UserRole,
  };
}

export async function signMediaToken(
  payload: MediaTokenPayload,
  ttlSeconds = 90,
): Promise<{ token: string; expiresAt: Date }> {
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  const token = await new SignJWT({
    sid: payload.sessionId,
    mid: payload.materialId,
    mode: payload.mode,
    ...(payload.uaHash ? { uah: payload.uaHash } : {}),
    typ: 'media',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(getSecretKey());
  return { token, expiresAt };
}

export async function signOAuthState(payload: { returnTo: string }): Promise<string> {
  return new SignJWT({
    returnTo: payload.returnTo,
    typ: 'oauth_state',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(getSecretKey());
}

export async function verifyOAuthState(token: string): Promise<{ returnTo: string }> {
  const { payload } = await jwtVerify(token, getSecretKey());
  if (payload.typ !== 'oauth_state' || typeof payload.returnTo !== 'string') {
    throw new Error('Invalid OAuth state');
  }
  return { returnTo: payload.returnTo };
}

export * from './google.js';
export * from './public-origin.js';
export async function verifyMediaToken(token: string): Promise<MediaTokenPayload> {
  const { payload } = await jwtVerify(token, getSecretKey());
  if (
    payload.typ !== 'media' ||
    !payload.sub ||
    typeof payload.sid !== 'string' ||
    typeof payload.mid !== 'string' ||
    (payload.mode !== 'stream' && payload.mode !== 'download')
  ) {
    throw new Error('Invalid media token claims');
  }
  return {
    sub: payload.sub,
    sessionId: payload.sid,
    materialId: payload.mid,
    mode: payload.mode,
    ...(typeof payload.uah === 'string' ? { uaHash: payload.uah } : {}),
  };
}
