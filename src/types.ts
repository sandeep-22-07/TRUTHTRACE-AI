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
export type AnalysisMode = 'deterministic' | 'gemini';
export type UncertaintyLevel = 'low' | 'medium' | 'high';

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

export interface Investigation {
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

export interface DocumentItem {
  id: string;
  investigationId: string;
  investigationTitle?: string;
  originalFilename: string;
  mimeType: string;
  fileExtension: string;
  fileSizeBytes: number;
  sha256Hash: string;
  pageCount: number;
  extractionStatus: DocumentExtractionStatus;
  extractionError: string | null;
  extractionLog: string;
  extractedText?: string;
  sourceLabel: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentPage {
  id: string;
  documentId: string;
  pageNumber: number;
  textContent: string;
}

export interface ExtractedClaim {
  id: string;
  investigationId: string;
  documentId: string;
  documentName?: string;
  category: string;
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

export interface EvidenceReference {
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

export interface Finding {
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
  evidenceReferences?: EvidenceReference[];
}

export interface TimelineEvent {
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

export interface HumanReview {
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

export interface AuditLog {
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

export interface NotificationItem {
  id: string;
  userId: string;
  investigationId: string | null;
  title: string;
  message: string;
  kind: 'info' | 'warning' | 'success';
  isRead: boolean;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  investigationId: string;
  investigationTitle?: string;
  userId: string;
  title: string;
  fileSizeBytes: number;
  findingCount: number;
  contradictionCount: number;
  gapCount: number;
  analysisMode: string;
  generatedAt: string;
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
  recentActivity: AuditLog[];
  recentInvestigations: Investigation[];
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

export interface ActiveSessionItem {
  id: string;
  userAgent: string;
  ipAddress: string;
  rememberMe: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}
