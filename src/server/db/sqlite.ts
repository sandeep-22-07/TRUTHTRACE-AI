import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config, ensureStorageDirs } from '../config.ts';
import type { DatabaseAdapter } from './adapter.ts';
import type {
  AlternativeExplanation,
  AnalysisMode,
  AuditLogRecord,
  AuthTokenRecord,
  ClaimCategory,
  ContactInquiryRecord,
  DashboardSummary,
  DocumentExtractionStatus,
  DocumentPageRecord,
  DocumentRecord,
  EvidenceReferenceRecord,
  ExtractedClaimRecord,
  FindingClassification,
  FindingRecord,
  HumanReviewDecision,
  HumanReviewRecord,
  InvestigationRecord,
  InvestigationStatus,
  NotificationRecord,
  ReportRecord,
  SessionRecord,
  TimelineEventRecord,
  UncertaintyLevel,
  UserRecord,
} from './types.ts';

function nowIso(): string {
  return new Date().toISOString();
}

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export class SqliteDatabaseAdapter implements DatabaseAdapter {
  readonly driver = 'sqlite' as const;
  private db: Database.Database;
  private readonly dbPath: string;

  constructor(dbPath?: string) {
    this.dbPath = dbPath || config.sqlitePath;
    ensureStorageDirs();
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');
  }

  init(): void {
    const migrationsDir = path.resolve(process.cwd(), 'src/server/db/migrations');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('_sqlite.sql'))
      .sort();

    const appliedRows = this.db
      .prepare('SELECT version FROM schema_migrations')
      .all() as Array<{ version: string }>;
    const appliedSet = new Set(appliedRows.map((r) => r.version));

    for (const file of files) {
      if (appliedSet.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const runMigration = this.db.transaction(() => {
        this.db.exec(sql);
        this.db
          .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
          .run(file, nowIso());
      });
      runMigration();
    }
  }

  close(): void {
    this.db.close();
  }

  // ---------- Row mappers ----------

  private mapUser(row: Record<string, unknown>): UserRecord {
    return {
      id: String(row.id),
      email: String(row.email),
      passwordHash: String(row.password_hash),
      fullName: String(row.full_name),
      organization: String(row.organization || ''),
      roleTitle: String(row.role_title || 'Investigator'),
      emailVerified: Boolean(row.email_verified),
      preferencesJson: String(row.preferences_json || '{}'),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapSession(row: Record<string, unknown>): SessionRecord {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      tokenHash: String(row.token_hash),
      userAgent: String(row.user_agent || ''),
      ipAddress: String(row.ip_address || ''),
      rememberMe: Boolean(row.remember_me),
      expiresAt: String(row.expires_at),
      revokedAt: row.revoked_at ? String(row.revoked_at) : null,
      createdAt: String(row.created_at),
      lastSeenAt: String(row.last_seen_at),
    };
  }

  private mapInvestigation(row: Record<string, unknown>): InvestigationRecord {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      title: String(row.title),
      referenceCode: String(row.reference_code),
      description: String(row.description || ''),
      category: String(row.category || 'General Statement Review'),
      status: String(row.status) as InvestigationStatus,
      isDemo: Boolean(row.is_demo),
      lastAnalyzedAt: row.last_analyzed_at ? String(row.last_analyzed_at) : null,
      lastAnalysisMode: row.last_analysis_mode ? (String(row.last_analysis_mode) as AnalysisMode) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      documentCount: row.document_count !== undefined ? Number(row.document_count) : undefined,
      claimCount: row.claim_count !== undefined ? Number(row.claim_count) : undefined,
      contradictionCount:
        row.contradiction_count !== undefined ? Number(row.contradiction_count) : undefined,
      gapCount: row.gap_count !== undefined ? Number(row.gap_count) : undefined,
      pendingReviewCount:
        row.pending_review_count !== undefined ? Number(row.pending_review_count) : undefined,
    };
  }

  private mapDocument(row: Record<string, unknown>): DocumentRecord {
    return {
      id: String(row.id),
      investigationId: String(row.investigation_id),
      userId: String(row.user_id),
      originalFilename: String(row.original_filename),
      storageKey: String(row.storage_key),
      mimeType: String(row.mime_type),
      fileExtension: String(row.file_extension),
      fileSizeBytes: Number(row.file_size_bytes),
      sha256Hash: String(row.sha256_hash),
      pageCount: Number(row.page_count),
      extractionStatus: String(row.extraction_status) as DocumentExtractionStatus,
      extractionError: row.extraction_error ? String(row.extraction_error) : null,
      extractionLog: String(row.extraction_log || ''),
      extractedText: String(row.extracted_text || ''),
      sourceLabel: String(row.source_label || ''),
      isDemo: Boolean(row.is_demo),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      investigationTitle: row.investigation_title ? String(row.investigation_title) : undefined,
    };
  }

  private mapClaim(row: Record<string, unknown>): ExtractedClaimRecord {
    return {
      id: String(row.id),
      investigationId: String(row.investigation_id),
      documentId: String(row.document_id),
      documentName: row.document_name ? String(row.document_name) : undefined,
      category: String(row.category) as ClaimCategory,
      subject: String(row.subject),
      normalizedValue: String(row.normalized_value),
      claimText: String(row.claim_text),
      sourceExcerpt: String(row.source_excerpt),
      pageNumber: Number(row.page_number),
      paragraphIndex: Number(row.paragraph_index),
      charStart: Number(row.char_start),
      charEnd: Number(row.char_end),
      excerptVerified: Boolean(row.excerpt_verified),
      uncertainty: String(row.uncertainty) as UncertaintyLevel,
      eventDate: row.event_date ? String(row.event_date) : null,
      eventTime: row.event_time ? String(row.event_time) : null,
      createdAt: String(row.created_at),
    };
  }

  private mapEvidenceRef(row: Record<string, unknown>): EvidenceReferenceRecord {
    return {
      id: String(row.id),
      findingId: String(row.finding_id),
      investigationId: String(row.investigation_id),
      documentId: String(row.document_id),
      documentName: row.document_name ? String(row.document_name) : undefined,
      claimId: row.claim_id ? String(row.claim_id) : null,
      slot: String(row.slot) as 'A' | 'B' | 'gap',
      exactExcerpt: String(row.exact_excerpt),
      pageNumber: Number(row.page_number),
      paragraphIndex: Number(row.paragraph_index),
      charStart: Number(row.char_start),
      charEnd: Number(row.char_end),
      verifiedSubstring: Boolean(row.verified_substring),
      createdAt: String(row.created_at),
    };
  }

  private mapFinding(row: Record<string, unknown>): FindingRecord {
    return {
      id: String(row.id),
      investigationId: String(row.investigation_id),
      investigationTitle: row.investigation_title ? String(row.investigation_title) : undefined,
      classification: String(row.classification) as FindingClassification,
      title: String(row.title),
      summary: String(row.summary),
      explanation: String(row.explanation),
      uncertainty: String(row.uncertainty) as UncertaintyLevel,
      dimension: String(row.dimension),
      claimAId: row.claim_a_id ? String(row.claim_a_id) : null,
      claimBId: row.claim_b_id ? String(row.claim_b_id) : null,
      documentAId: row.document_a_id ? String(row.document_a_id) : null,
      documentBId: row.document_b_id ? String(row.document_b_id) : null,
      documentAName: row.document_a_name ? String(row.document_a_name) : null,
      documentBName: row.document_b_name ? String(row.document_b_name) : null,
      alternativeExplanations: parseJsonArray<AlternativeExplanation>(
        row.alternative_explanations_json as string,
      ),
      analysisMode: String(row.analysis_mode || 'deterministic') as AnalysisMode,
      isDemo: Boolean(row.is_demo),
      humanDecision: String(row.human_decision || 'pending') as HumanReviewDecision,
      humanClassification: row.human_classification
        ? (String(row.human_classification) as FindingClassification)
        : null,
      latestReviewNotes: row.latest_review_notes ? String(row.latest_review_notes) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  // ---------- Users ----------

  createUser(input: {
    id: string;
    email: string;
    passwordHash: string;
    fullName: string;
    organization?: string;
    roleTitle?: string;
  }): UserRecord {
    const ts = nowIso();
    const defaultPrefs = JSON.stringify({
      defaultAnalysisMode: config.hasGeminiKey ? 'gemini' : 'deterministic',
      notifyOnAnalysisComplete: true,
      notifyOnContradiction: true,
      compactTables: false,
    });
    this.db
      .prepare(
        `INSERT INTO users (id, email, password_hash, full_name, organization, role_title, email_verified, preferences_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.email.trim().toLowerCase(),
        input.passwordHash,
        input.fullName.trim(),
        (input.organization || '').trim(),
        (input.roleTitle || 'Investigator').trim(),
        defaultPrefs,
        ts,
        ts,
      );
    return this.getUserById(input.id)!;
  }

  getUserById(id: string): UserRecord | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapUser(row) : null;
  }

  getUserByEmail(email: string): UserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as Record<string, unknown> | undefined;
    return row ? this.mapUser(row) : null;
  }

  updateUserProfile(
    id: string,
    updates: Partial<{
      fullName: string;
      organization: string;
      roleTitle: string;
      preferencesJson: string;
      emailVerified: boolean;
      passwordHash: string;
    }>,
  ): UserRecord | null {
    const fields: string[] = [];
    const params: unknown[] = [];

    if (updates.fullName !== undefined) {
      fields.push('full_name = ?');
      params.push(updates.fullName.trim());
    }
    if (updates.organization !== undefined) {
      fields.push('organization = ?');
      params.push(updates.organization.trim());
    }
    if (updates.roleTitle !== undefined) {
      fields.push('role_title = ?');
      params.push(updates.roleTitle.trim());
    }
    if (updates.preferencesJson !== undefined) {
      fields.push('preferences_json = ?');
      params.push(updates.preferencesJson);
    }
    if (updates.emailVerified !== undefined) {
      fields.push('email_verified = ?');
      params.push(updates.emailVerified ? 1 : 0);
    }
    if (updates.passwordHash !== undefined) {
      fields.push('password_hash = ?');
      params.push(updates.passwordHash);
    }

    if (fields.length === 0) return this.getUserById(id);

    fields.push('updated_at = ?');
    params.push(nowIso(), id);

    this.db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...params);
    return this.getUserById(id);
  }

  deleteUser(id: string): void {
    this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
  }

  // ---------- Sessions ----------

  createSession(input: {
    id: string;
    userId: string;
    tokenHash: string;
    userAgent: string;
    ipAddress: string;
    rememberMe: boolean;
    expiresAt: string;
  }): SessionRecord {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_address, remember_me, expires_at, revoked_at, created_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      )
      .run(
        input.id,
        input.userId,
        input.tokenHash,
        input.userAgent.slice(0, 300),
        input.ipAddress.slice(0, 80),
        input.rememberMe ? 1 : 0,
        input.expiresAt,
        ts,
        ts,
      );
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(input.id) as Record<
      string,
      unknown
    >;
    return this.mapSession(row);
  }

  getActiveSessionByTokenHash(tokenHash: string): SessionRecord | null {
    const row = this.db
      .prepare(
        `SELECT * FROM sessions
         WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?`,
      )
      .get(tokenHash, nowIso()) as Record<string, unknown> | undefined;
    return row ? this.mapSession(row) : null;
  }

  touchSession(id: string): void {
    this.db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(nowIso(), id);
  }

  listUserSessions(userId: string): SessionRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
         ORDER BY last_seen_at DESC`,
      )
      .all(userId, nowIso()) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapSession(r));
  }

  revokeSessionById(id: string, userId: string): boolean {
    const res = this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL')
      .run(nowIso(), id, userId);
    return res.changes > 0;
  }

  revokeSessionByTokenHash(tokenHash: string): void {
    this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
      .run(nowIso(), tokenHash);
  }

  revokeAllUserSessions(userId: string, exceptSessionId?: string): number {
    if (exceptSessionId) {
      const res = this.db
        .prepare(
          'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL',
        )
        .run(nowIso(), userId, exceptSessionId);
      return res.changes;
    }
    const res = this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .run(nowIso(), userId);
    return res.changes;
  }

  // ---------- Auth tokens ----------

  createAuthToken(input: {
    id: string;
    userId: string;
    purpose: 'password_reset' | 'email_verify';
    tokenHash: string;
    expiresAt: string;
  }): AuthTokenRecord {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?)`,
      )
      .run(input.id, input.userId, input.purpose, input.tokenHash, input.expiresAt, ts);
    return {
      id: input.id,
      userId: input.userId,
      purpose: input.purpose,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: ts,
    };
  }

  getValidAuthToken(
    tokenHash: string,
    purpose: 'password_reset' | 'email_verify',
  ): AuthTokenRecord | null {
    const row = this.db
      .prepare(
        `SELECT * FROM auth_tokens
         WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?`,
      )
      .get(tokenHash, purpose, nowIso()) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      purpose: String(row.purpose) as 'password_reset' | 'email_verify',
      tokenHash: String(row.token_hash),
      expiresAt: String(row.expires_at),
      usedAt: row.used_at ? String(row.used_at) : null,
      createdAt: String(row.created_at),
    };
  }

  markAuthTokenUsed(id: string): void {
    this.db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(nowIso(), id);
  }

  // ---------- Investigations ----------

  createInvestigation(input: {
    id: string;
    userId: string;
    title: string;
    referenceCode: string;
    description: string;
    category: string;
    status?: InvestigationStatus;
    isDemo?: boolean;
  }): InvestigationRecord {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO investigations (id, user_id, title, reference_code, description, category, status, is_demo, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.userId,
        input.title.trim(),
        input.referenceCode,
        input.description.trim(),
        input.category.trim(),
        input.status || 'draft',
        input.isDemo ? 1 : 0,
        ts,
        ts,
      );
    return this.getInvestigationById(input.id, input.userId)!;
  }

  getInvestigationById(id: string, userId: string): InvestigationRecord | null {
    const row = this.db
      .prepare(
        `SELECT i.*,
          (SELECT COUNT(*) FROM documents d WHERE d.investigation_id = i.id) AS document_count,
          (SELECT COUNT(*) FROM extracted_claims c WHERE c.investigation_id = i.id) AS claim_count,
          (SELECT COUNT(*) FROM findings f WHERE f.investigation_id = i.id AND f.classification = 'potential_contradiction') AS contradiction_count,
          (SELECT COUNT(*) FROM findings f WHERE f.investigation_id = i.id AND f.classification = 'information_gap') AS gap_count,
          (SELECT COUNT(*) FROM findings f WHERE f.investigation_id = i.id AND f.human_decision = 'pending') AS pending_review_count
         FROM investigations i
         WHERE i.id = ? AND i.user_id = ?`,
      )
      .get(id, userId) as Record<string, unknown> | undefined;
    return row ? this.mapInvestigation(row) : null;
  }

  listInvestigations(
    userId: string,
    opts: { search?: string; status?: string; limit?: number; offset?: number } = {},
  ): { items: InvestigationRecord[]; total: number } {
    const where: string[] = ['i.user_id = ?'];
    const params: unknown[] = [userId];

    if (opts.status && opts.status !== 'all') {
      where.push('i.status = ?');
      params.push(opts.status);
    } else if (!opts.status) {
      where.push("i.status != 'archived'");
    }

    if (opts.search && opts.search.trim()) {
      const q = `%${opts.search.trim().toLowerCase()}%`;
      where.push('(LOWER(i.title) LIKE ? OR LOWER(i.reference_code) LIKE ? OR LOWER(i.description) LIKE ? OR LOWER(i.category) LIKE ?)');
      params.push(q, q, q, q);
    }

    const whereSql = where.join(' AND ');
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM investigations i WHERE ${whereSql}`)
      .get(...params) as { cnt: number };

    const limit = Math.min(Math.max(Number(opts.limit || 20), 1), 100);
    const offset = Math.max(Number(opts.offset || 0), 0);

    const rows = this.db
      .prepare(
        `SELECT i.*,
          (SELECT COUNT(*) FROM documents d WHERE d.investigation_id = i.id) AS document_count,
          (SELECT COUNT(*) FROM extracted_claims c WHERE c.investigation_id = i.id) AS claim_count,
          (SELECT COUNT(*) FROM findings f WHERE f.investigation_id = i.id AND f.classification = 'potential_contradiction') AS contradiction_count,
          (SELECT COUNT(*) FROM findings f WHERE f.investigation_id = i.id AND f.classification = 'information_gap') AS gap_count,
          (SELECT COUNT(*) FROM findings f WHERE f.investigation_id = i.id AND f.human_decision = 'pending') AS pending_review_count
         FROM investigations i
         WHERE ${whereSql}
         ORDER BY i.updated_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset) as Array<Record<string, unknown>>;

    return { items: rows.map((r) => this.mapInvestigation(r)), total: Number(countRow.cnt) };
  }

  updateInvestigation(
    id: string,
    userId: string,
    updates: Partial<{
      title: string;
      description: string;
      category: string;
      status: InvestigationStatus;
      lastAnalyzedAt: string | null;
      lastAnalysisMode: AnalysisMode | null;
    }>,
  ): InvestigationRecord | null {
    const fields: string[] = [];
    const params: unknown[] = [];
    if (updates.title !== undefined) {
      fields.push('title = ?');
      params.push(updates.title.trim());
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      params.push(updates.description.trim());
    }
    if (updates.category !== undefined) {
      fields.push('category = ?');
      params.push(updates.category.trim());
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      params.push(updates.status);
    }
    if (updates.lastAnalyzedAt !== undefined) {
      fields.push('last_analyzed_at = ?');
      params.push(updates.lastAnalyzedAt);
    }
    if (updates.lastAnalysisMode !== undefined) {
      fields.push('last_analysis_mode = ?');
      params.push(updates.lastAnalysisMode);
    }
    if (fields.length === 0) return this.getInvestigationById(id, userId);

    fields.push('updated_at = ?');
    params.push(nowIso(), id, userId);

    const res = this.db
      .prepare(`UPDATE investigations SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`)
      .run(...params);
    if (res.changes === 0) return null;
    return this.getInvestigationById(id, userId);
  }

  deleteInvestigation(id: string, userId: string): boolean {
    const res = this.db
      .prepare('DELETE FROM investigations WHERE id = ? AND user_id = ?')
      .run(id, userId);
    return res.changes > 0;
  }

  // ---------- Documents ----------

  createDocument(input: {
    id: string;
    investigationId: string;
    userId: string;
    originalFilename: string;
    storageKey: string;
    mimeType: string;
    fileExtension: string;
    fileSizeBytes: number;
    sha256Hash: string;
    pageCount: number;
    extractionStatus: DocumentExtractionStatus;
    extractionError?: string | null;
    extractionLog: string;
    extractedText: string;
    sourceLabel?: string;
    isDemo?: boolean;
  }): DocumentRecord {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO documents (
          id, investigation_id, user_id, original_filename, storage_key, mime_type, file_extension,
          file_size_bytes, sha256_hash, page_count, extraction_status, extraction_error, extraction_log,
          extracted_text, source_label, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.investigationId,
        input.userId,
        input.originalFilename,
        input.storageKey,
        input.mimeType,
        input.fileExtension,
        input.fileSizeBytes,
        input.sha256Hash,
        input.pageCount,
        input.extractionStatus,
        input.extractionError || null,
        input.extractionLog,
        input.extractedText,
        input.sourceLabel || input.originalFilename,
        input.isDemo ? 1 : 0,
        ts,
        ts,
      );
    this.db
      .prepare('UPDATE investigations SET updated_at = ? WHERE id = ? AND user_id = ?')
      .run(ts, input.investigationId, input.userId);
    return this.getDocumentById(input.id, input.userId)!;
  }

  saveDocumentPages(
    documentId: string,
    pages: Array<{ id: string; pageNumber: number; textContent: string }>,
  ): void {
    const stmt = this.db.prepare(
      `INSERT INTO document_pages (id, document_id, page_number, text_content)
       VALUES (?, ?, ?, ?)`,
    );
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM document_pages WHERE document_id = ?').run(documentId);
      for (const p of pages) {
        stmt.run(p.id, documentId, p.pageNumber, p.textContent);
      }
    });
    tx();
  }

  getDocumentById(id: string, userId: string): DocumentRecord | null {
    const row = this.db
      .prepare(
        `SELECT d.*, i.title AS investigation_title
         FROM documents d
         JOIN investigations i ON i.id = d.investigation_id
         WHERE d.id = ? AND d.user_id = ?`,
      )
      .get(id, userId) as Record<string, unknown> | undefined;
    return row ? this.mapDocument(row) : null;
  }

  getDocumentPages(documentId: string, userId: string): DocumentPageRecord[] {
    const rows = this.db
      .prepare(
        `SELECT p.* FROM document_pages p
         JOIN documents d ON d.id = p.document_id
         WHERE p.document_id = ? AND d.user_id = ?
         ORDER BY p.page_number ASC`,
      )
      .all(documentId, userId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      documentId: String(r.document_id),
      pageNumber: Number(r.page_number),
      textContent: String(r.text_content),
    }));
  }

  findDocumentByHash(
    investigationId: string,
    userId: string,
    sha256Hash: string,
  ): DocumentRecord | null {
    const row = this.db
      .prepare(
        `SELECT d.* FROM documents d
         WHERE d.investigation_id = ? AND d.user_id = ? AND d.sha256_hash = ?`,
      )
      .get(investigationId, userId, sha256Hash) as Record<string, unknown> | undefined;
    return row ? this.mapDocument(row) : null;
  }

  listDocuments(
    userId: string,
    opts: { investigationId?: string; search?: string; status?: string } = {},
  ): DocumentRecord[] {
    const where: string[] = ['d.user_id = ?'];
    const params: unknown[] = [userId];

    if (opts.investigationId) {
      where.push('d.investigation_id = ?');
      params.push(opts.investigationId);
    }
    if (opts.status && opts.status !== 'all') {
      where.push('d.extraction_status = ?');
      params.push(opts.status);
    }
    if (opts.search && opts.search.trim()) {
      const q = `%${opts.search.trim().toLowerCase()}%`;
      where.push('(LOWER(d.original_filename) LIKE ? OR LOWER(d.source_label) LIKE ? OR LOWER(i.title) LIKE ?)');
      params.push(q, q, q);
    }

    const rows = this.db
      .prepare(
        `SELECT d.*, i.title AS investigation_title
         FROM documents d
         JOIN investigations i ON i.id = d.investigation_id
         WHERE ${where.join(' AND ')}
         ORDER BY d.created_at DESC`,
      )
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapDocument(r));
  }

  deleteDocument(id: string, userId: string): DocumentRecord | null {
    const existing = this.getDocumentById(id, userId);
    if (!existing) return null;
    this.db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(id, userId);
    this.db
      .prepare('UPDATE investigations SET updated_at = ? WHERE id = ? AND user_id = ?')
      .run(nowIso(), existing.investigationId, userId);
    return existing;
  }

  // ---------- Analysis replacement ----------

  replaceInvestigationAnalysis(
    investigationId: string,
    userId: string,
    payload: {
      mode: AnalysisMode;
      claims: Array<{
        id: string;
        documentId: string;
        category: ClaimCategory;
        subject: string;
        normalizedValue: string;
        claimText: string;
        sourceExcerpt: string;
        pageNumber: number;
        paragraphIndex: number;
        charStart: number;
        charEnd: number;
        excerptVerified: boolean;
        uncertainty: UncertaintyLevel;
        eventDate: string | null;
        eventTime: string | null;
      }>;
      findings: Array<{
        id: string;
        classification: FindingClassification;
        title: string;
        summary: string;
        explanation: string;
        uncertainty: UncertaintyLevel;
        dimension: string;
        claimAId: string | null;
        claimBId: string | null;
        documentAId: string | null;
        documentBId: string | null;
        alternativeExplanations: AlternativeExplanation[];
        analysisMode: AnalysisMode;
        isDemo: boolean;
        evidenceReferences: Array<{
          id: string;
          documentId: string;
          claimId: string | null;
          slot: 'A' | 'B' | 'gap';
          exactExcerpt: string;
          pageNumber: number;
          paragraphIndex: number;
          charStart: number;
          charEnd: number;
          verifiedSubstring: boolean;
        }>;
      }>;
      timelineEvents: Array<{
        id: string;
        documentId: string | null;
        findingId: string | null;
        claimId: string | null;
        eventLabel: string;
        eventDate: string | null;
        eventTime: string | null;
        sortKey: string;
        sourceExcerpt: string;
        pageNumber: number;
        hasConflict: boolean;
        isMissingDate: boolean;
        isUncertain: boolean;
      }>;
    },
  ): void {
    const owned = this.getInvestigationById(investigationId, userId);
    if (!owned) {
      throw new Error('Investigation not found or access denied.');
    }

    const ts = nowIso();
    const tx = this.db.transaction(() => {
      // Clear previous automated artifacts before writing fresh verified run
      this.db.prepare('DELETE FROM timeline_events WHERE investigation_id = ?').run(investigationId);
      this.db.prepare('DELETE FROM evidence_references WHERE investigation_id = ?').run(investigationId);
      this.db.prepare('DELETE FROM human_reviews WHERE investigation_id = ?').run(investigationId);
      this.db.prepare('DELETE FROM findings WHERE investigation_id = ?').run(investigationId);
      this.db.prepare('DELETE FROM extracted_claims WHERE investigation_id = ?').run(investigationId);

      const insertClaim = this.db.prepare(
        `INSERT INTO extracted_claims (
          id, investigation_id, document_id, category, subject, normalized_value, claim_text,
          source_excerpt, page_number, paragraph_index, char_start, char_end, excerpt_verified,
          uncertainty, event_date, event_time, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const c of payload.claims) {
        insertClaim.run(
          c.id,
          investigationId,
          c.documentId,
          c.category,
          c.subject,
          c.normalizedValue,
          c.claimText,
          c.sourceExcerpt,
          c.pageNumber,
          c.paragraphIndex,
          c.charStart,
          c.charEnd,
          c.excerptVerified ? 1 : 0,
          c.uncertainty,
          c.eventDate,
          c.eventTime,
          ts,
        );
      }

      const insertFinding = this.db.prepare(
        `INSERT INTO findings (
          id, investigation_id, classification, title, summary, explanation, uncertainty,
          dimension, claim_a_id, claim_b_id, document_a_id, document_b_id,
          alternative_explanations_json, analysis_mode, is_demo, human_decision,
          human_classification, latest_review_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, ?, ?)`,
      );

      const insertRef = this.db.prepare(
        `INSERT INTO evidence_references (
          id, finding_id, investigation_id, document_id, claim_id, slot,
          exact_excerpt, page_number, paragraph_index, char_start, char_end,
          verified_substring, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const f of payload.findings) {
        insertFinding.run(
          f.id,
          investigationId,
          f.classification,
          f.title,
          f.summary,
          f.explanation,
          f.uncertainty,
          f.dimension,
          f.claimAId,
          f.claimBId,
          f.documentAId,
          f.documentBId,
          JSON.stringify(f.alternativeExplanations),
          f.analysisMode,
          f.isDemo ? 1 : 0,
          ts,
          ts,
        );
        for (const ref of f.evidenceReferences) {
          insertRef.run(
            ref.id,
            f.id,
            investigationId,
            ref.documentId,
            ref.claimId,
            ref.slot,
            ref.exactExcerpt,
            ref.pageNumber,
            ref.paragraphIndex,
            ref.charStart,
            ref.charEnd,
            ref.verifiedSubstring ? 1 : 0,
            ts,
          );
        }
      }

      const insertTimeline = this.db.prepare(
        `INSERT INTO timeline_events (
          id, investigation_id, document_id, finding_id, claim_id, event_label,
          event_date, event_time, sort_key, source_excerpt, page_number,
          has_conflict, is_missing_date, is_uncertain, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const t of payload.timelineEvents) {
        insertTimeline.run(
          t.id,
          investigationId,
          t.documentId,
          t.findingId,
          t.claimId,
          t.eventLabel,
          t.eventDate,
          t.eventTime,
          t.sortKey,
          t.sourceExcerpt,
          t.pageNumber,
          t.hasConflict ? 1 : 0,
          t.isMissingDate ? 1 : 0,
          t.isUncertain ? 1 : 0,
          ts,
        );
      }

      const nextStatus: InvestigationStatus =
        payload.findings.length > 0 ? 'under_review' : 'active';
      this.db
        .prepare(
          `UPDATE investigations
           SET last_analyzed_at = ?, last_analysis_mode = ?, status = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`,
        )
        .run(ts, payload.mode, nextStatus, ts, investigationId, userId);
    });

    tx();
  }

  listClaims(userId: string, investigationId?: string): ExtractedClaimRecord[] {
    const where: string[] = ['i.user_id = ?'];
    const params: unknown[] = [userId];
    if (investigationId) {
      where.push('c.investigation_id = ?');
      params.push(investigationId);
    }
    const rows = this.db
      .prepare(
        `SELECT c.*, d.original_filename AS document_name
         FROM extracted_claims c
         JOIN investigations i ON i.id = c.investigation_id
         JOIN documents d ON d.id = c.document_id
         WHERE ${where.join(' AND ')}
         ORDER BY c.document_id ASC, c.page_number ASC, c.paragraph_index ASC`,
      )
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapClaim(r));
  }

  listFindings(
    userId: string,
    opts: {
      investigationId?: string;
      classification?: string;
      reviewStatus?: string;
      search?: string;
    } = {},
  ): FindingRecord[] {
    const where: string[] = ['i.user_id = ?'];
    const params: unknown[] = [userId];

    if (opts.investigationId) {
      where.push('f.investigation_id = ?');
      params.push(opts.investigationId);
    }
    if (opts.classification && opts.classification !== 'all') {
      where.push('f.classification = ?');
      params.push(opts.classification);
    }
    if (opts.reviewStatus && opts.reviewStatus !== 'all') {
      where.push('f.human_decision = ?');
      params.push(opts.reviewStatus);
    }
    if (opts.search && opts.search.trim()) {
      const q = `%${opts.search.trim().toLowerCase()}%`;
      where.push(
        '(LOWER(f.title) LIKE ? OR LOWER(f.summary) LIKE ? OR LOWER(f.explanation) LIKE ? OR LOWER(f.dimension) LIKE ?)',
      );
      params.push(q, q, q, q);
    }

    const rows = this.db
      .prepare(
        `SELECT f.*, i.title AS investigation_title,
          da.original_filename AS document_a_name,
          db.original_filename AS document_b_name
         FROM findings f
         JOIN investigations i ON i.id = f.investigation_id
         LEFT JOIN documents da ON da.id = f.document_a_id
         LEFT JOIN documents db ON db.id = f.document_b_id
         WHERE ${where.join(' AND ')}
         ORDER BY
           CASE f.classification
             WHEN 'potential_contradiction' THEN 1
             WHEN 'information_gap' THEN 2
             WHEN 'needs_human_review' THEN 3
             WHEN 'partial_match' THEN 4
             ELSE 5
           END,
           f.created_at DESC`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const finding = this.mapFinding(row);
      finding.evidenceReferences = this.listEvidenceReferences(userId, finding.id);
      return finding;
    });
  }

  getFindingById(id: string, userId: string): FindingRecord | null {
    const row = this.db
      .prepare(
        `SELECT f.*, i.title AS investigation_title,
          da.original_filename AS document_a_name,
          db.original_filename AS document_b_name
         FROM findings f
         JOIN investigations i ON i.id = f.investigation_id
         LEFT JOIN documents da ON da.id = f.document_a_id
         LEFT JOIN documents db ON db.id = f.document_b_id
         WHERE f.id = ? AND i.user_id = ?`,
      )
      .get(id, userId) as Record<string, unknown> | undefined;
    if (!row) return null;
    const finding = this.mapFinding(row);
    finding.evidenceReferences = this.listEvidenceReferences(userId, finding.id);
    return finding;
  }

  listEvidenceReferences(userId: string, findingId: string): EvidenceReferenceRecord[] {
    const rows = this.db
      .prepare(
        `SELECT e.*, d.original_filename AS document_name
         FROM evidence_references e
         JOIN investigations i ON i.id = e.investigation_id
         JOIN documents d ON d.id = e.document_id
         WHERE e.finding_id = ? AND i.user_id = ?
         ORDER BY e.slot ASC, e.page_number ASC`,
      )
      .all(findingId, userId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapEvidenceRef(r));
  }

  listTimelineEvents(userId: string, investigationId?: string): TimelineEventRecord[] {
    const where: string[] = ['i.user_id = ?'];
    const params: unknown[] = [userId];
    if (investigationId) {
      where.push('t.investigation_id = ?');
      params.push(investigationId);
    }
    const rows = this.db
      .prepare(
        `SELECT t.*, i.title AS investigation_title, d.original_filename AS document_name
         FROM timeline_events t
         JOIN investigations i ON i.id = t.investigation_id
         LEFT JOIN documents d ON d.id = t.document_id
         WHERE ${where.join(' AND ')}
         ORDER BY t.is_missing_date ASC, t.sort_key ASC, t.created_at ASC`,
      )
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      investigationId: String(r.investigation_id),
      investigationTitle: r.investigation_title ? String(r.investigation_title) : undefined,
      documentId: r.document_id ? String(r.document_id) : null,
      documentName: r.document_name ? String(r.document_name) : null,
      findingId: r.finding_id ? String(r.finding_id) : null,
      claimId: r.claim_id ? String(r.claim_id) : null,
      eventLabel: String(r.event_label),
      eventDate: r.event_date ? String(r.event_date) : null,
      eventTime: r.event_time ? String(r.event_time) : null,
      sortKey: String(r.sort_key),
      sourceExcerpt: String(r.source_excerpt),
      pageNumber: Number(r.page_number),
      hasConflict: Boolean(r.has_conflict),
      isMissingDate: Boolean(r.is_missing_date),
      isUncertain: Boolean(r.is_uncertain),
      createdAt: String(r.created_at),
    }));
  }

  // ---------- Human Reviews ----------

  createHumanReview(input: {
    id: string;
    findingId: string;
    investigationId: string;
    reviewerId: string;
    decision: HumanReviewDecision;
    overrideClassification: FindingClassification | null;
    notes: string;
  }): HumanReviewRecord | null {
    const finding = this.getFindingById(input.findingId, input.reviewerId);
    if (!finding || finding.investigationId !== input.investigationId) return null;

    const ts = nowIso();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO human_reviews (
            id, finding_id, investigation_id, reviewer_id, decision,
            previous_classification, override_classification, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.id,
          input.findingId,
          input.investigationId,
          input.reviewerId,
          input.decision,
          finding.humanClassification || finding.classification,
          input.overrideClassification,
          input.notes.trim(),
          ts,
        );

      // Keep AI's original `classification` intact; record human judgement in dedicated columns.
      this.db
        .prepare(
          `UPDATE findings
           SET human_decision = ?, human_classification = ?, latest_review_notes = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          input.decision,
          input.overrideClassification || finding.humanClassification,
          input.notes.trim(),
          ts,
          input.findingId,
        );

      this.db
        .prepare('UPDATE investigations SET updated_at = ? WHERE id = ?')
        .run(ts, input.investigationId);
    });

    tx();

    const reviewer = this.getUserById(input.reviewerId);
    return {
      id: input.id,
      findingId: input.findingId,
      investigationId: input.investigationId,
      reviewerId: input.reviewerId,
      reviewerName: reviewer?.fullName,
      reviewerEmail: reviewer?.email,
      decision: input.decision,
      previousClassification: finding.humanClassification || finding.classification,
      overrideClassification: input.overrideClassification,
      notes: input.notes.trim(),
      createdAt: ts,
    };
  }

  listHumanReviews(
    userId: string,
    opts: { investigationId?: string; findingId?: string } = {},
  ): HumanReviewRecord[] {
    const where: string[] = ['i.user_id = ?'];
    const params: unknown[] = [userId];
    if (opts.investigationId) {
      where.push('r.investigation_id = ?');
      params.push(opts.investigationId);
    }
    if (opts.findingId) {
      where.push('r.finding_id = ?');
      params.push(opts.findingId);
    }

    const rows = this.db
      .prepare(
        `SELECT r.*, u.full_name AS reviewer_name, u.email AS reviewer_email
         FROM human_reviews r
         JOIN investigations i ON i.id = r.investigation_id
         JOIN users u ON u.id = r.reviewer_id
         WHERE ${where.join(' AND ')}
         ORDER BY r.created_at DESC`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      findingId: String(r.finding_id),
      investigationId: String(r.investigation_id),
      reviewerId: String(r.reviewer_id),
      reviewerName: String(r.reviewer_name || ''),
      reviewerEmail: String(r.reviewer_email || ''),
      decision: String(r.decision) as HumanReviewDecision,
      previousClassification: String(r.previous_classification) as FindingClassification,
      overrideClassification: r.override_classification
        ? (String(r.override_classification) as FindingClassification)
        : null,
      notes: String(r.notes || ''),
      createdAt: String(r.created_at),
    }));
  }

  // ---------- Audit logs ----------

  logAudit(input: {
    id: string;
    userId: string | null;
    investigationId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: string;
    ipAddress?: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, user_id, investigation_id, action, entity_type, entity_id, details, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.userId,
        input.investigationId || null,
        input.action,
        input.entityType,
        input.entityId || null,
        (input.details || '').slice(0, 600),
        (input.ipAddress || '').slice(0, 80),
        nowIso(),
      );
  }

  listAuditLogs(userId: string, limit = 25): AuditLogRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
      )
      .all(userId, Math.min(Math.max(limit, 1), 100)) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : null,
      investigationId: r.investigation_id ? String(r.investigation_id) : null,
      action: String(r.action),
      entityType: String(r.entity_type),
      entityId: r.entity_id ? String(r.entity_id) : null,
      details: String(r.details || ''),
      ipAddress: String(r.ip_address || ''),
      createdAt: String(r.created_at),
    }));
  }

  // ---------- Notifications ----------

  createNotification(input: {
    id: string;
    userId: string;
    investigationId?: string | null;
    title: string;
    message: string;
    kind: 'info' | 'warning' | 'success';
  }): NotificationRecord {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO notifications (id, user_id, investigation_id, title, message, kind, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      )
      .run(
        input.id,
        input.userId,
        input.investigationId || null,
        input.title,
        input.message,
        input.kind,
        ts,
      );
    return {
      id: input.id,
      userId: input.userId,
      investigationId: input.investigationId || null,
      title: input.title,
      message: input.message,
      kind: input.kind,
      isRead: false,
      createdAt: ts,
    };
  }

  listNotifications(userId: string): NotificationRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 80')
      .all(userId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      investigationId: r.investigation_id ? String(r.investigation_id) : null,
      title: String(r.title),
      message: String(r.message),
      kind: String(r.kind) as 'info' | 'warning' | 'success',
      isRead: Boolean(r.is_read),
      createdAt: String(r.created_at),
    }));
  }

  markNotificationRead(id: string, userId: string): boolean {
    const res = this.db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .run(id, userId);
    return res.changes > 0;
  }

  markAllNotificationsRead(userId: string): number {
    const res = this.db
      .prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0')
      .run(userId);
    return res.changes;
  }

  // ---------- Reports ----------

  createReport(input: {
    id: string;
    investigationId: string;
    userId: string;
    title: string;
    storageKey: string;
    fileSizeBytes: number;
    findingCount: number;
    contradictionCount: number;
    gapCount: number;
    analysisMode: string;
  }): ReportRecord {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO reports (
          id, investigation_id, user_id, title, storage_key, file_size_bytes,
          finding_count, contradiction_count, gap_count, analysis_mode, generated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.investigationId,
        input.userId,
        input.title,
        input.storageKey,
        input.fileSizeBytes,
        input.findingCount,
        input.contradictionCount,
        input.gapCount,
        input.analysisMode,
        ts,
      );
    return this.getReportById(input.id, input.userId)!;
  }

  getReportById(id: string, userId: string): ReportRecord | null {
    const row = this.db
      .prepare(
        `SELECT r.*, i.title AS investigation_title
         FROM reports r
         JOIN investigations i ON i.id = r.investigation_id
         WHERE r.id = ? AND r.user_id = ?`,
      )
      .get(id, userId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      investigationId: String(row.investigation_id),
      investigationTitle: row.investigation_title ? String(row.investigation_title) : undefined,
      userId: String(row.user_id),
      title: String(row.title),
      storageKey: String(row.storage_key),
      fileSizeBytes: Number(row.file_size_bytes),
      findingCount: Number(row.finding_count),
      contradictionCount: Number(row.contradiction_count),
      gapCount: Number(row.gap_count),
      analysisMode: String(row.analysis_mode),
      generatedAt: String(row.generated_at),
    };
  }

  listReports(userId: string, investigationId?: string): ReportRecord[] {
    const where: string[] = ['r.user_id = ?'];
    const params: unknown[] = [userId];
    if (investigationId) {
      where.push('r.investigation_id = ?');
      params.push(investigationId);
    }
    const rows = this.db
      .prepare(
        `SELECT r.*, i.title AS investigation_title
         FROM reports r
         JOIN investigations i ON i.id = r.investigation_id
         WHERE ${where.join(' AND ')}
         ORDER BY r.generated_at DESC`,
      )
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row.id),
      investigationId: String(row.investigation_id),
      investigationTitle: row.investigation_title ? String(row.investigation_title) : undefined,
      userId: String(row.user_id),
      title: String(row.title),
      storageKey: String(row.storage_key),
      fileSizeBytes: Number(row.file_size_bytes),
      findingCount: Number(row.finding_count),
      contradictionCount: Number(row.contradiction_count),
      gapCount: Number(row.gap_count),
      analysisMode: String(row.analysis_mode),
      generatedAt: String(row.generated_at),
    }));
  }

  deleteReport(id: string, userId: string): ReportRecord | null {
    const existing = this.getReportById(id, userId);
    if (!existing) return null;
    this.db.prepare('DELETE FROM reports WHERE id = ? AND user_id = ?').run(id, userId);
    return existing;
  }

  // ---------- Contact inquiries ----------

  createContactInquiry(input: {
    id: string;
    fullName: string;
    workEmail: string;
    organization: string;
    message: string;
  }): ContactInquiryRecord {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO contact_inquiries (id, full_name, work_email, organization, message, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.fullName.trim(),
        input.workEmail.trim().toLowerCase(),
        input.organization.trim(),
        input.message.trim(),
        ts,
      );
    return {
      id: input.id,
      fullName: input.fullName.trim(),
      workEmail: input.workEmail.trim().toLowerCase(),
      organization: input.organization.trim(),
      message: input.message.trim(),
      createdAt: ts,
    };
  }

  // ---------- Dashboard ----------

  getDashboardSummary(userId: string): DashboardSummary {
    const scalar = (sql: string, ...args: unknown[]): number => {
      const row = this.db.prepare(sql).get(...args) as { cnt: number } | undefined;
      return row ? Number(row.cnt) : 0;
    };

    const totalInvestigations = scalar(
      `SELECT COUNT(*) AS cnt FROM investigations WHERE user_id = ?`,
      userId,
    );
    const activeInvestigations = scalar(
      `SELECT COUNT(*) AS cnt FROM investigations WHERE user_id = ? AND status IN ('draft', 'active', 'under_review')`,
      userId,
    );
    const documentsAnalysed = scalar(
      `SELECT COUNT(*) AS cnt FROM documents WHERE user_id = ? AND extraction_status = 'extracted'`,
      userId,
    );
    const claimsExtracted = scalar(
      `SELECT COUNT(*) AS cnt FROM extracted_claims c
       JOIN investigations i ON i.id = c.investigation_id WHERE i.user_id = ?`,
      userId,
    );
    const potentialContradictions = scalar(
      `SELECT COUNT(*) AS cnt FROM findings f
       JOIN investigations i ON i.id = f.investigation_id
       WHERE i.user_id = ? AND f.classification = 'potential_contradiction'`,
      userId,
    );
    const informationGaps = scalar(
      `SELECT COUNT(*) AS cnt FROM findings f
       JOIN investigations i ON i.id = f.investigation_id
       WHERE i.user_id = ? AND f.classification = 'information_gap'`,
      userId,
    );
    const consistentFindings = scalar(
      `SELECT COUNT(*) AS cnt FROM findings f
       JOIN investigations i ON i.id = f.investigation_id
       WHERE i.user_id = ? AND f.classification = 'consistent'`,
      userId,
    );
    const pendingHumanReviews = scalar(
      `SELECT COUNT(*) AS cnt FROM findings f
       JOIN investigations i ON i.id = f.investigation_id
       WHERE i.user_id = ? AND f.human_decision = 'pending'`,
      userId,
    );
    const reportsGenerated = scalar(
      `SELECT COUNT(*) AS cnt FROM reports WHERE user_id = ?`,
      userId,
    );
    const unreadNotifications = scalar(
      `SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0`,
      userId,
    );

    const recentActivity = this.listAuditLogs(userId, 12);
    const { items: recentInvestigations } = this.listInvestigations(userId, { limit: 6 });

    return {
      totalInvestigations,
      activeInvestigations,
      documentsAnalysed,
      claimsExtracted,
      potentialContradictions,
      informationGaps,
      consistentFindings,
      pendingHumanReviews,
      reportsGenerated,
      unreadNotifications,
      recentActivity,
      recentInvestigations,
    };
  }

  exportUserData(userId: string): Record<string, unknown> {
    const user = this.getUserById(userId);
    const { items: investigations } = this.listInvestigations(userId, {
      status: 'all',
      limit: 100,
    });
    const documents = this.listDocuments(userId);
    const claims = this.listClaims(userId);
    const findings = this.listFindings(userId);
    const timelineEvents = this.listTimelineEvents(userId);
    const reviews = this.listHumanReviews(userId);
    const reports = this.listReports(userId);
    const auditLogs = this.listAuditLogs(userId, 100);

    return {
      exportedAt: nowIso(),
      account: user
        ? {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            organization: user.organization,
            roleTitle: user.roleTitle,
            emailVerified: user.emailVerified,
            createdAt: user.createdAt,
          }
        : null,
      investigations,
      documents: documents.map(({ extractedText: _text, ...meta }) => meta),
      claims,
      findings,
      timelineEvents,
      reviews,
      reports,
      auditLogs,
    };
  }
}
