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

/**
 * Database abstraction interface.
 * Implement this contract for PostgreSQL (e.g., node-postgres or Drizzle)
 * to switch away from SQLite without modifying route handlers or services.
 */
export interface DatabaseAdapter {
  readonly driver: 'sqlite' | 'postgres';
  init(): void;
  close(): void;

  // Users
  createUser(input: {
    id: string;
    email: string;
    passwordHash: string;
    fullName: string;
    organization?: string;
    roleTitle?: string;
  }): UserRecord;
  getUserById(id: string): UserRecord | null;
  getUserByEmail(email: string): UserRecord | null;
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
  ): UserRecord | null;
  deleteUser(id: string): void;

  // Sessions
  createSession(input: {
    id: string;
    userId: string;
    tokenHash: string;
    userAgent: string;
    ipAddress: string;
    rememberMe: boolean;
    expiresAt: string;
  }): SessionRecord;
  getActiveSessionByTokenHash(tokenHash: string): SessionRecord | null;
  touchSession(id: string): void;
  listUserSessions(userId: string): SessionRecord[];
  revokeSessionById(id: string, userId: string): boolean;
  revokeSessionByTokenHash(tokenHash: string): void;
  revokeAllUserSessions(userId: string, exceptSessionId?: string): number;

  // Auth tokens (password reset / email verification)
  createAuthToken(input: {
    id: string;
    userId: string;
    purpose: 'password_reset' | 'email_verify';
    tokenHash: string;
    expiresAt: string;
  }): AuthTokenRecord;
  getValidAuthToken(tokenHash: string, purpose: 'password_reset' | 'email_verify'): AuthTokenRecord | null;
  markAuthTokenUsed(id: string): void;

  // Investigations
  createInvestigation(input: {
    id: string;
    userId: string;
    title: string;
    referenceCode: string;
    description: string;
    category: string;
    status?: InvestigationStatus;
    isDemo?: boolean;
  }): InvestigationRecord;
  getInvestigationById(id: string, userId: string): InvestigationRecord | null;
  listInvestigations(
    userId: string,
    opts?: { search?: string; status?: string; limit?: number; offset?: number },
  ): { items: InvestigationRecord[]; total: number };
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
  ): InvestigationRecord | null;
  deleteInvestigation(id: string, userId: string): boolean;

  // Documents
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
  }): DocumentRecord;
  saveDocumentPages(
    documentId: string,
    pages: Array<{ id: string; pageNumber: number; textContent: string }>,
  ): void;
  getDocumentById(id: string, userId: string): DocumentRecord | null;
  getDocumentPages(documentId: string, userId: string): DocumentPageRecord[];
  findDocumentByHash(investigationId: string, userId: string, sha256Hash: string): DocumentRecord | null;
  listDocuments(
    userId: string,
    opts?: { investigationId?: string; search?: string; status?: string },
  ): DocumentRecord[];
  deleteDocument(id: string, userId: string): DocumentRecord | null;

  // Analysis artifacts (claims, findings, evidence, timeline)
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
  ): void;

  listClaims(userId: string, investigationId?: string): ExtractedClaimRecord[];
  listFindings(
    userId: string,
    opts?: {
      investigationId?: string;
      classification?: string;
      reviewStatus?: string;
      search?: string;
    },
  ): FindingRecord[];
  getFindingById(id: string, userId: string): FindingRecord | null;
  listEvidenceReferences(userId: string, findingId: string): EvidenceReferenceRecord[];
  listTimelineEvents(userId: string, investigationId?: string): TimelineEventRecord[];

  // Human Reviews
  createHumanReview(input: {
    id: string;
    findingId: string;
    investigationId: string;
    reviewerId: string;
    decision: HumanReviewDecision;
    overrideClassification: FindingClassification | null;
    notes: string;
  }): HumanReviewRecord | null;
  listHumanReviews(
    userId: string,
    opts?: { investigationId?: string; findingId?: string },
  ): HumanReviewRecord[];

  // Audit logs
  logAudit(input: {
    id: string;
    userId: string | null;
    investigationId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: string;
    ipAddress?: string;
  }): void;
  listAuditLogs(userId: string, limit?: number): AuditLogRecord[];

  // Notifications
  createNotification(input: {
    id: string;
    userId: string;
    investigationId?: string | null;
    title: string;
    message: string;
    kind: 'info' | 'warning' | 'success';
  }): NotificationRecord;
  listNotifications(userId: string): NotificationRecord[];
  markNotificationRead(id: string, userId: string): boolean;
  markAllNotificationsRead(userId: string): number;

  // Reports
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
  }): ReportRecord;
  getReportById(id: string, userId: string): ReportRecord | null;
  listReports(userId: string, investigationId?: string): ReportRecord[];
  deleteReport(id: string, userId: string): ReportRecord | null;

  // Contact Inquiries (public form)
  createContactInquiry(input: {
    id: string;
    fullName: string;
    workEmail: string;
    organization: string;
    message: string;
  }): ContactInquiryRecord;

  // Dashboard
  getDashboardSummary(userId: string): DashboardSummary;

  // Full export
  exportUserData(userId: string): Record<string, unknown>;
}
