import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, FilePlus2, FlaskConical, Search } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.tsx';
import { Button, EmptyState, PageHeader, TableSkeleton } from '../components/ui.tsx';
import { api, formatDateTime } from '../lib/api.ts';
import { useToast } from '../context/ToastContext.tsx';
import type { DashboardSummary } from '../types.ts';

export function DashboardPage() {
  const navigate = useNavigate();
  const { notify } = useToast();

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await api.get<DashboardSummary>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await api.post<{ investigation: { id: string } }>('/api/demo/load');
      notify('Fictional 3-document demo case loaded and analyzed.', 'success');
      navigate(`/app/investigations/${res.investigation.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load demo data.', 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const filteredInvestigations = (data?.recentInvestigations || []).filter((inv) => {
    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      inv.title.toLowerCase().includes(q) ||
      inv.referenceCode.toLowerCase().includes(q) ||
      inv.category.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const kpis = [
    { label: 'Total investigations', value: data?.totalInvestigations ?? 0, sub: `${data?.activeInvestigations ?? 0} active` },
    { label: 'Documents analysed', value: data?.documentsAnalysed ?? 0, sub: 'Extracted & indexed' },
    { label: 'Claims extracted', value: data?.claimsExtracted ?? 0, sub: 'Source-linked' },
    { label: 'Potential contradictions', value: data?.potentialContradictions ?? 0, sub: 'Require review', accent: 'text-red-700' },
    { label: 'Information gaps', value: data?.informationGaps ?? 0, sub: 'Silence Detector', accent: 'text-amber-800' },
    { label: 'Pending human reviews', value: data?.pendingHumanReviews ?? 0, sub: `${data?.reportsGenerated ?? 0} PDF report(s)` },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Investigation overview"
        description="Live summary of your investigations, extracted evidence, potential contradictions, and pending human reviews."
        actions={
          <>
            <Button variant="secondary" onClick={handleLoadDemo} loading={demoLoading}>
              <FlaskConical className="h-4 w-4 text-teal-700" />
              Load Fictional Demo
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

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={load}>
            Retry
          </Button>
        </div>
      )}

      {/* KPI Strip — single hairline grid, tabular figures */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border border-slate-200 rounded-xl bg-white divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-hidden mb-8">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="p-5">
            <p className="text-xs font-medium text-slate-600">{kpi.label}</p>
            <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${kpi.accent || 'text-slate-900'}`}>
              {loading ? '—' : kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{kpi.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        {/* Recent investigations */}
        <section className="xl:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Recent investigations</h2>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by title or ref..."
                  className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none w-52"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter investigations by status"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-teal-700 focus:outline-none"
              >
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="under_review">Under review</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          {loading ? (
            <TableSkeleton rows={4} />
          ) : filteredInvestigations.length === 0 ? (
            <EmptyState
              title={data?.totalInvestigations === 0 ? 'No investigations yet' : 'No matching investigations'}
              description={
                data?.totalInvestigations === 0
                  ? 'Create your first investigation or load the fictional 3-document delivery demonstration to explore contradiction detection and PDF reporting.'
                  : 'Try clearing your search query or switching the status filter.'
              }
              action={
                data?.totalInvestigations === 0 ? (
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button variant="teal" onClick={handleLoadDemo} loading={demoLoading}>
                      Load Fictional Demo
                    </Button>
                    <Link
                      to="/app/investigations/new"
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
                    >
                      Create Investigation
                    </Link>
                  </div>
                ) : undefined
              }
            />
          ) : (
            <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Investigation</th>
                    <th className="px-4 py-3 text-right">Docs</th>
                    <th className="px-4 py-3 text-right">Conflicts</th>
                    <th className="px-4 py-3 text-right">Gaps</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredInvestigations.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3.5 min-w-[220px]">
                        <Link
                          to={`/app/investigations/${inv.id}`}
                          className="font-medium text-slate-900 hover:text-teal-800"
                        >
                          {inv.title}
                        </Link>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {inv.referenceCode} · {inv.status.replace('_', ' ')}
                          {inv.isDemo ? ' · Fictional demo' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                        {inv.documentCount ?? 0}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-red-700 font-medium">
                        {inv.contradictionCount ?? 0}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-amber-800 font-medium">
                        {inv.gapCount ?? 0}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDateTime(inv.updatedAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          to={`/app/investigations/${inv.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
                        >
                          Open <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end">
            <Link to="/app/investigations" className="text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline">
              View all investigations →
            </Link>
          </div>
        </section>

        {/* Recent activity */}
        <section className="xl:col-span-4 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Recent activity</h2>
          {loading ? (
            <TableSkeleton rows={5} />
          ) : (data?.recentActivity || []).length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-8 text-sm text-slate-600">
              Activity logs will appear here as you upload documents, run analyses, and record reviews.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
              {data!.recentActivity.slice(0, 8).map((ev) => (
                <div key={ev.id} className="px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {ev.action.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                    </span>
                    <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{ev.details}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
