export type InvestigationStatus = 'draft' | 'active' | 'under_review' | 'completed' | 'archived';

export type DocumentExtractionStatus = 'pending' | 'processing' | 'extracted' | 'failed';

export type FindingClassification =
  | 'potential_contradiction'
  | 'consistent'
  | 'information_gap'
  | 'partial_match'
  | 'needs_human_review';

export type HumanReviewDecision =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'reclassified'
  | 'further_investigation';

export type ClaimCategory =
  | 'date'
  | 'time'
  | 'location'
  | 'person'
  | 'quantity'
  | 'event'
  | 'signature'
  | 'condition';

export type UncertaintyLevel = 'low' | 'medium' | 'high';

export type AnalysisMode = 'deterministic' | 'gemini';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  organization: string;
  roleTitle: string;
  emailVerified: boolean;
  preferencesJson: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  organization: string;
  roleTitle: string;
  emailVerified: boolean;
  preferences: {
    defaultAnalysisMode: AnalysisMode;
    notifyOnAnalysisComplete: boolean;
    notifyOnContradiction: boolean;
    compactTables: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  userAgent: string;
  ipAddress: string;
  rememberMe: boolean;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  lastSeenAt: string;
}

export interface AuthTokenRecord {
  id: string;
  userId: string;
  purpose: 'password_reset' | 'email_verify';
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface InvestigationRecord {
  id: string;
  userId: string;
  title: string;
  referenceCode: string;
  description: string;
  category: string;
  status: InvestigationStatus;
  isDemo: boolean;
  lastAnalyzedAt: string | null;
  lastAnalysisMode: AnalysisMode | null;
  createdAt: string;
  updatedAt: string;
  documentCount?: number;
  claimCount?: number;
  contradictionCount?: number;
  gapCount?: number;
  pendingReviewCount?: number;
}

export interface DocumentRecord {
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
  extractionError: string | null;
  extractionLog: string;
  extractedText: string;
  sourceLabel: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  investigationTitle?: string;
}

export interface DocumentPageRecord {
  id: string;
  documentId: string;
  pageNumber: number;
  textContent: string;
}

export interface ExtractedClaimRecord {
  id: string;
  investigationId: string;
  documentId: string;
  documentName?: string;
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
  createdAt: string;
}

export interface AlternativeExplanation {
  hypothesis: string;
  rationale: string;
  unverifiedHypothesis: true;
}

export interface FindingRecord {
  id: string;
  investigationId: string;
  investigationTitle?: string;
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
  documentAName?: string | null;
  documentBName?: string | null;
  alternativeExplanations: AlternativeExplanation[];
  analysisMode: AnalysisMode;
  isDemo: boolean;
  humanDecision: HumanReviewDecision;
  humanClassification: FindingClassification | null;
  latestReviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
  evidenceReferences?: EvidenceReferenceRecord[];
}

export interface EvidenceReferenceRecord {
  id: string;
  findingId: string;
  investigationId: string;
  documentId: string;
  documentName?: string;
  claimId: string | null;
  slot: 'A' | 'B' | 'gap';
  exactExcerpt: string;
  pageNumber: number;
  paragraphIndex: number;
  charStart: number;
  charEnd: number;
  verifiedSubstring: boolean;
  createdAt: string;
}

export interface TimelineEventRecord {
  id: string;
  investigationId: string;
  investigationTitle?: string;
  documentId: string | null;
  documentName?: string | null;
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
  createdAt: string;
}

export interface HumanReviewRecord {
  id: string;
  findingId: string;
  investigationId: string;
  reviewerId: string;
  reviewerName?: string;
  reviewerEmail?: string;
  decision: HumanReviewDecision;
  previousClassification: FindingClassification;
  overrideClassification: FindingClassification | null;
  notes: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  userId: string | null;
  investigationId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  ipAddress: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  investigationId: string | null;
  title: string;
  message: string;
  kind: 'info' | 'warning' | 'success';
  isRead: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  investigationId: string;
  investigationTitle?: string;
  userId: string;
  title: string;
  storageKey: string;
  fileSizeBytes: number;
  findingCount: number;
  contradictionCount: number;
  gapCount: number;
  analysisMode: string;
  generatedAt: string;
}

export interface ContactInquiryRecord {
  id: string;
  fullName: string;
  workEmail: string;
  organization: string;
  message: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalInvestigations: number;
  activeInvestigations: number;
  documentsAnalysed: number;
  claimsExtracted: number;
  potentialContradictions: number;
  informationGaps: number;
  consistentFindings: number;
  pendingHumanReviews: number;
  reportsGenerated: number;
  unreadNotifications: number;
  recentActivity: AuditLogRecord[];
  recentInvestigations: InvestigationRecord[];
}

export interface SilenceMatrixRow {
  dimension: string;
  label: string;
  documentPresence: Array<{
    documentId: string;
    documentName: string;
    present: boolean;
    valueSummary: string | null;
    pageNumber: number | null;
    excerpt: string | null;
  }>;
  hasOmission: boolean;
  findingId: string | null;
}

export function sanitizeUser(user: UserRecord): SafeUser {
  let prefs = {
    defaultAnalysisMode: 'deterministic' as AnalysisMode,
    notifyOnAnalysisComplete: true,
    notifyOnContradiction: true,
    compactTables: false,
  };
  try {
    const parsed = JSON.parse(user.preferencesJson || '{}');
    prefs = { ...prefs, ...parsed };
  } catch {
    // Keep defaults if preferences JSON is malformed
  }
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    organization: user.organization,
    roleTitle: user.roleTitle,
    emailVerified: user.emailVerified,
    preferences: prefs,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
