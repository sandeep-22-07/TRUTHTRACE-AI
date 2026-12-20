import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, EyeOff, HelpCircle, Minus } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.tsx';
import { ClassificationText, EmptyState, PageHeader, TableSkeleton } from '../components/ui.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api } from '../lib/api.ts';
import type {
  DocumentItem,
  Finding,
  Investigation,
  SilenceMatrixRow,
  TimelineEvent,
} from '../types.ts';

export function SilenceDetectorPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [invId, setInvId] = useState(searchParams.get('investigationId') || '');
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [matrix, setMatrix] = useState<SilenceMatrixRow[]>([]);
  const [gaps, setGaps] = useState<Finding[]>([]);

  const loadInvestigations = useCallback(async () => {
    try {
      const res = await api.get<{ items: Investigation[] }>('/api/investigations?limit=100');
      setInvestigations(res.items);
      if (!invId && res.items.length > 0) {
        setInvId(res.items[0].id);
      } else if (res.items.length === 0) {
        setLoading(false);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load investigations.', 'error');
      setLoading(false);
    }
  }, [invId, notify]);

  useEffect(() => {
    loadInvestigations();
  }, [loadInvestigations]);

  useEffect(() => {
    if (!invId) return;
    setLoading(true);
    api
      .get<{
        documents: DocumentItem[];
        matrix: SilenceMatrixRow[];
        gaps: Finding[];
      }>(`/api/investigations/${invId}/silence`)
      .then((res) => {
        setDocuments(res.documents);
        setMatrix(res.matrix);
        setGaps(res.gaps);
      })
      .catch((err) => notify(err instanceof Error ? err.message : 'Failed to load Silence Detector.', 'error'))
      .finally(() => setLoading(false));
  }, [invId, notify]);

  return (
    <AppLayout>
      <PageHeader
        title="Silence Detector"
        description="Identify factual details present in one document and absent from another. Omissions are tracked as information gaps—never automatically treated as contradictions."
        actions={
          investigations.length > 0 ? (
            <select
              value={invId}
              onChange={(e) => {
                setInvId(e.target.value);
                setSearchParams({ investigationId: e.target.value });
              }}
              aria-label="Choose investigation"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 max-w-xs"
            >
              {investigations.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />

      {loading ? (
        <TableSkeleton rows={5} />
      ) : investigations.length === 0 || documents.length === 0 ? (
        <EmptyState
          icon={<EyeOff className="h-7 w-7" />}
          title="No document matrix available"
          description="Upload at least two documents to an investigation and run analysis to compare coverage across factual dimensions."
          action={
            <Link to="/app/investigations" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
              Go to Investigations
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          {/* Matrix Table */}
          <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 min-w-[200px]">Factual dimension</th>
                  {documents.map((d) => (
                    <th key={d.id} className="px-4 py-3 min-w-[180px]">
                      {d.originalFilename}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matrix.map((row) => {
                  const countPresent = row.documentPresence.filter((p) => p.present).length;
                  return (
                    <tr key={row.dimension} className={row.hasOmission ? 'bg-amber-50/40' : ''}>
                      <td className="px-4 py-3.5 font-medium text-slate-900">
                        {row.label}
                        {row.hasOmission && (
                          <span className="block text-xs font-normal text-amber-800 mt-0.5">
                            Omission detected
                          </span>
                        )}
                      </td>
                      {row.documentPresence.map((cell) => (
                        <td key={cell.documentId} className="px-4 py-3.5 text-xs">
                          {cell.present ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 font-medium text-teal-800">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Present · p.{cell.pageNumber}
                              </span>
                              <p className="text-slate-700 font-mono">{cell.valueSummary}</p>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Minus className="h-3.5 w-3.5" />
                              Not stated
                            </span>
                          )}
                        </td>
                      ))}
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                        {countPresent} / {documents.length}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Information Gap Findings */}
          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Flagged information gaps ({gaps.length})
            </h2>
            {gaps.length === 0 ? (
              <div className="rounded-lg border border-slate-200 p-6 text-sm text-slate-600">
                No cross-document omissions detected across the tracked factual dimensions.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-200">
                {gaps.map((g) => (
                  <div key={g.id} className="p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="space-y-1.5 max-w-3xl">
                      <ClassificationText classification={g.classification} />
                      <h3 className="text-base font-semibold text-slate-900">{g.title}</h3>
                      <p className="text-sm text-slate-600">{g.summary}</p>
                      <p className="text-xs text-slate-500 leading-relaxed">{g.explanation}</p>
                    </div>
                    <Link
                      to={`/app/comparison?investigationId=${invId}&findingId=${g.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0"
                    >
                      Inspect & Review <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export function TimelinePage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [invId, setInvId] = useState(searchParams.get('investigationId') || '');
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [onlyConflicts, setOnlyConflicts] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = invId ? `?investigationId=${encodeURIComponent(invId)}` : '';
      const [invRes, tlRes] = await Promise.all([
        api.get<{ items: Investigation[] }>('/api/investigations?limit=100'),
        api.get<{ items: TimelineEvent[] }>(`/api/timeline${qs}`),
      ]);
      setInvestigations(invRes.items);
      setEvents(tlRes.items);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load timeline.', 'error');
    } finally {
      setLoading(false);
    }
  }, [invId, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const visibleEvents = onlyConflicts
    ? events.filter((e) => e.hasConflict || e.isMissingDate || e.isUncertain)
    : events;

  return (
    <AppLayout>
      <PageHeader
        title="Timeline analysis"
        description="Chronological reconstruction of events, dates, and times across source statements with conflict and missing-date indicators."
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <select
          value={invId}
          onChange={(e) => {
            setInvId(e.target.value);
            if (e.target.value) setSearchParams({ investigationId: e.target.value });
            else setSearchParams({});
          }}
          aria-label="Filter timeline by investigation"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 max-w-xs"
        >
          <option value="">All investigations</option>
          {investigations.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setOnlyConflicts((v) => !v)}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
            onlyConflicts
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {onlyConflicts ? 'Showing conflicts & uncertain only' : 'Show conflicts & uncertain only'}
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : visibleEvents.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-7 w-7" />}
          title="No timeline events found"
          description="Upload documents with dated or timed statements and run analysis to populate the chronological timeline."
        />
      ) : (
        <div className="relative border border-slate-200 rounded-xl bg-white divide-y divide-slate-200">
          {visibleEvents.map((ev) => (
            <div key={ev.id} className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-3 font-mono tabular-nums text-xs space-y-0.5">
                <p className={ev.isMissingDate ? 'text-amber-800 font-semibold' : 'text-slate-900 font-semibold'}>
                  {ev.eventDate || 'Missing date'}
                </p>
                <p className="text-slate-600">{ev.eventTime || 'No timestamp'}</p>
              </div>
              <div className="md:col-span-7 space-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-sm font-semibold text-slate-900">{ev.eventLabel}</p>
                  {ev.hasConflict && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Conflict detected
                    </span>
                  )}
                  {ev.isMissingDate && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Date absent
                    </span>
                  )}
                  {ev.isUncertain && !ev.isMissingDate && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Uncertain phrasing
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 italic leading-relaxed">“{ev.sourceExcerpt}”</p>
                <p className="text-xs text-slate-500">
                  {ev.documentName} · p.{ev.pageNumber}
                  {ev.investigationTitle ? ` · ${ev.investigationTitle}` : ''}
                </p>
              </div>
              <div className="md:col-span-2 md:text-right">
                {ev.findingId && (
                  <Link
                    to={`/app/comparison?investigationId=${ev.investigationId}&findingId=${ev.findingId}`}
                    className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
                  >
                    Open finding →
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}

interface ExplorerChain {
  findingId: string;
  title: string;
  classification: Finding['classification'];
  humanDecision: Finding['humanDecision'];
  dimension: string;
  links: Array<{
    slot: 'A' | 'B' | 'gap';
    documentId: string;
    documentName: string;
    claimId: string | null;
    claimText: string | null;
    pageNumber: number;
    paragraphIndex: number;
    exactExcerpt: string;
    verifiedSubstring: boolean;
  }>;
}

export function EvidenceExplorerPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [invId, setInvId] = useState(searchParams.get('investigationId') || '');
  const [chains, setChains] = useState<ExplorerChain[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ items: Investigation[] }>('/api/investigations?limit=100')
      .then((res) => {
        setInvestigations(res.items);
        if (!invId && res.items.length > 0) setInvId(res.items[0].id);
        else if (res.items.length === 0) setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [invId]);

  useEffect(() => {
    if (!invId) return;
    setLoading(true);
    api
      .get<{ chains: ExplorerChain[] }>(`/api/investigations/${invId}/explorer`)
      .then((res) => setChains(res.chains))
      .catch((err) => notify(err instanceof Error ? err.message : 'Unable to load explorer.', 'error'))
      .finally(() => setLoading(false));
  }, [invId, notify]);

  return (
    <AppLayout>
      <PageHeader
        title="Evidence explorer"
        description="Trace every finding end to end: Document → Claim → Finding → Verified Source Excerpt. No unsupported links are displayed."
        actions={
          investigations.length > 0 ? (
            <select
              value={invId}
              onChange={(e) => {
                setInvId(e.target.value);
                setSearchParams({ investigationId: e.target.value });
              }}
              aria-label="Choose investigation"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 max-w-xs"
            >
              {investigations.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />

      {loading ? (
        <TableSkeleton rows={4} />
      ) : chains.length === 0 ? (
        <EmptyState
          title="No evidence chains yet"
          description="Select an analyzed investigation or run analysis to generate traceable Document → Claim → Finding chains."
        />
      ) : (
        <div className="space-y-5">
          {chains.map((chain) => (
            <div key={chain.findingId} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <ClassificationText classification={chain.classification} />
                  <h3 className="mt-1 text-base font-semibold text-slate-900">{chain.title}</h3>
                </div>
                <Link
                  to={`/app/comparison?investigationId=${invId}&findingId=${chain.findingId}`}
                  className="text-xs font-semibold text-teal-800 hover:underline"
                >
                  Open comparison →
                </Link>
              </div>

              <div className="space-y-3">
                {chain.links.map((lk, idx) => (
                  <div
                    key={`${chain.findingId}-${idx}`}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs items-start"
                  >
                    <div className="lg:col-span-3">
                      <p className="font-semibold text-slate-500">1. Source Document ({lk.slot})</p>
                      <p className="mt-1 font-medium text-slate-900">{lk.documentName}</p>
                      <p className="font-mono text-slate-500 tabular-nums">
                        p.{lk.pageNumber} · ¶{lk.paragraphIndex}
                      </p>
                    </div>
                    <div className="lg:col-span-3">
                      <p className="font-semibold text-slate-500">2. Extracted Claim</p>
                      <p className="mt-1 text-slate-800">{lk.claimText || 'Contextual reference'}</p>
                    </div>
                    <div className="lg:col-span-6">
                      <p className="font-semibold text-slate-500 flex items-center gap-1.5">
                        3. Verified Verbatim Excerpt
                        {lk.verifiedSubstring && (
                          <span className="inline-flex items-center gap-1 text-teal-800 font-medium">
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </span>
                        )}
                      </p>
                      <blockquote className="mt-1 text-slate-800 italic leading-relaxed">
                        “{lk.exactExcerpt}”
                      </blockquote>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
