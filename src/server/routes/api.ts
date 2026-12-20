import fs from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config, resolveSafePath } from '../config.ts';
import { getDb } from '../db/index.ts';
import { sanitizeUser } from '../db/types.ts';
import { analyzeInvestigationDocuments, buildSilenceMatrix } from '../services/analyzer.ts';
import { requireAuth, type AuthenticatedRequest } from '../services/auth.ts';
import { createDemoInvestigationForUser } from '../services/demoData.ts';
import {
  computeSha256,
  extractDocumentContent,
  validateUploadFile,
} from '../services/extractor.ts';
import { generateInvestigationPdf } from '../services/pdfReport.ts';
import {
  clearSessionCookie,
  createRateLimiter,
  evaluatePasswordStrength,
  generateId,
  generateOpaqueToken,
  generateReferenceCode,
  getClientIp,
  hashPassword,
  hashToken,
  setSessionCookie,
  verifyPassword,
} from '../services/security.ts';

export const apiRouter = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxFileSizeBytes,
    files: config.maxFilesPerUpload,
  },
});

// Rate limiters
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
});

const contactLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'contact',
  message: 'Too many contact submissions. Please try again later.',
});

const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 240,
  keyPrefix: 'api',
  message: 'Request rate limit reached. Please slow down briefly.',
});

apiRouter.use(apiLimiter);

function paramId(req: Request, key = 'id'): string {
  const val = req.params[key];
  return typeof val === 'string' ? val.trim() : '';
}

function handleZodError(res: Response, err: z.ZodError): void {
  const first = err.issues[0];
  res.status(400).json({
    error: first ? `${first.path.join('.') || 'field'}: ${first.message}` : 'Invalid request payload.',
    issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  });
}

// ---------- Public Health & Contact ----------

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    dbDriver: getDb().driver,
    geminiAvailable: config.hasGeminiKey,
    analysisModes: config.hasGeminiKey ? ['deterministic', 'gemini'] : ['deterministic'],
    maxUploadMb: Math.round(config.maxFileSizeBytes / (1024 * 1024)),
    devResetPreviewEnabled: config.devShowResetToken,
  });
});

const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  workEmail: z.string().trim().email().max(160),
  organization: z.string().trim().max(160).optional().default(''),
  message: z.string().trim().min(10).max(2000),
});

apiRouter.post('/contact', contactLimiter, (req: Request, res: Response) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const inquiry = db.createContactInquiry({
    id: generateId(),
    ...parsed.data,
  });
  db.logAudit({
    id: generateId(),
    userId: null,
    action: 'CONTACT_INQUIRY_SUBMITTED',
    entityType: 'contact_inquiry',
    entityId: inquiry.id,
    details: `Inquiry received from ${inquiry.organization || 'individual'}.`,
    ipAddress: getClientIp(req),
  });
  res.status(201).json({
    message: 'Thank you. Your inquiry has been recorded securely.',
    id: inquiry.id,
  });
});

// ---------- Authentication ----------

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.string().trim().email('Enter a valid work email').max(160),
    organization: z.string().trim().max(160).optional().default(''),
    roleTitle: z.string().trim().max(100).optional().default('Investigator'),
    password: z.string().min(8).max(128),
    confirmPassword: z.string(),
    acceptedTerms: z.literal(true, {
      message: 'You must accept the terms and privacy notice.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

apiRouter.post('/auth/register', authLimiter, (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const strength = evaluatePasswordStrength(parsed.data.password);
  if (!strength.valid) {
    res.status(400).json({
      error: 'Password must be at least 8 characters and include letters and numbers.',
    });
    return;
  }

  const db = getDb();
  const existing = db.getUserByEmail(parsed.data.email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const user = db.createUser({
    id: generateId(),
    email: parsed.data.email,
    passwordHash: hashPassword(parsed.data.password),
    fullName: parsed.data.fullName,
    organization: parsed.data.organization,
    roleTitle: parsed.data.roleTitle,
  });

  // Generate expiring email verification token
  const verifyRaw = generateOpaqueToken();
  db.createAuthToken({
    id: generateId(),
    userId: user.id,
    purpose: 'email_verify',
    tokenHash: hashToken(verifyRaw),
    expiresAt: new Date(Date.now() + config.verifyTokenTtlMs).toISOString(),
  });

  // Issue session
  const rawToken = generateOpaqueToken();
  const ttlMs = config.sessionTtlMs;
  const session = db.createSession({
    id: generateId(),
    userId: user.id,
    tokenHash: hashToken(rawToken),
    userAgent: String(req.headers['user-agent'] || ''),
    ipAddress: getClientIp(req),
    rememberMe: false,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  });

  setSessionCookie(res, rawToken, ttlMs);

  db.createNotification({
    id: generateId(),
    userId: user.id,
    title: 'Welcome to TRUTHTRACE AI',
    message:
      'Your workspace is ready. Create an investigation or load the fictional 3-document delivery demo from your dashboard.',
    kind: 'success',
  });

  db.logAudit({
    id: generateId(),
    userId: user.id,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: user.id,
    details: 'Account created and initial session issued.',
    ipAddress: getClientIp(req),
  });

  res.status(201).json({
    user: sanitizeUser(user),
    sessionId: session.id,
    token: rawToken,
    ...(config.devShowResetToken ? { devVerificationToken: verifyRaw } : {}),
  });
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().optional().default(false),
});

apiRouter.post('/auth/login', authLimiter, (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const user = db.getUserByEmail(parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    db.logAudit({
      id: generateId(),
      userId: user?.id || null,
      action: 'LOGIN_FAILED',
      entityType: 'session',
      details: `Failed sign-in attempt for ${parsed.data.email.toLowerCase()}.`,
      ipAddress: getClientIp(req),
    });
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const rawToken = generateOpaqueToken();
  const ttlMs = parsed.data.rememberMe ? config.rememberMeTtlMs : config.sessionTtlMs;
  const session = db.createSession({
    id: generateId(),
    userId: user.id,
    tokenHash: hashToken(rawToken),
    userAgent: String(req.headers['user-agent'] || ''),
    ipAddress: getClientIp(req),
    rememberMe: parsed.data.rememberMe,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  });

  setSessionCookie(res, rawToken, ttlMs);

  db.logAudit({
    id: generateId(),
    userId: user.id,
    action: 'LOGIN_SUCCESS',
    entityType: 'session',
    entityId: session.id,
    details: parsed.data.rememberMe ? 'Signed in (30-day session).' : 'Signed in (24-hour session).',
    ipAddress: getClientIp(req),
  });

  res.json({
    user: sanitizeUser(user),
    sessionId: session.id,
    token: rawToken,
  });
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  db.revokeSessionByTokenHash(req.auth!.session.tokenHash);
  clearSessionCookie(res);
  db.logAudit({
    id: generateId(),
    userId: req.auth!.user.id,
    action: 'LOGOUT',
    entityType: 'session',
    entityId: req.auth!.session.id,
    details: 'Session invalidated on server.',
    ipAddress: getClientIp(req),
  });
  res.json({ message: 'Signed out successfully.' });
});

const forgotSchema = z.object({
  email: z.string().trim().email().max(160),
});

apiRouter.post('/auth/forgot-password', authLimiter, (req: Request, res: Response) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const user = db.getUserByEmail(parsed.data.email);
  let devResetToken: string | undefined;

  if (user) {
    const raw = generateOpaqueToken();
    db.createAuthToken({
      id: generateId(),
      userId: user.id,
      purpose: 'password_reset',
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + config.resetTokenTtlMs).toISOString(),
    });
    db.logAudit({
      id: generateId(),
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'auth_token',
      details: 'Expiring password reset token generated.',
      ipAddress: getClientIp(req),
    });
    if (config.devShowResetToken) {
      devResetToken = raw;
    }
  }

  // Generic response avoids account enumeration
  res.json({
    message:
      'If an account matches that email, an expiring password reset link has been generated.',
    ...(config.devShowResetToken && devResetToken ? { devResetToken } : {}),
  });
});

const resetSchema = z
  .object({
    token: z.string().trim().min(10),
    password: z.string().min(8).max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

apiRouter.post('/auth/reset-password', authLimiter, (req: Request, res: Response) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const strength = evaluatePasswordStrength(parsed.data.password);
  if (!strength.valid) {
    res.status(400).json({
      error: 'Password must be at least 8 characters and include letters and numbers.',
    });
    return;
  }

  const db = getDb();
  const record = db.getValidAuthToken(hashToken(parsed.data.token), 'password_reset');
  if (!record) {
    res.status(400).json({ error: 'This reset token is invalid or has expired.' });
    return;
  }

  db.updateUserProfile(record.userId, { passwordHash: hashPassword(parsed.data.password) });
  db.markAuthTokenUsed(record.id);
  db.revokeAllUserSessions(record.userId);

  db.logAudit({
    id: generateId(),
    userId: record.userId,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'user',
    entityId: record.userId,
    details: 'Password changed via reset token; all prior sessions revoked.',
    ipAddress: getClientIp(req),
  });

  res.json({ message: 'Password updated successfully. Please sign in with your new password.' });
});

apiRouter.post('/auth/verify-email', (req: Request, res: Response) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token) {
    res.status(400).json({ error: 'Verification token is required.' });
    return;
  }
  const db = getDb();
  const record = db.getValidAuthToken(hashToken(token), 'email_verify');
  if (!record) {
    res.status(400).json({ error: 'This verification token is invalid or has expired.' });
    return;
  }
  db.updateUserProfile(record.userId, { emailVerified: true });
  db.markAuthTokenUsed(record.id);
  db.logAudit({
    id: generateId(),
    userId: record.userId,
    action: 'EMAIL_VERIFIED',
    entityType: 'user',
    entityId: record.userId,
    details: 'Email verification confirmed.',
    ipAddress: getClientIp(req),
  });
  res.json({ message: 'Email address verified successfully.' });
});

// ---------- Authenticated Profile & Security ----------

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    user: req.auth!.user,
    sessionId: req.auth!.session.id,
    geminiAvailable: config.hasGeminiKey,
  });
});

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  organization: z.string().trim().max(160).optional(),
  roleTitle: z.string().trim().max(100).optional(),
  preferences: z
    .object({
      defaultAnalysisMode: z.enum(['deterministic', 'gemini']).optional(),
      notifyOnAnalysisComplete: z.boolean().optional(),
      notifyOnContradiction: z.boolean().optional(),
      compactTables: z.boolean().optional(),
    })
    .optional(),
});

apiRouter.patch('/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const current = req.auth!.user;
  const nextPrefs = parsed.data.preferences
    ? { ...current.preferences, ...parsed.data.preferences }
    : undefined;

  const updated = db.updateUserProfile(current.id, {
    fullName: parsed.data.fullName,
    organization: parsed.data.organization,
    roleTitle: parsed.data.roleTitle,
    preferencesJson: nextPrefs ? JSON.stringify(nextPrefs) : undefined,
  });

  db.logAudit({
    id: generateId(),
    userId: current.id,
    action: 'PROFILE_UPDATED',
    entityType: 'user',
    entityId: current.id,
    details: 'Account profile or workspace preferences updated.',
    ipAddress: getClientIp(req),
  });

  res.json({ user: updated ? sanitizeUser(updated) : current });
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

apiRouter.post('/auth/change-password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const user = db.getUserById(req.auth!.user.id);
  if (!user || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  const strength = evaluatePasswordStrength(parsed.data.newPassword);
  if (!strength.valid) {
    res.status(400).json({
      error: 'New password must be at least 8 characters and include letters and numbers.',
    });
    return;
  }

  db.updateUserProfile(user.id, { passwordHash: hashPassword(parsed.data.newPassword) });
  db.revokeAllUserSessions(user.id, req.auth!.session.id);

  db.logAudit({
    id: generateId(),
    userId: user.id,
    action: 'PASSWORD_CHANGED',
    entityType: 'user',
    entityId: user.id,
    details: 'Password changed; other active sessions revoked.',
    ipAddress: getClientIp(req),
  });

  res.json({ message: 'Password updated and other sessions revoked.' });
});

apiRouter.post(
  '/auth/request-email-verification',
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const raw = generateOpaqueToken();
    db.createAuthToken({
      id: generateId(),
      userId: req.auth!.user.id,
      purpose: 'email_verify',
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + config.verifyTokenTtlMs).toISOString(),
    });
    res.json({
      message: 'Verification token generated.',
      ...(config.devShowResetToken ? { devVerificationToken: raw } : {}),
    });
  },
);

apiRouter.get('/auth/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const sessions = db.listUserSessions(req.auth!.user.id).map((s) => ({
    id: s.id,
    userAgent: s.userAgent,
    ipAddress: s.ipAddress,
    rememberMe: s.rememberMe,
    createdAt: s.createdAt,
    lastSeenAt: s.lastSeenAt,
    expiresAt: s.expiresAt,
    isCurrent: s.id === req.auth!.session.id,
  }));
  res.json({ sessions });
});

apiRouter.delete('/auth/sessions/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const revoked = db.revokeSessionById(paramId(req), req.auth!.user.id);
  if (!revoked) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  res.json({ message: 'Session revoked.' });
});

apiRouter.post(
  '/auth/sessions/revoke-others',
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const count = db.revokeAllUserSessions(req.auth!.user.id, req.auth!.session.id);
    db.logAudit({
      id: generateId(),
      userId: req.auth!.user.id,
      action: 'SESSIONS_REVOKED',
      entityType: 'session',
      details: `Revoked ${count} other active session(s).`,
      ipAddress: getClientIp(req),
    });
    res.json({ message: `Revoked ${count} other session(s).`, revokedCount: count });
  },
);

apiRouter.get('/auth/audit-logs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const limit = Number(req.query.limit || 30);
  res.json({ items: getDb().listAuditLogs(req.auth!.user.id, limit) });
});

apiRouter.get('/account/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const data = getDb().exportUserData(req.auth!.user.id);
  res.setHeader('Content-Disposition', 'attachment; filename="truthtrace-account-export.json"');
  res.json(data);
});

apiRouter.delete('/account', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const db = getDb();
  const user = db.getUserById(req.auth!.user.id);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(400).json({ error: 'Please confirm your current password to delete your account.' });
    return;
  }

  // Safely unlink stored documents and reports belonging to the user
  const docs = db.listDocuments(user.id);
  for (const d of docs) {
    try {
      const safe = resolveSafePath(config.uploadDir, d.storageKey);
      if (fs.existsSync(safe)) fs.unlinkSync(safe);
    } catch {
      // ignore missing file during account cleanup
    }
  }
  const reports = db.listReports(user.id);
  for (const r of reports) {
    try {
      const safe = resolveSafePath(config.reportDir, r.storageKey);
      if (fs.existsSync(safe)) fs.unlinkSync(safe);
    } catch {
      // ignore missing file during account cleanup
    }
  }

  db.deleteUser(user.id);
  clearSessionCookie(res);
  res.json({ message: 'Your account and associated records have been deleted.' });
});

// ---------- Dashboard & Demo ----------

apiRouter.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json(getDb().getDashboardSummary(req.auth!.user.id));
});

apiRouter.post('/demo/load', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const db = getDb();
    const { investigationId } = await createDemoInvestigationForUser(
      db,
      req.auth!.user.id,
      getClientIp(req),
    );
    const inv = db.getInvestigationById(investigationId, req.auth!.user.id);
    res.status(201).json({ investigation: inv });
  } catch (err) {
    console.error('[demo/load] error:', err);
    res.status(500).json({ error: 'Unable to load demo investigation.' });
  }
});

// ---------- Investigations ----------

const investigationSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).optional().default(''),
  category: z.string().trim().min(2).max(100).optional().default('General Statement Review'),
  status: z.enum(['draft', 'active', 'under_review', 'completed', 'archived']).optional(),
});

apiRouter.get('/investigations', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const limit = Number(req.query.limit || 20);
  const offset = Number(req.query.offset || 0);
  res.json(getDb().listInvestigations(req.auth!.user.id, { search, status, limit, offset }));
});

apiRouter.post('/investigations', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = investigationSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const inv = db.createInvestigation({
    id: generateId(),
    userId: req.auth!.user.id,
    title: parsed.data.title,
    referenceCode: generateReferenceCode(),
    description: parsed.data.description,
    category: parsed.data.category,
    status: parsed.data.status || 'draft',
  });

  db.logAudit({
    id: generateId(),
    userId: req.auth!.user.id,
    investigationId: inv.id,
    action: 'INVESTIGATION_CREATED',
    entityType: 'investigation',
    entityId: inv.id,
    details: `Created investigation "${inv.title}" (${inv.referenceCode}).`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ investigation: inv });
});

apiRouter.get('/investigations/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const userId = req.auth!.user.id;
  const inv = db.getInvestigationById(paramId(req), userId);
  if (!inv) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }

  const documents = db.listDocuments(userId, { investigationId: inv.id });
  const claims = db.listClaims(userId, inv.id);
  const findings = db.listFindings(userId, { investigationId: inv.id });
  const timelineEvents = db.listTimelineEvents(userId, inv.id);
  const reviews = db.listHumanReviews(userId, { investigationId: inv.id });
  const reports = db.listReports(userId, inv.id);

  res.json({
    investigation: inv,
    documents: documents.map(({ extractedText: _t, ...rest }) => rest),
    claims,
    findings,
    timelineEvents,
    reviews,
    reports,
  });
});

apiRouter.patch('/investigations/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = investigationSchema.partial().safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const updated = db.updateInvestigation(paramId(req), req.auth!.user.id, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }

  db.logAudit({
    id: generateId(),
    userId: req.auth!.user.id,
    investigationId: updated.id,
    action: 'INVESTIGATION_UPDATED',
    entityType: 'investigation',
    entityId: updated.id,
    details: `Updated investigation status/details (${updated.status}).`,
    ipAddress: getClientIp(req),
  });

  res.json({ investigation: updated });
});

apiRouter.delete('/investigations/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const userId = req.auth!.user.id;
  const id = paramId(req);
  const inv = db.getInvestigationById(id, userId);
  if (!inv) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }

  const docs = db.listDocuments(userId, { investigationId: id });
  for (const d of docs) {
    try {
      const safe = resolveSafePath(config.uploadDir, d.storageKey);
      if (fs.existsSync(safe)) fs.unlinkSync(safe);
    } catch {
      // ignore missing file
    }
  }
  const reports = db.listReports(userId, id);
  for (const r of reports) {
    try {
      const safe = resolveSafePath(config.reportDir, r.storageKey);
      if (fs.existsSync(safe)) fs.unlinkSync(safe);
    } catch {
      // ignore missing file
    }
  }

  db.deleteInvestigation(id, userId);
  db.logAudit({
    id: generateId(),
    userId,
    action: 'INVESTIGATION_DELETED',
    entityType: 'investigation',
    entityId: id,
    details: `Deleted investigation "${inv.title}".`,
    ipAddress: getClientIp(req),
  });

  res.json({ message: 'Investigation deleted.' });
});

// ---------- Document Upload & Library ----------

apiRouter.post(
  '/investigations/:id/documents',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    upload.array('files', config.maxFilesPerUpload)(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: `File exceeds the ${Math.round(config.maxFileSizeBytes / (1024 * 1024))} MB size limit.`,
          });
          return;
        }
        res.status(400).json({ error: `Upload error: ${err.message}` });
        return;
      }
      if (err) {
        res.status(400).json({ error: 'Unable to process uploaded files.' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const userId = req.auth!.user.id;
    const investigationId = paramId(req);
    const inv = db.getInvestigationById(investigationId, userId);
    if (!inv) {
      res.status(404).json({ error: 'Investigation not found.' });
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Please select at least one PDF, DOCX, or TXT file.' });
      return;
    }

    const uploaded: Array<Record<string, unknown>> = [];
    const rejected: Array<{ filename: string; error: string }> = [];
    const duplicates: Array<{ filename: string; existingDocumentId: string }> = [];

    for (const file of files) {
      const safeOriginalName = file.originalname.replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 140);
      const check = validateUploadFile({
        originalName: safeOriginalName,
        mimeType: file.mimetype,
        buffer: file.buffer,
      });

      if (!check.ok) {
        rejected.push({ filename: safeOriginalName, error: check.error });
        continue;
      }

      const sha = computeSha256(file.buffer);
      const duplicate = db.findDocumentByHash(investigationId, userId, sha);
      if (duplicate) {
        duplicates.push({ filename: safeOriginalName, existingDocumentId: duplicate.id });
        continue;
      }

      const storageKey = `${generateId()}${check.extension}`;
      const targetPath = resolveSafePath(config.uploadDir, storageKey);
      const docId = generateId();

      try {
        const extracted = await extractDocumentContent({
          filePath: targetPath,
          extension: check.extension,
          buffer: file.buffer,
        });

        const docRecord = db.createDocument({
          id: docId,
          investigationId,
          userId,
          originalFilename: safeOriginalName,
          storageKey,
          mimeType: check.normalizedMime,
          fileExtension: check.extension,
          fileSizeBytes: file.buffer.length,
          sha256Hash: extracted.sha256Hash,
          pageCount: extracted.pageCount,
          extractionStatus: 'extracted',
          extractionLog: extracted.extractionLog,
          extractedText: extracted.fullText,
          sourceLabel: safeOriginalName,
        });

        db.saveDocumentPages(
          docId,
          extracted.pages.map((p) => ({
            id: generateId(),
            pageNumber: p.pageNumber,
            textContent: p.textContent,
          })),
        );

        const { extractedText: _omit, ...safeDoc } = docRecord;
        uploaded.push(safeDoc);

        db.logAudit({
          id: generateId(),
          userId,
          investigationId,
          action: 'DOCUMENT_UPLOADED',
          entityType: 'document',
          entityId: docId,
          details: `Uploaded and extracted "${safeOriginalName}" (${extracted.pageCount} page(s)).`,
          ipAddress: getClientIp(req),
        });
      } catch (err) {
        // Safely store failure metadata without crashing batch upload
        if (fs.existsSync(targetPath)) {
          try {
            fs.unlinkSync(targetPath);
          } catch {
            // ignore cleanup error
          }
        }
        rejected.push({
          filename: safeOriginalName,
          error: `Extraction failed: ${err instanceof Error ? err.message : 'Unable to parse file.'}`,
        });
      }
    }

    if (uploaded.length > 0 && inv.status === 'draft') {
      db.updateInvestigation(investigationId, userId, { status: 'active' });
    }

    const statusCode = uploaded.length > 0 ? 201 : rejected.length > 0 ? 400 : 409;
    res.status(statusCode).json({
      uploaded,
      duplicates,
      rejected,
    });
  },
);

apiRouter.get('/investigations/:id/documents', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const inv = db.getInvestigationById(paramId(req), req.auth!.user.id);
  if (!inv) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }
  const docs = db.listDocuments(req.auth!.user.id, { investigationId: inv.id });
  res.json({ items: docs.map(({ extractedText: _t, ...rest }) => rest) });
});

apiRouter.get('/documents', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const investigationId =
    typeof req.query.investigationId === 'string' ? req.query.investigationId : undefined;
  const docs = getDb().listDocuments(req.auth!.user.id, { investigationId, search, status });
  res.json({ items: docs.map(({ extractedText: _t, ...rest }) => rest) });
});

apiRouter.get('/documents/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const doc = db.getDocumentById(paramId(req), req.auth!.user.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const pages = db.getDocumentPages(doc.id, req.auth!.user.id);
  const claims = db
    .listClaims(req.auth!.user.id, doc.investigationId)
    .filter((c) => c.documentId === doc.id);
  res.json({ document: doc, pages, claims });
});

apiRouter.delete('/documents/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const deleted = db.deleteDocument(paramId(req), req.auth!.user.id);
  if (!deleted) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  try {
    const safe = resolveSafePath(config.uploadDir, deleted.storageKey);
    if (fs.existsSync(safe)) fs.unlinkSync(safe);
  } catch {
    // ignore missing file
  }
  db.logAudit({
    id: generateId(),
    userId: req.auth!.user.id,
    investigationId: deleted.investigationId,
    action: 'DOCUMENT_DELETED',
    entityType: 'document',
    entityId: deleted.id,
    details: `Deleted document "${deleted.originalFilename}".`,
    ipAddress: getClientIp(req),
  });
  res.json({ message: 'Document deleted.' });
});

// ---------- Analysis, Silence Detector & Explorer ----------

const analyzeSchema = z.object({
  mode: z.enum(['deterministic', 'gemini']).optional().default('deterministic'),
});

apiRouter.post('/investigations/:id/analyze', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = analyzeSchema.safeParse(req.body || {});
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const userId = req.auth!.user.id;
  const investigationId = paramId(req);
  const inv = db.getInvestigationById(investigationId, userId);
  if (!inv) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }

  const docs = db.listDocuments(userId, { investigationId, status: 'extracted' });
  if (docs.length === 0) {
    res.status(400).json({ error: 'Upload at least one document before running analysis.' });
    return;
  }

  const docsWithPages = docs.map((doc) => ({
    doc,
    pages: db.getDocumentPages(doc.id, userId),
  }));

  try {
    const output = await analyzeInvestigationDocuments({
      docsWithPages,
      requestedMode: parsed.data.mode,
      isDemo: inv.isDemo,
    });

    db.replaceInvestigationAnalysis(investigationId, userId, {
      mode: output.mode,
      claims: output.claims,
      findings: output.findings,
      timelineEvents: output.timelineEvents,
    });

    const contradictionCount = output.findings.filter(
      (f) => f.classification === 'potential_contradiction',
    ).length;
    const gapCount = output.findings.filter((f) => f.classification === 'information_gap').length;

    db.logAudit({
      id: generateId(),
      userId,
      investigationId,
      action: 'ANALYSIS_COMPLETED',
      entityType: 'investigation',
      entityId: investigationId,
      details: `Mode: ${output.mode}. Claims: ${output.claims.length}. Contradictions: ${contradictionCount}. Gaps: ${gapCount}. Unverified excerpts rejected: ${output.rejectedUnverifiedExcerpts}.`,
      ipAddress: getClientIp(req),
    });

    if (req.auth!.user.preferences.notifyOnAnalysisComplete) {
      db.createNotification({
        id: generateId(),
        userId,
        investigationId,
        title: `Analysis complete: ${inv.referenceCode}`,
        message: `${output.claims.length} claim(s) extracted, ${contradictionCount} potential contradiction(s), and ${gapCount} Silence Detector gap(s) identified.`,
        kind: contradictionCount > 0 ? 'warning' : 'success',
      });
    }

    res.json({
      mode: output.mode,
      notes: output.notes,
      claimsCount: output.claims.length,
      findingsCount: output.findings.length,
      contradictionCount,
      gapCount,
      rejectedUnverifiedExcerpts: output.rejectedUnverifiedExcerpts,
    });
  } catch (err) {
    console.error('[analyze] error:', err);
    res.status(500).json({ error: 'Analysis failed while processing documents.' });
  }
});

apiRouter.get('/investigations/:id/silence', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const userId = req.auth!.user.id;
  const inv = db.getInvestigationById(paramId(req), userId);
  if (!inv) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }
  const documents = db.listDocuments(userId, { investigationId: inv.id });
  const claims = db.listClaims(userId, inv.id);
  const findings = db.listFindings(userId, { investigationId: inv.id });
  const matrix = buildSilenceMatrix({ documents, claims, findings });
  res.json({
    investigation: inv,
    documents: documents.map(({ extractedText: _t, ...rest }) => rest),
    matrix,
    gaps: findings.filter((f) => f.classification === 'information_gap'),
  });
});

apiRouter.get('/investigations/:id/explorer', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const userId = req.auth!.user.id;
  const inv = db.getInvestigationById(paramId(req), userId);
  if (!inv) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }
  const documents = db.listDocuments(userId, { investigationId: inv.id });
  const claims = db.listClaims(userId, inv.id);
  const findings = db.listFindings(userId, { investigationId: inv.id });

  const chains = findings.map((f) => ({
    findingId: f.id,
    title: f.title,
    classification: f.classification,
    humanDecision: f.humanDecision,
    dimension: f.dimension,
    links: (f.evidenceReferences || []).map((ref) => {
      const claim = claims.find((c) => c.id === ref.claimId) || null;
      const doc = documents.find((d) => d.id === ref.documentId) || null;
      return {
        slot: ref.slot,
        documentId: ref.documentId,
        documentName: doc?.originalFilename || ref.documentName || 'Document',
        claimId: claim?.id || null,
        claimText: claim?.claimText || null,
        pageNumber: ref.pageNumber,
        paragraphIndex: ref.paragraphIndex,
        exactExcerpt: ref.exactExcerpt,
        verifiedSubstring: ref.verifiedSubstring,
      };
    }),
  }));

  res.json({
    investigation: inv,
    documents: documents.map(({ extractedText: _t, ...rest }) => rest),
    claims,
    findings,
    chains,
  });
});

// ---------- Findings & Human Reviews ----------

apiRouter.get('/findings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const investigationId =
    typeof req.query.investigationId === 'string' ? req.query.investigationId : undefined;
  const classification =
    typeof req.query.classification === 'string' ? req.query.classification : undefined;
  const reviewStatus =
    typeof req.query.reviewStatus === 'string' ? req.query.reviewStatus : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  res.json({
    items: getDb().listFindings(req.auth!.user.id, {
      investigationId,
      classification,
      reviewStatus,
      search,
    }),
  });
});

apiRouter.get('/findings/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const finding = db.getFindingById(paramId(req), req.auth!.user.id);
  if (!finding) {
    res.status(404).json({ error: 'Finding not found.' });
    return;
  }
  const reviews = db.listHumanReviews(req.auth!.user.id, { findingId: finding.id });
  res.json({ finding, reviews });
});

const reviewSchema = z.object({
  decision: z.enum(['confirmed', 'rejected', 'reclassified', 'further_investigation']),
  overrideClassification: z
    .enum([
      'potential_contradiction',
      'consistent',
      'information_gap',
      'partial_match',
      'needs_human_review',
    ])
    .nullable()
    .optional()
    .default(null),
  notes: z.string().trim().max(1500).optional().default(''),
});

apiRouter.post('/findings/:id/reviews', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed.error);

  const db = getDb();
  const userId = req.auth!.user.id;
  const finding = db.getFindingById(paramId(req), userId);
  if (!finding) {
    res.status(404).json({ error: 'Finding not found.' });
    return;
  }

  if (parsed.data.decision === 'reclassified' && !parsed.data.overrideClassification) {
    res.status(400).json({ error: 'Select a new classification when reclassifying a finding.' });
    return;
  }

  const review = db.createHumanReview({
    id: generateId(),
    findingId: finding.id,
    investigationId: finding.investigationId,
    reviewerId: userId,
    decision: parsed.data.decision,
    overrideClassification: parsed.data.overrideClassification,
    notes: parsed.data.notes,
  });

  if (!review) {
    res.status(404).json({ error: 'Unable to record review decision.' });
    return;
  }

  db.logAudit({
    id: generateId(),
    userId,
    investigationId: finding.investigationId,
    action: 'FINDING_REVIEWED',
    entityType: 'finding',
    entityId: finding.id,
    details: `Human decision: ${review.decision}${review.overrideClassification ? ` -> ${review.overrideClassification}` : ''}.`,
    ipAddress: getClientIp(req),
  });

  const updatedFinding = db.getFindingById(finding.id, userId);
  res.status(201).json({ review, finding: updatedFinding });
});

apiRouter.get('/reviews', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const investigationId =
    typeof req.query.investigationId === 'string' ? req.query.investigationId : undefined;
  res.json({ items: getDb().listHumanReviews(req.auth!.user.id, { investigationId }) });
});

apiRouter.get('/timeline', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const investigationId =
    typeof req.query.investigationId === 'string' ? req.query.investigationId : undefined;
  res.json({ items: getDb().listTimelineEvents(req.auth!.user.id, investigationId) });
});

// ---------- PDF Reports ----------

apiRouter.post('/investigations/:id/reports', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const userId = req.auth!.user.id;
  const inv = db.getInvestigationById(paramId(req), userId);
  if (!inv) {
    res.status(404).json({ error: 'Investigation not found.' });
    return;
  }

  try {
    const documents = db.listDocuments(userId, { investigationId: inv.id });
    const claims = db.listClaims(userId, inv.id);
    const findings = db.listFindings(userId, { investigationId: inv.id });
    const reviews = db.listHumanReviews(userId, { investigationId: inv.id });

    const generated = await generateInvestigationPdf({
      investigation: inv,
      documents,
      claims,
      findings,
      reviews,
      author: req.auth!.user,
    });

    const report = db.createReport({
      id: generateId(),
      investigationId: inv.id,
      userId,
      title: generated.reportTitle,
      storageKey: generated.storageKey,
      fileSizeBytes: generated.fileSizeBytes,
      findingCount: findings.length,
      contradictionCount: findings.filter((f) => f.classification === 'potential_contradiction').length,
      gapCount: findings.filter((f) => f.classification === 'information_gap').length,
      analysisMode: inv.lastAnalysisMode || 'deterministic',
    });

    db.logAudit({
      id: generateId(),
      userId,
      investigationId: inv.id,
      action: 'REPORT_GENERATED',
      entityType: 'report',
      entityId: report.id,
      details: `Generated PDF report (${Math.max(1, Math.round(report.fileSizeBytes / 1024))} KB).`,
      ipAddress: getClientIp(req),
    });

    db.createNotification({
      id: generateId(),
      userId,
      investigationId: inv.id,
      title: 'PDF report ready',
      message: `${report.title} has been generated and is ready to download.`,
      kind: 'success',
    });

    res.status(201).json({ report });
  } catch (err) {
    console.error('[reports] generate error:', err);
    res.status(500).json({ error: 'Failed to generate PDF report.' });
  }
});

apiRouter.get('/reports', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const investigationId =
    typeof req.query.investigationId === 'string' ? req.query.investigationId : undefined;
  res.json({ items: getDb().listReports(req.auth!.user.id, investigationId) });
});

apiRouter.get('/reports/:id/download', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const report = db.getReportById(paramId(req), req.auth!.user.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  let filePath: string;
  try {
    filePath = resolveSafePath(config.reportDir, report.storageKey);
  } catch {
    res.status(400).json({ error: 'Invalid report path.' });
    return;
  }

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Report file is no longer available on disk.' });
    return;
  }

  const downloadName = report.title.replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 100) + '.pdf';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
  fs.createReadStream(filePath).pipe(res);
});

apiRouter.delete('/reports/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const deleted = db.deleteReport(paramId(req), req.auth!.user.id);
  if (!deleted) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  try {
    const safe = resolveSafePath(config.reportDir, deleted.storageKey);
    if (fs.existsSync(safe)) fs.unlinkSync(safe);
  } catch {
    // ignore missing file
  }
  res.json({ message: 'Report deleted.' });
});

// ---------- Notifications ----------

apiRouter.get('/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ items: getDb().listNotifications(req.auth!.user.id) });
});

apiRouter.patch('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const ok = getDb().markNotificationRead(paramId(req), req.auth!.user.id);
  if (!ok) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

apiRouter.post('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const count = getDb().markAllNotificationsRead(req.auth!.user.id);
  res.json({ ok: true, markedCount: count });
});
