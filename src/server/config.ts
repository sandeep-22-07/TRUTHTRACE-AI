import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeSessionSecret =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const dataRoot = path.resolve(process.cwd(), 'data');

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  dbDriver: (process.env.DB_DRIVER || 'sqlite').toLowerCase(),
  sqlitePath: path.resolve(process.env.SQLITE_PATH || path.join(dataRoot, 'truthtrace.sqlite')),
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(dataRoot, 'uploads')),
  reportDir: path.resolve(process.env.REPORT_DIR || path.join(dataRoot, 'reports')),
  maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB per file
  maxFilesPerUpload: 10,
  sessionSecret: runtimeSessionSecret,
  sessionTtlMs: 24 * 60 * 60 * 1000, // 24 hours
  rememberMeTtlMs: 30 * 24 * 60 * 60 * 1000, // 30 days
  resetTokenTtlMs: 30 * 60 * 1000, // 30 minutes
  verifyTokenTtlMs: 24 * 60 * 60 * 1000, // 24 hours
  cookieName: 'tt_session',
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
  devShowResetToken:
    process.env.NODE_ENV !== 'production' &&
    (process.env.DEV_SHOW_RESET_TOKEN === undefined || process.env.DEV_SHOW_RESET_TOKEN === 'true'),
};

export function ensureStorageDirs(): void {
  const sqliteDir = path.dirname(config.sqlitePath);
  for (const dir of [dataRoot, sqliteDir, config.uploadDir, config.reportDir]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
  }
}

export function resolveSafePath(baseDir: string, fileName: string): string {
  const resolvedBase = path.resolve(baseDir);
  const safeBaseName = path.basename(fileName);
  const resolvedPath = path.resolve(resolvedBase, safeBaseName);
  if (!resolvedPath.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid file path outside storage boundary.');
  }
  return resolvedPath;
}
