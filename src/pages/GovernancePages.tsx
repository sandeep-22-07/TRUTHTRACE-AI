import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, CheckCheck, Download, FileArchive, Trash2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.tsx';
import {
  Button,
  ClassificationText,
  ConfirmModal,
  DecisionText,
  EmptyState,
  PageHeader,
  TableSkeleton,
} from '../components/ui.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api, classificationLabel, formatBytes, formatDateTime } from '../lib/api.ts';
import type {
  Finding,
  HumanReview,
  Investigation,
  NotificationItem,
  ReportItem,
} from '../types.ts';

export function ReviewCentrePage() {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const initialInv = searchParams.get('investigationId') || '';

  const [findings, setFindings] = useState<Finding[]>([]);
  const [reviews, setReviews] = useState<HumanReview[]>([]);
  const [reviewFilter, setReviewFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const fQs = new URLSearchParams();
      if (initialInv) fQs.set('investigationId', initialInv);
      if (reviewFilter !== 'all') fQs.set('reviewStatus', reviewFilter);

      const rQs = initialInv ? `?investigationId=${encodeURIComponent(initialInv)}` : '';
      const [fRes, rRes] = await Promise.all([
        api.get<{ items: Finding[] }>(`/api/findings?${fQs.toString()}`),
        api.get<{ items: HumanReview[] }>(`/api/reviews${rQs}`),
      ]);
      setFindings(fRes.items);
      setReviews(rRes.items);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load review centre.', 'error');
    } finally {
      setLoading(false);
    }
  }, [initialInv, notify, reviewFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const quickDecide = async (
    findingId: string,
    decision: 'confirmed' | 'rejected' | 'further_investigation',
  ) => {
    try {
      await api.post(`/api/findings/${findingId}/reviews`, {
        decision,
        notes: `Recorded via Review Centre quick action (${decision.replace('_', ' ')}).`,
      });
      notify('Review decision saved.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save decision.', 'error');
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Human review centre"
        description="Confirm, reject, reclassify, or escalate automated findings. Every decision is timestamped and kept distinct from AI output."
      />

      <div className="mb-5 flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit overflow-x-auto max-w-full">
        {[
          { id: 'all', label: 'All findings' },
          { id: 'pending', label: 'Pending' },
          { id: 'confirmed', label: 'Confirmed' },
          { id: 'rejected', label: 'Rejected' },
          { id: 'reclassified', label: 'Reclassified' },
          { id: 'further_investigation', label: 'Further investigation' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReviewFilter(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              reviewFilter === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          <div className="xl:col-span-8">
            {findings.length === 0 ? (
              <EmptyState
                title="No findings in this review queue"
                description="Switch filters or run analysis on an investigation to populate items for human review."
              />
            ) : (
              <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-200">
                {findings.map((f) => (
                  <div key={f.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 flex-wrap">
                        <ClassificationText classification={f.classification} />
                        {f.humanClassification && (
                          <span className="text-xs text-blue-800 font-medium">
                            Human: {classificationLabel(f.humanClassification)}
                          </span>
                        )}
                      </div>
                      <DecisionText decision={f.humanDecision} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{f.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-600">{f.summary}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => quickDecide(f.id, 'confirmed')}>
                          Confirm
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => quickDecide(f.id, 'further_investigation')}>
                          Further Review
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => quickDecide(f.id, 'rejected')}>
                          Reject
                        </Button>
                      </div>
                      <Link
                        to={`/app/comparison?investigationId=${f.investigationId}&findingId=${f.id}`}
                        className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
                      >
                        Full detail & notes →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="xl:col-span-4 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Recent review audit log</h2>
            {reviews.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-600">
                No human review actions recorded yet.
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
                {reviews.slice(0, 12).map((r) => (
                  <div key={r.id} className="p-4 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{r.reviewerName || r.reviewerEmail}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {formatDateTime(r.createdAt)}
                      </span>
                    </div>
                    <p className="text-slate-700 capitalize">
                      Decision: {r.decision.replace('_', ' ')}
                      {r.overrideClassification ? ` → ${classificationLabel(r.overrideClassification)}` : ''}
                    </p>
                    {r.notes && <p className="text-slate-500">{r.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </AppLayout>
  );
}

export function ReportsPage() {
  const { notify } = useToast();

  const [reports, setReports] = useState<ReportItem[]>([]);
  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [selectedInvId, setSelectedInvId] = useState('');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReportItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, invRes] = await Promise.all([
        api.get<{ items: ReportItem[] }>('/api/reports'),
        api.get<{ items: Investigation[] }>('/api/investigations?limit=100'),
      ]);
      setReports(repRes.items);
      setInvestigations(invRes.items);
      if (!selectedInvId && invRes.items.length > 0) setSelectedInvId(invRes.items[0].id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load reports.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, selectedInvId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    if (!selectedInvId) {
      notify('Select an investigation first.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.post<{ report: ReportItem }>(`/api/investigations/${selectedInvId}/reports`);
      notify('PDF report generated.', 'success');
      await load();
      await api.downloadFile(`/api/reports/${res.report.id}/download`, `${res.report.title}.pdf`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate PDF report.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.del(`/api/reports/${deleteTarget.id}`);
      notify('Report deleted.', 'success');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete report.', 'error');
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Investigation reports"
        description="Generate and download audit-ready PDF dossiers built directly from verified investigation records."
      />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-5">
        <div className="flex-1 space-y-1.5">
          <label htmlFor="report-inv-select" className="block text-xs font-semibold text-slate-700">
            Generate report for investigation
          </label>
          <select
            id="report-inv-select"
            value={selectedInvId}
            onChange={(e) => setSelectedInvId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
          >
            {investigations.length === 0 ? (
              <option value="">No investigations available</option>
            ) : (
              investigations.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title} ({i.referenceCode})
                </option>
              ))
            )}
          </select>
        </div>
        <Button onClick={handleGenerate} loading={generating} disabled={!selectedInvId}>
          <FileArchive className="h-4 w-4" />
          Generate PDF Report
        </Button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={<FileArchive className="h-7 w-7" />}
          title="No PDF reports generated yet"
          description="Select an investigation above and click Generate PDF Report to create a downloadable dossier."
        />
      ) : (
        <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Report</th>
                <th className="px-4 py-3 text-right">Findings</th>
                <th className="px-4 py-3 text-right">Conflicts</th>
                <th className="px-4 py-3 text-right">Gaps</th>
                <th className="px-4 py-3 text-right">Size</th>
                <th className="px-4 py-3">Generated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-slate-900">{r.title}</p>
                    <p className="text-xs text-slate-500">Mode: {r.analysisMode}</p>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums">{r.findingCount}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-red-700">{r.contradictionCount}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-amber-800">{r.gapCount}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs">{formatBytes(r.fileSizeBytes)}</td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatDateTime(r.generatedAt)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => api.downloadFile(`/api/reports/${r.id}/download`, `${r.title}.pdf`)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        className="p-1.5 text-slate-400 hover:text-red-700"
                        aria-label="Delete report"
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

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete report?"
        description={`Remove "${deleteTarget?.title}"? You can regenerate it from the investigation at any time.`}
        confirmLabel="Delete Report"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}

export function NotificationsPage() {
  const { notify } = useToast();
  const { setUnreadNotifications } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ items: NotificationItem[] }>('/api/notifications');
      setItems(res.items);
      setUnreadNotifications(res.items.filter((n) => !n.isRead).length);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load notifications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, setUnreadNotifications]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: string) => {
    try {
      await api.patch(`/api/notifications/${id}/read`);
      setItems((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
        setUnreadNotifications(next.filter((n) => !n.isRead).length);
        return next;
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update notification.', 'error');
    }
  };

  const markAllRead = async () => {
    try {
      await api.post('/api/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifications(0);
      notify('All notifications marked read.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update notifications.', 'error');
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Notifications"
        description="Updates from document analyses, detected contradictions, and generated reports."
        actions={
          <Button variant="secondary" size="sm" onClick={markAllRead} disabled={items.every((i) => i.isRead)}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        }
      />

      {loading ? (
        <TableSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-7 w-7" />}
          title="No notifications"
          description="You will be notified here when investigations finish analyzing or PDF reports are generated."
        />
      ) : (
        <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-200">
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 ${
                n.isRead ? 'bg-white' : 'bg-teal-50/40'
              }`}
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  {n.title}
                  {!n.isRead && <span className="ml-2 text-xs font-medium text-teal-800">Unread</span>}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                <p className="text-xs font-mono text-slate-500 tabular-nums">{formatDateTime(n.createdAt)}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {n.investigationId && (
                  <Link
                    to={`/app/investigations/${n.investigationId}`}
                    className="text-xs font-semibold text-teal-800 hover:underline"
                  >
                    Open case
                  </Link>
                )}
                {!n.isRead && (
                  <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>
                    Mark read
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
