import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

export interface AdminSession {
  sub: string;
  email: string;
  role: string;
  name?: string;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET is required in production');
    }
    return new TextEncoder().encode(
      'local-dev-only-23residence-secret-change-in-prod'
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signToken(payload: AdminSession) {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(getSecretKey());
}

export async function verifyToken(token: string): Promise<AdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || !payload.email || !payload.role) {
      return null;
    }
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      role: String(payload.role),
      name: payload.name ? String(payload.name) : undefined,
    };
  } catch {
    return null;
  }
}

export async function requireAdmin(): Promise<AdminSession> {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin_token')?.value;
  if (!token) {
    throw new Error('UNAUTHORIZED');
  }
  const session = await verifyToken(token);
  if (!session) {
    throw new Error('UNAUTHORIZED');
  }
  return session;
}
