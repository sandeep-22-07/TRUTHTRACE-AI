import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Search, Trash2, Upload, X } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.tsx';
import { Button, ConfirmModal, EmptyState, PageHeader, TableSkeleton } from '../components/ui.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api, formatBytes, formatDateTime } from '../lib/api.ts';
import type { DocumentItem, DocumentPage, ExtractedClaim, Investigation } from '../types.ts';

export function DocumentsPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedInvId, setSelectedInvId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    document: DocumentItem;
    pages: DocumentPage[];
    claims: ExtractedClaim[];
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (selectedInvId) qs.set('investigationId', selectedInvId);
      const [docsRes, invRes] = await Promise.all([
        api.get<{ items: DocumentItem[] }>(`/api/documents?${qs.toString()}`),
        api.get<{ items: Investigation[] }>('/api/investigations?limit=100'),
      ]);
      setDocs(docsRes.items);
      setInvestigations(invRes.items);
      if (!selectedInvId && invRes.items.length > 0) {
        // Leave filter empty by default; target upload uses first available investigation when selected
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load documents.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, search, selectedInvId]);

  useEffect(() => {
    load();
  }, [load]);

  const openPreview = useCallback(
    async (docId: string) => {
      try {
        const res = await api.get<{
          document: DocumentItem;
          pages: DocumentPage[];
          claims: ExtractedClaim[];
        }>(`/api/documents/${docId}`);
        setPreviewDoc(res);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to preview document.', 'error');
      }
    },
    [notify],
  );

  useEffect(() => {
    const previewId = searchParams.get('preview');
    if (previewId) {
      openPreview(previewId);
    }
  }, [openPreview, searchParams]);

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const targetInv = selectedInvId || investigations[0]?.id;
    if (!targetInv) {
      notify('Create an investigation first before uploading documents.', 'error');
      return;
    }
    const form = new FormData();
    Array.from(fileList).forEach((f) => form.append('files', f));
    setUploading(true);
    try {
      const res = await api.post<{
        uploaded: DocumentItem[];
        duplicates: Array<{ filename: string }>;
        rejected: Array<{ filename: string; error: string }>;
      }>(`/api/investigations/${targetInv}/documents`, form);
      if (res.uploaded.length > 0) notify(`Uploaded ${res.uploaded.length} document(s).`, 'success');
      if (res.duplicates.length > 0) notify(`${res.duplicates.length} duplicate file(s) skipped.`, 'info');
      if (res.rejected.length > 0) notify(`${res.rejected.length} file(s) rejected: ${res.rejected[0].error}`, 'error');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.del(`/api/documents/${deleteTarget.id}`);
      notify('Document deleted.', 'success');
      if (previewDoc?.document.id === deleteTarget.id) setPreviewDoc(null);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete document.', 'error');
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Document library"
        description="Inspect extracted text, page counts, SHA-256 verification hashes, and extraction logs across your investigations."
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => handleUpload(e.target.files)}
            />
            <Button
              loading={uploading}
              onClick={() => fileInputRef.current?.click()}
              disabled={investigations.length === 0}
            >
              <Upload className="h-4 w-4" />
              Upload Files
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search file names..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
          />
        </div>
        <select
          value={selectedInvId}
          onChange={(e) => setSelectedInvId(e.target.value)}
          aria-label="Filter by investigation"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All investigations</option>
          {investigations.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : docs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-7 w-7" />}
          title="No documents found"
          description={
            investigations.length === 0
              ? 'Create an investigation first, then upload PDF, DOCX, or TXT statements.'
              : 'Upload files to extract verifiable text and begin comparison.'
          }
          action={
            investigations.length === 0 ? (
              <Link
                to="/app/investigations/new"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
              >
                Create Investigation
              </Link>
            ) : (
              <Button onClick={() => fileInputRef.current?.click()} loading={uploading}>
                Upload Files
              </Button>
            )
          }
        />
      ) : (
        <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Investigation</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Pages</th>
                <th className="px-4 py-3 text-right">Size</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {docs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openPreview(d.id)}
                      className="font-medium text-slate-900 hover:text-teal-800 text-left cursor-pointer"
                    >
                      {d.originalFilename}
                    </button>
                    <p className="text-xs text-slate-500 font-mono">
                      {d.extractionStatus} · {d.sha256Hash.slice(0, 12)}...
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <Link to={`/app/investigations/${d.investigationId}`} className="hover:underline">
                      {d.investigationTitle}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs uppercase font-mono text-slate-600">
                    {d.fileExtension.replace('.', '')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{d.pageCount}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatBytes(d.fileSizeBytes)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDateTime(d.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openPreview(d.id)}
                        className="text-xs font-medium text-teal-800 hover:underline cursor-pointer"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(d)}
                        className="p-1 text-slate-400 hover:text-red-700"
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

      {/* Document Inspector Drawer */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-slate-200 p-6 shadow-xl space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-900 truncate">
                  {previewDoc.document.originalFilename}
                </h2>
                <p className="text-xs text-slate-500 font-mono mt-1">
                  {previewDoc.document.fileExtension.toUpperCase()} · {formatBytes(previewDoc.document.fileSizeBytes)} · {previewDoc.document.pageCount} page(s) · SHA-256: {previewDoc.document.sha256Hash.slice(0, 16)}...
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewDoc(null);
                  if (searchParams.has('preview')) {
                    searchParams.delete('preview');
                    setSearchParams(searchParams);
                  }
                }}
                className="text-slate-400 hover:text-slate-800"
                aria-label="Close inspector"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">Extraction log</h3>
              <pre className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs font-mono text-slate-700 whitespace-pre-wrap">
                {previewDoc.document.extractionLog}
              </pre>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">
                Extracted text by page ({previewDoc.pages.length})
              </h3>
              <div className="space-y-4">
                {previewDoc.pages.map((p) => (
                  <div key={p.id} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                    <div className="bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-xs font-mono text-slate-600">
                      Page {p.pageNumber}
                    </div>
                    <pre className="p-4 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
                      {p.textContent || '(No text extracted on this page.)'}
                    </pre>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">
                Claims extracted from this document ({previewDoc.claims.length})
              </h3>
              {previewDoc.claims.length === 0 ? (
                <p className="text-xs text-slate-500">No claims extracted yet. Run analysis from the investigation page.</p>
              ) : (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {previewDoc.claims.map((c) => (
                    <li key={c.id} className="p-3 text-xs">
                      <p className="font-semibold text-slate-900">
                        {c.category} · p.{c.pageNumber} — {c.claimText}
                      </p>
                      <p className="text-slate-600 italic mt-0.5">“{c.sourceExcerpt}”</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete document?"
        description={`Remove "${deleteTarget?.originalFilename}" permanently?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
