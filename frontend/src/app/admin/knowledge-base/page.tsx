'use client';

import { useEffect, useState, FormEvent } from 'react';
import { adminApi, KbFileRecord, validateKbUploadFile } from '@/lib/admin-api';
import { FileUploader } from '@/components/ui/FileUploader';
import { ConfirmDialog, DemoBanner, Drawer, EmptyState, FormField } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminKnowledgeBasePage() {
  const { showToast } = useToast();
  const [files, setFiles] = useState<KbFileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | KbFileRecord['status']>('all');

  const [selectedFile, setSelectedFile] = useState<KbFileRecord | null>(null);
  const [editMeta, setEditMeta] = useState({
    title: '',
    act: '',
    version: '',
    tags: '',
    verifiedForCitation: false,
  });
  const [deleteTarget, setDeleteTarget] = useState<KbFileRecord | null>(null);

  useEffect(() => {
    adminApi
      .getKbFiles()
      .then((res) => {
        setFiles(res);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const persist = async (next: KbFileRecord[]) => {
    setFiles(next);
    await adminApi.saveKbFiles(next);
  };

  const handleUpload = async (selected: File[]) => {
    const newRecords: KbFileRecord[] = selected.map((f) => ({
      id: `kb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: f.name.replace(/\.[^.]+$/, ''),
      filename: f.name,
      act: 'Unassigned Statute',
      version: 'v1.0',
      tags: ['uploaded'],
      sizeBytes: f.size,
      mimeType: f.type || 'application/octet-stream',
      status: 'uploaded',
      verifiedForCitation: false,
      uploadedAt: Date.now(),
      updatedAt: Date.now(),
      history: [{ version: 'v1.0', updatedAt: Date.now(), filename: f.name }],
    }));
    await persist([...newRecords, ...files]);
    showToast({
      type: 'success',
      key: 'kb-upload',
      message: `${selected.length} file${selected.length > 1 ? 's' : ''} uploaded (unverified until reviewed).`,
    });
  };

  const openDetail = (f: KbFileRecord) => {
    setSelectedFile(f);
    setEditMeta({
      title: f.title,
      act: f.act,
      version: f.version,
      tags: f.tags.join(', '),
      verifiedForCitation: f.verifiedForCitation,
    });
  };

  const handleSaveMetadata = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    const next = files.map((f) =>
      f.id === selectedFile.id
        ? {
            ...f,
            title: editMeta.title.trim() || f.title,
            act: editMeta.act.trim() || f.act,
            version: editMeta.version.trim() || f.version,
            tags: editMeta.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean),
            verifiedForCitation: editMeta.verifiedForCitation,
            updatedAt: Date.now(),
          }
        : f
    );
    await persist(next);
    setSelectedFile(null);
    showToast({ type: 'success', key: 'kb-meta-save', message: 'Metadata updated.' });
  };

  const handleReindex = async (fileId: string) => {
    const processing = files.map((f) => (f.id === fileId ? { ...f, status: 'processing' as const } : f));
    setFiles(processing);
    setTimeout(async () => {
      const indexed = processing.map((f) =>
        f.id === fileId ? { ...f, status: 'indexed' as const, updatedAt: Date.now() } : f
      );
      await persist(indexed);
      showToast({ type: 'success', key: `kb-reindex-${fileId}`, message: 'File re-indexed.' });
    }, 500);
  };

  const handleReplaceFile = async (fileId: string, replacement: File | null) => {
    if (!replacement) return;
    const err = validateKbUploadFile(replacement);
    if (err) {
      showToast({ type: 'error', key: 'kb-replace-err', message: err });
      return;
    }
    const next = files.map((f) => {
      if (f.id !== fileId) return f;
      const nextVersion = `v${(parseFloat(f.version.replace(/^v/i, '')) + 0.1 || 1.1).toFixed(1)}`;
      return {
        ...f,
        filename: replacement.name,
        sizeBytes: replacement.size,
        version: nextVersion,
        status: 'uploaded' as const,
        updatedAt: Date.now(),
        history: [{ version: nextVersion, updatedAt: Date.now(), filename: replacement.name }, ...f.history],
      };
    });
    await persist(next);
    setSelectedFile(next.find((x) => x.id === fileId) || null);
    showToast({ type: 'success', key: `kb-replace-${fileId}`, message: `Replaced with ${replacement.name}.` });
  };

  const filtered = files.filter((f) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      f.title.toLowerCase().includes(q) ||
      f.filename.toLowerCase().includes(q) ||
      f.act.toLowerCase().includes(q);
    const matchS = statusFilter === 'all' || f.status === statusFilter;
    return matchQ && matchS;
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">Knowledge Base (RAG Files)</h1>
        <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
          Manage uploaded statutory documents. Unverified files are never used to produce legal citations.
        </p>
      </div>

      {adminApi.isMockActive && <DemoBanner />}

      <FileUploader onFilesSelected={handleUpload} />

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title, filename, or Act..."
          className="px-3.5 py-2 rounded-lg border border-border bg-paper-light text-sm font-sans text-ink w-full sm:w-64 min-h-[44px]"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | KbFileRecord['status'])}
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-sm font-sans text-ink min-h-[44px]"
        >
          <option value="all">All statuses</option>
          <option value="uploaded">Uploaded</option>
          <option value="processing">Processing</option>
          <option value="indexed">Indexed</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {loading ? (
        <div className="h-40 rounded-xl border border-border bg-paper-light animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No knowledge-base files match" description="Upload a PDF, DOCX, TXT, MD, or JSON file above." />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((f) => (
            <div
              key={f.id}
              className="p-4 rounded-xl border border-border bg-paper-light flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-sans text-sm font-semibold text-ink truncate" title={f.title}>
                    {f.title}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-sans font-medium bg-paper-dark text-ink capitalize">
                    {f.status}
                  </span>
                  {f.verifiedForCitation ? (
                    <span className="px-2 py-0.5 rounded text-[11px] font-sans font-semibold bg-green-deep/10 text-green-deep">
                      Verified for citation
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[11px] font-sans font-medium bg-brass/15 text-ink">
                      Unverified
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-ink-muted truncate" title={f.filename}>
                  {f.filename} • {f.act} • {f.version} • {(f.sizeBytes / 1024).toFixed(1)} KB
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => openDetail(f)}
                  className="px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-semibold text-ink hover:bg-paper-dark cursor-pointer min-h-[36px]"
                >
                  Details / Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleReindex(f.id)}
                  className="px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-semibold text-ink hover:bg-paper-dark cursor-pointer min-h-[36px]"
                >
                  Re-index
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(f)}
                  className="px-3 py-1.5 rounded-lg border border-vermillion/40 text-xs font-semibold text-vermillion hover:bg-vermillion/10 cursor-pointer min-h-[36px]"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail & Metadata Drawer */}
      <Drawer open={!!selectedFile} title={selectedFile?.title || 'File Details'} onClose={() => setSelectedFile(null)}>
        {selectedFile && (
          <div className="space-y-6">
            <form onSubmit={handleSaveMetadata} className="space-y-4">
              <FormField label="Document Title" htmlFor="kb-title">
                <input
                  id="kb-title"
                  type="text"
                  value={editMeta.title}
                  onChange={(e) => setEditMeta({ ...editMeta, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
                />
              </FormField>
              <FormField label="Statute / Act" htmlFor="kb-act">
                <input
                  id="kb-act"
                  type="text"
                  value={editMeta.act}
                  onChange={(e) => setEditMeta({ ...editMeta, act: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
                />
              </FormField>
              <FormField label="Version" htmlFor="kb-version">
                <input
                  id="kb-version"
                  type="text"
                  value={editMeta.version}
                  onChange={(e) => setEditMeta({ ...editMeta, version: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm font-mono"
                />
              </FormField>
              <FormField label="Tags (comma-separated)" htmlFor="kb-tags">
                <input
                  id="kb-tags"
                  type="text"
                  value={editMeta.tags}
                  onChange={(e) => setEditMeta({ ...editMeta, tags: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
                />
              </FormField>

              <div className="p-3.5 rounded-xl border border-brass/50 bg-brass/10 space-y-2">
                <label className="flex items-center gap-2 text-xs font-sans font-semibold text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editMeta.verifiedForCitation}
                    onChange={(e) => setEditMeta({ ...editMeta, verifiedForCitation: e.target.checked })}
                  />
                  <span>Verified for citation (Admin only)</span>
                </label>
                <p className="text-xs font-sans text-ink-muted">
                  Warning: Unverified files are never used to produce legal citations. Only enable after verifying against official gazettes.
                </p>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                Save Metadata
              </button>
            </form>

            {/* Replace File (Keep History) */}
            <div className="pt-4 border-t border-border space-y-3">
              <div className="text-xs font-sans font-semibold text-ink">Replace File (New Version)</div>
              <label className="inline-block px-4 py-2 rounded-lg border border-border bg-paper-light text-xs font-semibold text-ink hover:bg-paper-dark cursor-pointer">
                Choose Replacement File
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.json"
                  onChange={(e) => handleReplaceFile(selectedFile.id, e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <div className="space-y-1.5 pt-2">
                <div className="text-xs font-sans font-semibold text-ink-muted">Version History</div>
                {selectedFile.history.map((h, i) => (
                  <div key={i} className="text-xs font-mono text-ink-muted flex justify-between">
                    <span>{h.version} • {h.filename}</span>
                    <span>{new Date(h.updatedAt).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Knowledge Base File"
        description={
          <>
            Remove <strong className="text-ink">{deleteTarget?.title}</strong> from the knowledge base index?
          </>
        }
        confirmLabel="Delete File"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          const next = files.filter((f) => f.id !== deleteTarget.id);
          await persist(next);
          setDeleteTarget(null);
          showToast({ type: 'success', key: 'kb-del', message: 'File removed.' });
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
