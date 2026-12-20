import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.ts';
import { getDb } from '../db/index.ts';
import type { SafeUser, SessionRecord } from '../db/types.ts';
import { sanitizeUser } from '../db/types.ts';
import { hashToken } from './security.ts';

export interface AuthenticatedRequest extends Request {
  auth?: {
    user: SafeUser;
    session: SessionRecord;
    rawToken: string;
    viaCookie: boolean;
  };
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookieToken = req.cookies?.[config.cookieName];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function verifyCookieOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with']) return true;

  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser direct API clients without Origin

  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
  try {
    const originHost = new URL(origin).host;
    const expectedHost = host.split(',')[0].trim();
    if (originHost === expectedHost) return true;
    return config.corsOrigins.includes(origin);
  } catch {
    return false;
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  if (viaCookie && !verifyCookieOrigin(req)) {
    res.status(403).json({ error: 'Request origin check failed.' });
    return;
  }

  const db = getDb();
  const tokenHash = hashToken(token);
  const session = db.getActiveSessionByTokenHash(tokenHash);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = db.getUserById(session.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }

  db.touchSession(session.id);

  req.auth = {
    user: sanitizeUser(user),
    session,
    rawToken: token,
    viaCookie,
  };
  next();
}
