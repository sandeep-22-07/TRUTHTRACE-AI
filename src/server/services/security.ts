import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.ts';

const SCRYPT_KEY_LEN = 64;
const SCRYPT_COST = 16384;

export function generateId(): string {
  return crypto.randomUUID();
}

export function generateReferenceCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TT-${year}-${suffix}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LEN, { N: SCRYPT_COST }).toString('hex');
  return `scrypt$${SCRYPT_COST}$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt') return false;
  const cost = Number(parts[1]);
  const salt = parts[2];
  const expectedHex = parts[3];
  if (!Number.isFinite(cost) || !salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length, { N: cost });
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return crypto.createHmac('sha256', config.sessionSecret).update(token).digest('hex');
}

export function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
  valid: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  let score = 0;
  if (password.length >= 8) score += 1;
  else issues.push('Must be at least 8 characters');
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  else issues.push('Include both uppercase and lowercase letters');
  if (/\d/.test(password)) score += 1;
  else issues.push('Include at least one number');
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  else issues.push('Include at least one special character');

  const label =
    score >= 5 ? 'Strong' : score >= 4 ? 'Good' : score >= 3 ? 'Moderate' : 'Weak';
  const valid = password.length >= 8 && /[a-zA-Z]/.test(password) && /\d/.test(password);
  return { score, label, valid, issues };
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https:; frame-ancestors 'self' https://*.google.com https://*.googleusercontent.com https://*.run.app;",
  );
  next();
}

export function corsAllowlist(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (!origin) {
    return next();
  }

  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
  let sameOrigin = false;
  try {
    const parsed = new URL(origin);
    sameOrigin = Boolean(host) && parsed.host === host.split(',')[0].trim();
  } catch {
    sameOrigin = false;
  }

  if (sameOrigin || config.corsOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(opts: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const key = `${opts.keyPrefix}:${ip}`;
    const now = Date.now();

    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + opts.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    res.setHeader('X-RateLimit-Limit', String(opts.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(opts.maxRequests - bucket.count, 0)));

    if (bucket.count > opts.maxRequests) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: opts.message,
        retryAfterSeconds: retryAfter,
      });
      return;
    }

    next();
  };
}

export function getClientIp(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'local'
  );
}

/**
 * Strips control sequences and prompt-injection framing attempts from untrusted document text
 * prior to sending excerpts to an external LLM. Never modifies the original stored document text.
 */
export function sanitizeForLlmPrompt(rawText: string, maxChars = 18000): string {
  return rawText
    .replace(/\u0000/g, '')
    .replace(/<\/?(?:system|assistant|instruction|untrusted_document_evidence|tool_call)[^>]*>/gi, '')
    .slice(0, maxChars);
}

/**
 * Safe cookie attribute builder compliant with iframe preview environments.
 */
export function setSessionCookie(res: Response, token: string, ttlMs: number): void {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: ttlMs,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}
