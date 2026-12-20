import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Search } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.tsx';
import {
  Button,
  ClassificationText,
  DecisionText,
  EmptyState,
  PageHeader,
  Select,
  TableSkeleton,
  Textarea,
} from '../components/ui.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api, classificationLabel, formatDateTime } from '../lib/api.ts';
import type {
  Finding,
  FindingClassification,
  HumanReview,
  HumanReviewDecision,
  Investigation,
} from '../types.ts';

export function ComparisonPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [selectedInvId, setSelectedInvId] = useState(searchParams.get('investigationId') || '');
  const [classification, setClassification] = useState('all');
  const [search, setSearch] = useState('');
  const [findings, setFindings] = useState<Finding[]>([]);
  const [selectedId, setSelectedId] = useState(searchParams.get('findingId') || '');
  const [reviews, setReviews] = useState<HumanReview[]>([]);
  const [loading, setLoading] = useState(true);

  // Review form state
  const [decision, setDecision] = useState<Exclude<HumanReviewDecision, 'pending'>>('confirmed');
  const [overrideClass, setOverrideClass] = useState<FindingClassification>('needs_human_review');
  const [notes, setNotes] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedInvId) qs.set('investigationId', selectedInvId);
      if (classification !== 'all') qs.set('classification', classification);
      if (search.trim()) qs.set('search', search.trim());

      const [invRes, fRes] = await Promise.all([
        api.get<{ items: Investigation[] }>('/api/investigations?limit=100'),
        api.get<{ items: Finding[] }>(`/api/findings?${qs.toString()}`),
      ]);
      setInvestigations(invRes.items);
      setFindings(fRes.items);

      if (fRes.items.length > 0 && !fRes.items.some((f) => f.id === selectedId)) {
        setSelectedId(fRes.items[0].id);
      } else if (fRes.items.length === 0) {
        setSelectedId('');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load findings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [classification, notify, search, selectedId, selectedInvId]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setReviews([]);
      return;
    }
    api
      .get<{ finding: Finding; reviews: HumanReview[] }>(`/api/findings/${selectedId}`)
      .then((res) => {
        setReviews(res.reviews);
        setOverrideClass(res.finding.humanClassification || res.finding.classification);
      })
      .catch(() => setReviews([]));
  }, [selectedId]);

  const activeFinding = findings.find((f) => f.id === selectedId) || null;
  const refA = activeFinding?.evidenceReferences?.find((r) => r.slot === 'A') || null;
  const refB = activeFinding?.evidenceReferences?.find((r) => r.slot === 'B') || null;

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeFinding) return;
    setSavingReview(true);
    try {
      const res = await api.post<{ finding: Finding; review: HumanReview }>(
        `/api/findings/${activeFinding.id}/reviews`,
        {
          decision,
          overrideClassification: decision === 'reclassified' ? overrideClass : null,
          notes,
        },
      );
      setFindings((prev) => prev.map((f) => (f.id === res.finding.id ? res.finding : f)));
      setReviews((prev) => [res.review, ...prev]);
      setNotes('');
      notify('Human review decision recorded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save review.', 'error');
    } finally {
      setSavingReview(false);
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Evidence comparison"
        description="Compare Document A and Document B side by side, inspect verified verbatim excerpts, evaluate alternative hypotheses, and record human judgement."
      />

      {/* Filter toolbar */}
      <div className="mb-6 flex flex-col lg:flex-row lg:items-center gap-3">
        <select
          value={selectedInvId}
          onChange={(e) => {
            setSelectedInvId(e.target.value);
            if (e.target.value) setSearchParams({ investigationId: e.target.value });
            else setSearchParams({});
          }}
          aria-label="Select investigation"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 lg:w-72"
        >
          <option value="">All investigations</option>
          {investigations.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { id: 'all', label: 'All' },
            { id: 'potential_contradiction', label: 'Contradictions' },
            { id: 'information_gap', label: 'Silence Gaps' },
            { id: 'consistent', label: 'Consistent' },
            { id: 'partial_match', label: 'Partial Match' },
            { id: 'needs_human_review', label: 'Needs Review' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setClassification(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                classification === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative lg:ml-auto">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search findings..."
            className="w-full lg:w-56 rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : findings.length === 0 ? (
        <EmptyState
          title="No findings match your filters"
          description="Run analysis on an investigation with two or more uploaded statements to populate cross-document comparisons."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Findings list */}
          <div className="xl:col-span-4 border border-slate-200 rounded-xl bg-white divide-y divide-slate-200 max-h-[75vh] overflow-y-auto">
            {findings.map((f) => {
              const active = f.id === activeFinding?.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={active ? 'text-xs font-semibold text-teal-300' : ''}>
                      {active ? classificationLabel(f.classification) : <ClassificationText classification={f.classification} />}
                    </span>
                    <span className={`text-xs ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {f.humanDecision.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold leading-snug">{f.title}</p>
                  <p className={`mt-1 text-xs line-clamp-2 ${active ? 'text-slate-300' : 'text-slate-600'}`}>
                    {f.summary}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Side-by-side detail panel */}
          {activeFinding && (
            <div className="xl:col-span-8 space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <ClassificationText classification={activeFinding.classification} />
                    <h2 className="text-xl font-semibold text-slate-900">{activeFinding.title}</h2>
                    <p className="text-xs text-slate-500 font-mono">
                      Dimension: {activeFinding.dimension} · Uncertainty: {activeFinding.uncertainty} · Engine: {activeFinding.analysisMode}
                      {activeFinding.isDemo ? ' · Fictional demo' : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Human review</p>
                    <DecisionText decision={activeFinding.humanDecision} />
                    {activeFinding.humanClassification && (
                      <p className="text-xs text-blue-800 font-medium mt-0.5">
                        Reclassified: {classificationLabel(activeFinding.humanClassification)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 text-sm">
                  <p className="text-slate-900 font-medium">{activeFinding.summary}</p>
                  <p className="text-slate-600 leading-relaxed">{activeFinding.explanation}</p>
                </div>

                {/* Side-by-side Document A vs Document B */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        Document A · {refA?.documentName || activeFinding.documentAName || 'Source'}
                      </span>
                      {refA && (
                        <span className="text-xs font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          p.{refA.pageNumber} · ¶{refA.paragraphIndex}
                        </span>
                      )}
                    </div>
                    {refA ? (
                      <>
                        <blockquote className="text-sm text-slate-800 italic leading-relaxed">
                          “{refA.exactExcerpt}”
                        </blockquote>
                        <p className="inline-flex items-center gap-1 text-xs text-teal-800 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified exact substring in extracted text
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">No source excerpt recorded.</p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        Document B · {refB?.documentName || activeFinding.documentBName || 'Compared Document'}
                      </span>
                      {refB && (
                        <span className="text-xs font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          p.{refB.pageNumber} · ¶{refB.paragraphIndex}
                        </span>
                      )}
                    </div>
                    {refB ? (
                      <>
                        <blockquote className="text-sm text-slate-800 italic leading-relaxed">
                          “{refB.exactExcerpt}”
                        </blockquote>
                        <p className="inline-flex items-center gap-1 text-xs text-teal-800 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified exact substring in extracted text
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-amber-900 leading-relaxed">
                        No matching statement was found in{' '}
                        <span className="font-semibold">{activeFinding.documentBName || 'Document B'}</span>.
                        Silence Detector flagged this as an omission rather than a contradiction.
                      </p>
                    )}
                  </div>
                </div>

                {/* Alternative Explanations */}
                {activeFinding.alternativeExplanations.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Alternative explanations (unverified hypotheses)
                    </h3>
                    <div className="grid grid-cols-1 gap-2">
                      {activeFinding.alternativeExplanations.map((alt, idx) => (
                        <div key={idx} className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs">
                          <p className="font-semibold text-slate-900">{alt.hypothesis}</p>
                          <p className="mt-0.5 text-slate-600 leading-relaxed">{alt.rationale}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Human Review Controls — kept distinct from automated classification */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Human review decision</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Your review is recorded separately with your identity and timestamp. The original automated conclusion remains preserved.
                  </p>
                </div>

                <form onSubmit={handleSubmitReview} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Select
                      label="Review decision"
                      value={decision}
                      onChange={(e) =>
                        setDecision(e.target.value as Exclude<HumanReviewDecision, 'pending'>)
                      }
                    >
                      <option value="confirmed">Confirm finding</option>
                      <option value="rejected">Reject finding</option>
                      <option value="reclassified">Reclassify finding</option>
                      <option value="further_investigation">Mark for further investigation</option>
                    </Select>

                    {decision === 'reclassified' && (
                      <Select
                        label="New classification"
                        value={overrideClass}
                        onChange={(e) => setOverrideClass(e.target.value as FindingClassification)}
                      >
                        <option value="potential_contradiction">Potential contradiction</option>
                        <option value="information_gap">Information gap</option>
                        <option value="consistent">Consistent</option>
                        <option value="partial_match">Partial match</option>
                        <option value="needs_human_review">Needs human review</option>
                      </Select>
                    )}
                  </div>

                  <Textarea
                    label="Investigator notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Document supporting observations, badge logs checked, or next steps..."
                  />

                  <Button type="submit" loading={savingReview}>
                    Save Review Decision
                  </Button>
                </form>

                {reviews.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-2">
                    <h4 className="text-xs font-semibold text-slate-600">Review history</h4>
                    <ul className="divide-y divide-slate-200 text-xs">
                      {reviews.map((r) => (
                        <li key={r.id} className="py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {r.reviewerName || r.reviewerEmail} · {r.decision.replace('_', ' ')}
                              {r.overrideClassification ? ` → ${classificationLabel(r.overrideClassification)}` : ''}
                            </span>
                            <span className="font-mono text-slate-500 tabular-nums">
                              {formatDateTime(r.createdAt)}
                            </span>
                          </div>
                          {r.notes && <p className="mt-1 text-slate-600">{r.notes}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
