import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowRight,
  Clock,
  EyeOff,
  FileArchive,
  FilePlus2,
  FileText,
  FlaskConical,
  Pencil,
  Play,
  Scale,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout.tsx';
import {
  Button,
  ClassificationText,
  ConfirmModal,
  DecisionText,
  EmptyState,
  Input,
  PageHeader,
  Select,
  TableSkeleton,
  Textarea,
} from '../components/ui.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api, formatBytes, formatDateTime } from '../lib/api.ts';
import type {
  AnalysisMode,
  DocumentItem,
  ExtractedClaim,
  Finding,
  Investigation,
  InvestigationStatus,
  ReportItem,
  TimelineEvent,
} from '../types.ts';

export function InvestigationsListPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState<Investigation[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);
  const pageSize = 10;
  const [deleteTarget, setDeleteTarget] = useState<Investigation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status,
        limit: String(pageSize),
        offset: String(page * pageSize),
      });
      if (search.trim()) qs.set('search', search.trim());
      const res = await api.get<{ items: Investigation[]; total: number }>(
        `/api/investigations?${qs.toString()}`,
      );
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load investigations.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, page, search, status]);

  useEffect(() => {
    load();
  }, [load]);

  const handleArchiveToggle = async (inv: Investigation) => {
    const nextStatus: InvestigationStatus = inv.status === 'archived' ? 'active' : 'archived';
    try {
      await api.patch(`/api/investigations/${inv.id}`, { status: nextStatus });
      notify(
        nextStatus === 'archived' ? 'Investigation archived.' : 'Investigation restored.',
        'info',
      );
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`/api/investigations/${deleteTarget.id}`);
      notify('Investigation deleted.', 'success');
      setDeleteTarget(null);
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete investigation.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await api.post<{ investigation: Investigation }>('/api/demo/load');
      notify('Fictional demo investigation loaded.', 'success');
      navigate(`/app/investigations/${res.investigation.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load demo.', 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <AppLayout>
      <PageHeader
        title="Investigations"
        description="Manage statement review cases, upload evidence, track analysis status, and archive completed dossiers."
        actions={
          <>
            <Button variant="secondary" onClick={handleLoadDemo} loading={demoLoading}>
              <FlaskConical className="h-4 w-4 text-teal-700" />
              Load Demo
            </Button>
            <Link
              to="/app/investigations/new"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <FilePlus2 className="h-4 w-4" />
              New Investigation
            </Link>
          </>
        }
      />

      <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { id: 'all', label: 'All' },
            { id: 'draft', label: 'Draft' },
            { id: 'active', label: 'Active' },
            { id: 'under_review', label: 'Under review' },
            { id: 'completed', label: 'Completed' },
            { id: 'archived', label: 'Archived' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatus(tab.id);
                setPage(0);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                status === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Search investigations..."
            className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No investigations found"
          description="Create a new investigation or load the fictional 3-document demo case to inspect the complete workflow."
          action={
            <div className="flex gap-3">
              <Button variant="teal" onClick={handleLoadDemo} loading={demoLoading}>
                Load Fictional Demo
              </Button>
              <Link
                to="/app/investigations/new"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900"
              >
                New Investigation
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Investigation</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Docs</th>
                  <th className="px-4 py-3 text-right">Claims</th>
                  <th className="px-4 py-3 text-right">Conflicts</th>
                  <th className="px-4 py-3 text-right">Gaps</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 min-w-[230px]">
                      <Link
                        to={`/app/investigations/${inv.id}`}
                        className="font-medium text-slate-900 hover:text-teal-800"
                      >
                        {inv.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                        {inv.referenceCode}
                        {inv.isDemo ? ' · Fictional demo' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{inv.category}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{inv.documentCount ?? 0}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{inv.claimCount ?? 0}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-red-700 font-medium">
                      {inv.contradictionCount ?? 0}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-amber-800 font-medium">
                      {inv.gapCount ?? 0}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 capitalize whitespace-nowrap">
                      {inv.status.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/app/investigations/${inv.id}`}
                          className="rounded px-2 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle(inv)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title={inv.status === 'archived' ? 'Restore investigation' : 'Archive investigation'}
                          aria-label={inv.status === 'archived' ? 'Restore' : 'Archive'}
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(inv)}
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                          title="Delete investigation"
                          aria-label="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Showing {items.length} of {total} investigation(s)
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="font-mono tabular-nums">
                Page {page + 1} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete investigation?"
        description={`This permanently removes "${deleteTarget?.title}", all uploaded documents, extracted claims, findings, human reviews, and generated PDF reports.`}
        confirmLabel="Delete Permanently"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}

export function NewInvestigationPage() {
  const navigate = useNavigate();
  const { notify } = useToast();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Supply Chain & Logistics');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post<{ investigation: Investigation }>('/api/investigations', {
        title,
        category,
        description,
      });
      notify(`Created investigation ${res.investigation.referenceCode}.`, 'success');
      navigate(`/app/investigations/${res.investigation.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create investigation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="New investigation"
        description="Define the scope of your review. You will upload statements and run cross-document analysis on the next screen."
      />

      <div className="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <Input
            label="Investigation title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Q1 Warehouse Handover Statement Review"
          />

          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option>Supply Chain & Logistics</option>
            <option>Incident Statement Review</option>
            <option>Compliance & Internal Audit</option>
            <option>Insurance Claim Verification</option>
            <option>Contract & Vendor Discrepancy</option>
            <option>Journalistic Fact-Checking</option>
            <option>General Statement Review</option>
          </Select>

          <Textarea
            label="Scope and investigation questions"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Summarize what statements are being compared, key dates or quantities under review, and any context investigators should note..."
          />

          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" loading={loading}>
              Create Investigation
            </Button>
            <Link
              to="/app/investigations"
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}

interface WorkspacePayload {
  investigation: Investigation;
  documents: DocumentItem[];
  claims: ExtractedClaim[];
  findings: Finding[];
  timelineEvents: TimelineEvent[];
  reports: ReportItem[];
}

export function InvestigationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { geminiAvailable } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'documents' | 'findings' | 'claims' | 'reports'>('overview');
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('deterministic');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [uploadReport, setUploadReport] = useState<{
    uploaded: number;
    duplicates: string[];
    rejected: Array<{ filename: string; error: string }>;
  } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStatus, setEditStatus] = useState<InvestigationStatus>('active');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState<DocumentItem | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.get<WorkspacePayload>(`/api/investigations/${id}`);
      setData(res);
      setEditTitle(res.investigation.title);
      setEditDesc(res.investigation.description);
      setEditStatus(res.investigation.status);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load investigation.', 'error');
      navigate('/app/investigations');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !id) return;
    const form = new FormData();
    Array.from(fileList).forEach((f) => form.append('files', f));
    setUploading(true);
    setUploadReport(null);
    try {
      const res = await api.post<{
        uploaded: DocumentItem[];
        duplicates: Array<{ filename: string }>;
        rejected: Array<{ filename: string; error: string }>;
      }>(`/api/investigations/${id}/documents`, form);

      setUploadReport({
        uploaded: res.uploaded.length,
        duplicates: res.duplicates.map((d) => d.filename),
        rejected: res.rejected,
      });

      if (res.uploaded.length > 0) {
        notify(`Uploaded and extracted ${res.uploaded.length} document(s).`, 'success');
      }
      if (res.duplicates.length > 0) {
        notify(`${res.duplicates.length} duplicate file(s) skipped.`, 'info');
      }
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRunAnalysis = async () => {
    if (!id) return;
    setAnalyzing(true);
    try {
      const res = await api.post<{
        mode: string;
        notes: string;
        claimsCount: number;
        contradictionCount: number;
        gapCount: number;
      }>(`/api/investigations/${id}/analyze`, { mode: analysisMode });
      notify(
        `Analysis complete (${res.mode}): ${res.claimsCount} claims, ${res.contradictionCount} potential contradiction(s), ${res.gapCount} Silence gap(s).`,
        'success',
      );
      setTab('findings');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (!id) return;
    setGeneratingPdf(true);
    try {
      const res = await api.post<{ report: ReportItem }>(`/api/investigations/${id}/reports`);
      notify('PDF report generated.', 'success');
      await load();
      await api.downloadFile(`/api/reports/${res.report.id}/download`, `${res.report.title}.pdf`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate PDF report.', 'error');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await api.patch(`/api/investigations/${id}`, {
        title: editTitle,
        description: editDesc,
        status: editStatus,
      });
      setEditing(false);
      notify('Investigation updated.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDeleteInvestigation = async () => {
    if (!id) return;
    try {
      await api.del(`/api/investigations/${id}`);
      notify('Investigation deleted.', 'success');
      navigate('/app/investigations');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleDeleteDoc = async () => {
    if (!deletingDoc) return;
    try {
      await api.del(`/api/documents/${deletingDoc.id}`);
      notify('Document removed.', 'success');
      setDeletingDoc(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete document.', 'error');
    }
  };

  if (loading || !data) {
    return (
      <AppLayout>
        <TableSkeleton rows={6} />
      </AppLayout>
    );
  }

  const inv = data.investigation;
  const contradictions = data.findings.filter((f) => f.classification === 'potential_contradiction').length;
  const gaps = data.findings.filter((f) => f.classification === 'information_gap').length;

  return (
    <AppLayout>
      <PageHeader
        title={inv.title}
        description={`${inv.referenceCode} · ${inv.category} · ${inv.status.replace('_', ' ')}${inv.isDemo ? ' · Fictional demo dataset' : ''}`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button variant="secondary" size="sm" onClick={handleGeneratePdf} loading={generatingPdf}>
              <FileArchive className="h-3.5 w-3.5" />
              Export PDF
            </Button>
            <Button variant="teal" size="sm" onClick={handleRunAnalysis} loading={analyzing} disabled={data.documents.length === 0}>
              <Play className="h-3.5 w-3.5" />
              Run Analysis
            </Button>
          </>
        }
      />

      {/* Quick Analysis Controls Bar */}
      <div className="mb-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-xs text-slate-500 block">Documents</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">{data.documents.length}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Extracted claims</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">{data.claims.length}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Potential contradictions</span>
            <span className="font-mono font-semibold tabular-nums text-red-700">{contradictions}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Information gaps</span>
            <span className="font-mono font-semibold tabular-nums text-amber-800">{gaps}</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Last run</span>
            <span className="text-xs text-slate-700 font-medium">
              {inv.lastAnalyzedAt ? `${formatDateTime(inv.lastAnalyzedAt)} (${inv.lastAnalysisMode})` : 'Not run yet'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="analysis-mode-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Engine:
          </label>
          <select
            id="analysis-mode-select"
            value={analysisMode}
            onChange={(e) => setAnalysisMode(e.target.value as AnalysisMode)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="deterministic">Deterministic Rules (Local)</option>
            <option value="gemini" disabled={!geminiAvailable}>
              {geminiAvailable ? 'Deterministic + Gemini AI' : 'Gemini AI (no key set)'}
            </option>
          </select>
        </div>
      </div>

      {/* Tab strip */}
      <div className="mb-6 border-b border-slate-200 flex items-center gap-6 overflow-x-auto text-sm">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'documents', label: `Documents (${data.documents.length})` },
          { id: 'findings', label: `Findings (${data.findings.length})` },
          { id: 'claims', label: `Claims (${data.claims.length})` },
          { id: 'reports', label: `Reports (${data.reports.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`pb-3 font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-teal-700 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Scope & description</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {inv.description || 'No description provided for this investigation.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Link
                to={`/app/comparison?investigationId=${inv.id}`}
                className="rounded-lg border border-slate-200 p-4 hover:bg-slate-50 transition-colors"
              >
                <Scale className="h-4 w-4 text-teal-700" />
                <p className="mt-2 text-sm font-semibold text-slate-900">Side-by-side compare</p>
                <p className="mt-0.5 text-xs text-slate-500">Inspect excerpts & review</p>
              </Link>
              <Link
                to={`/app/silence?investigationId=${inv.id}`}
                className="rounded-lg border border-slate-200 p-4 hover:bg-slate-50 transition-colors"
              >
                <EyeOff className="h-4 w-4 text-amber-800" />
                <p className="mt-2 text-sm font-semibold text-slate-900">Silence Detector</p>
                <p className="mt-0.5 text-xs text-slate-500">View omission matrix</p>
              </Link>
              <Link
                to={`/app/timeline?investigationId=${inv.id}`}
                className="rounded-lg border border-slate-200 p-4 hover:bg-slate-50 transition-colors"
              >
                <Clock className="h-4 w-4 text-blue-700" />
                <p className="mt-2 text-sm font-semibold text-slate-900">Timeline analysis</p>
                <p className="mt-0.5 text-xs text-slate-500">{data.timelineEvents.length} event(s)</p>
              </Link>
            </div>

            {/* Quick document uploader */}
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
              <Upload className="h-6 w-6 text-slate-400 mx-auto" />
              <p className="mt-2 text-sm font-medium text-slate-900">Add statements or reports</p>
              <p className="mt-1 text-xs text-slate-500">
                Accepted formats: PDF, DOCX, TXT · Up to 10 MB per file · Duplicate SHA-256 detection enabled
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="hidden"
                onChange={(e) => handleFilesSelected(e.target.files)}
              />
              <Button
                className="mt-4"
                variant="secondary"
                size="sm"
                loading={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                Select Files to Upload
              </Button>
            </div>

            {uploadReport && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs space-y-1.5">
                <p className="font-semibold text-slate-900">Upload summary: {uploadReport.uploaded} added</p>
                {uploadReport.duplicates.length > 0 && (
                  <p className="text-amber-800">Duplicates skipped: {uploadReport.duplicates.join(', ')}</p>
                )}
                {uploadReport.rejected.map((r) => (
                  <p key={r.filename} className="text-red-700">
                    Rejected {r.filename}: {r.error}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Key findings</h2>
              <Link
                to={`/app/explorer?investigationId=${inv.id}`}
                className="text-xs font-semibold text-teal-800 hover:underline"
              >
                Open Evidence Explorer →
              </Link>
            </div>
            {data.findings.length === 0 ? (
              <div className="rounded-lg border border-slate-200 p-6 text-sm text-slate-600">
                No findings yet. Upload at least two documents and click <strong>Run Analysis</strong>.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 bg-white">
                {data.findings.slice(0, 5).map((f) => (
                  <div key={f.id} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <ClassificationText classification={f.classification} />
                      <DecisionText decision={f.humanDecision} />
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">{f.title}</p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{f.summary}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
              >
                Delete this investigation
              </button>
              <Link
                to={`/app/reviews?investigationId=${inv.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900"
              >
                Review Centre <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
            <Button variant="secondary" size="sm" loading={uploading} onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Upload Documents
            </Button>
          </div>

          {data.documents.length === 0 ? (
            <EmptyState
              title="No documents uploaded"
              description="Upload PDF, DOCX, or TXT statements to extract structured claims and compare facts across sources."
              action={
                <Button onClick={() => fileInputRef.current?.click()} loading={uploading}>
                  Upload First Document
                </Button>
              }
            />
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">File name</th>
                    <th className="px-4 py-3">Format</th>
                    <th className="px-4 py-3 text-right">Pages</th>
                    <th className="px-4 py-3 text-right">Size</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{doc.originalFilename}</p>
                        <p className="text-xs text-slate-500 font-mono">SHA-256: {doc.sha256Hash.slice(0, 14)}...</p>
                      </td>
                      <td className="px-4 py-3 text-xs uppercase font-mono text-slate-600">{doc.fileExtension.replace('.', '')}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{doc.pageCount}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatBytes(doc.fileSizeBytes)}</td>
                      <td className="px-4 py-3 text-xs text-teal-800 capitalize">{doc.extractionStatus}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            to={`/app/documents?preview=${doc.id}`}
                            className="text-xs font-medium text-teal-800 hover:underline"
                          >
                            Inspect
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeletingDoc(doc)}
                            className="text-slate-400 hover:text-red-700 p-1"
                            aria-label="Delete document"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'findings' && (
        <div className="space-y-4">
          {data.findings.length === 0 ? (
            <EmptyState
              title="No findings generated yet"
              description="Run analysis once your documents are uploaded to detect contradictions, Silence gaps, and corroborated facts."
              action={
                <Button variant="teal" onClick={handleRunAnalysis} loading={analyzing} disabled={data.documents.length === 0}>
                  Run Analysis
                </Button>
              }
            />
          ) : (
            <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-200">
              {data.findings.map((f) => (
                <div key={f.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ClassificationText classification={f.classification} />
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span>Uncertainty: {f.uncertainty}</span>
                      <span aria-hidden="true">·</span>
                      <DecisionText decision={f.humanDecision} />
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{f.title}</h3>
                  <p className="text-sm text-slate-600">{f.summary}</p>
                  <p className="text-xs text-slate-500 leading-relaxed">{f.explanation}</p>
                  <div className="pt-2 flex gap-4">
                    <Link
                      to={`/app/comparison?investigationId=${inv.id}&findingId=${f.id}`}
                      className="text-xs font-semibold text-teal-800 hover:underline"
                    >
                      Inspect excerpts & review →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'claims' && (
        <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
          {data.claims.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No extracted claims yet. Run analysis to populate claims.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Document & page</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Structured claim</th>
                  <th className="px-4 py-3">Verified excerpt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.claims.map((c) => (
                  <tr key={c.id} className="align-top">
                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                      <p className="font-medium text-slate-900">{c.documentName}</p>
                      <p className="font-mono text-slate-500 tabular-nums">p.{c.pageNumber} · ¶{c.paragraphIndex}</p>
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-700 whitespace-nowrap">
                      {c.category}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-900 max-w-xs">{c.claimText}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-md italic">“{c.sourceExcerpt}”</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={handleGeneratePdf} loading={generatingPdf}>
              <FileText className="h-4 w-4" />
              Generate New PDF Report
            </Button>
          </div>
          {data.reports.length === 0 ? (
            <EmptyState
              title="No PDF reports generated yet"
              description="Generate a downloadable PDF dossier summarizing documents, contradictions, Silence Detector gaps, alternative explanations, and human review decisions."
              action={<Button onClick={handleGeneratePdf} loading={generatingPdf}>Generate PDF Report</Button>}
            />
          ) : (
            <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-200">
              {data.reports.map((r) => (
                <div key={r.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{r.title}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {formatDateTime(r.generatedAt)} · {formatBytes(r.fileSizeBytes)} · {r.contradictionCount} conflict(s) · {r.gapCount} gap(s)
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => api.downloadFile(`/api/reports/${r.id}/download`, `${r.title}.pdf`)}
                  >
                    Download PDF
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveEdit} className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Edit investigation</h2>
            <Input label="Title" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            <Select label="Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as InvestigationStatus)}>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="under_review">Under review</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </Select>
            <Textarea label="Description" rows={4} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={confirmDelete}
        title="Delete investigation?"
        description={`All documents, claims, findings, reviews, and reports under "${inv.title}" will be permanently removed.`}
        confirmLabel="Delete Permanently"
        destructive
        onConfirm={handleDeleteInvestigation}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmModal
        open={Boolean(deletingDoc)}
        title="Delete document?"
        description={`Remove "${deletingDoc?.originalFilename}" from this investigation? You should re-run analysis afterwards to refresh findings.`}
        confirmLabel="Delete Document"
        destructive
        onConfirm={handleDeleteDoc}
        onCancel={() => setDeletingDoc(null)}
      />
    </AppLayout>
  );
}
