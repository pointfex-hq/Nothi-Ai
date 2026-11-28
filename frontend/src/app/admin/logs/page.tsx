'use client';

import { useEffect, useState, useCallback } from 'react';
import { serverApi, ServerAuditLog } from '@/lib/api';
import { formatAuditAction, formatAuditDetails } from '@/lib/audit-format';
import { DataTable, DataTableColumn } from '@/components/ui/DataTable';
import { Drawer, EmptyState } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

const PAGE_SIZE = 12;

function maskSensitive(text?: string | null): string {
  if (!text) return '—';
  return text
    .replace(/\b\d{10,17}\b/g, (m) => `${m.slice(0, 2)}******${m.slice(-2)}`)
    .replace(/(password|token|secret)=[^&\s]+/gi, '$1=***');
}

function getSeverity(action: string): 'high' | 'medium' | 'info' {
  const upper = action.toUpperCase();
  if (upper.includes('DELETE') || upper.includes('FAIL') || upper.includes('BAN')) return 'high';
  if (upper.includes('SUSPEND') || upper.includes('LIMIT') || upper.includes('REVOKE')) return 'medium';
  return 'info';
}

export default function AdminLogsPage() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<ServerAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium' | 'info'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [detailLog, setDetailLog] = useState<ServerAuditLog | null>(null);

  const loadLogs = useCallback(() => {
    setLoading(true);
    serverApi.admin
      .getAuditLogs()
      .then((res) => setLogs(res))
      .catch(() => showToast({ type: 'error', key: 'logs-err', message: 'Could not load audit logs.' }))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    let active = true;
    serverApi.admin
      .getAuditLogs()
      .then((res) => {
        if (active) setLogs(res);
      })
      .catch(() => {
        if (active) showToast({ type: 'error', key: 'logs-err', message: 'Could not load audit logs.' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action)));

  const filtered = logs.filter((log) => {
    if (actionFilter !== 'all' && log.action !== actionFilter) return false;
    if (severityFilter !== 'all' && getSeverity(log.action) !== severityFilter) return false;
    if (dateFrom) {
      const fromMs = new Date(dateFrom).getTime();
      if (log.timestamp < fromMs) return false;
    }
    if (dateTo) {
      const toMs = new Date(dateTo).getTime() + 86400000;
      if (log.timestamp > toMs) return false;
    }
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${log.action} ${log.adminId || ''} ${log.targetId || ''} ${log.details || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleExportCsv = () => {
    const header = ['Time', 'Actor', 'Action', 'Target', 'Details', 'Severity'];
    const rows = filtered.map((l) => [
      new Date(l.timestamp).toISOString(),
      l.adminId || 'system',
      l.action,
      l.targetId || '',
      maskSensitive(l.details),
      getSeverity(l.action),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nothi-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast({ type: 'success', key: 'csv-export', message: `Exported ${filtered.length} log rows.` });
  };

  const columns: DataTableColumn<ServerAuditLog>[] = [
    {
      key: 'time',
      header: 'Time',
      render: (l) => (
        <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap">
          {new Date(l.timestamp).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (l) => (
        <span className="font-mono text-xs text-ink truncate max-w-[140px] block" title={l.adminId || 'system'}>
          {l.adminId || 'system'}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => {
        const sev = getSeverity(l.action);
        return (
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${
              sev === 'high'
                ? 'bg-vermillion/10 text-vermillion'
                : sev === 'medium'
                ? 'bg-brass/20 text-ink'
                : 'bg-paper-dark text-ink'
            }`}
          >
            {formatAuditAction(l.action)}
          </span>
        );
      },
    },
    {
      key: 'target',
      header: 'Details',
      render: (l) => (
        <span className="text-xs text-ink truncate max-w-[280px] block" title={formatAuditDetails(l.details, l.targetId)}>
          {formatAuditDetails(l.details, l.targetId)}
        </span>
      ),
    },
    {
      key: 'inspect',
      header: '',
      align: 'right',
      render: (l) => (
        <button
          type="button"
          onClick={() => setDetailLog(l)}
          className="px-3 py-1 rounded-lg border border-border text-xs font-semibold text-ink hover:bg-paper-dark cursor-pointer min-h-[36px]"
        >
          Inspect
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">Logs</h1>
          <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
            Audit trail across user sessions, status actions, and policy updates. Sensitive IDs and tokens are masked.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadLogs}
            className="px-3.5 py-2 rounded-lg border border-border bg-paper-light text-xs font-semibold text-ink hover:bg-paper-dark cursor-pointer min-h-[44px]"
          >
            Refresh
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="px-4 py-2 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-semibold hover:bg-[#252b31] cursor-pointer disabled:opacity-40 min-h-[44px]"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search user, action, target..."
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-xs text-ink min-h-[44px]"
        />
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-xs text-ink min-h-[44px]"
        >
          <option value="all">All actions</option>
          {uniqueActions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value as 'all' | 'high' | 'medium' | 'info');
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-xs text-ink min-h-[44px]"
        >
          <option value="all">All severities</option>
          <option value="high">High (Delete / Fail / Ban)</option>
          <option value="medium">Medium (Suspend / Limits)</option>
          <option value="info">Info</option>
        </select>
        <input
          type="date"
          aria-label="From date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-xs text-ink min-h-[44px]"
        />
        <input
          type="date"
          aria-label="To date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-xs text-ink min-h-[44px]"
        />
      </div>

      {loading ? (
        <div className="h-48 rounded-xl border border-border bg-paper-light animate-pulse" />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={pageRows}
            rowKey={(l) => l.id}
            empty={<EmptyState title="No audit logs found" description="Try broadening your date range or search filters." />}
          />

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs font-sans text-ink-muted">
              <span>
                Page {safePage} of {totalPages} ({filtered.length} entries)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded border border-border disabled:opacity-40 cursor-pointer min-h-[36px]"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded border border-border disabled:opacity-40 cursor-pointer min-h-[36px]"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <Drawer open={!!detailLog} title="Audit Log Details" onClose={() => setDetailLog(null)}>
        {detailLog && (
          <div className="space-y-3 text-xs font-sans">
            <div className="p-3 rounded-lg bg-paper-light border border-border space-y-2">
              <div>
                <span className="text-ink-muted block">Log ID</span>
                <span className="font-mono text-ink">{detailLog.id}</span>
              </div>
              <div>
                <span className="text-ink-muted block">Timestamp</span>
                <span className="font-mono text-ink">{new Date(detailLog.timestamp).toLocaleString()}</span>
              </div>
              <div>
                <span className="text-ink-muted block">Action</span>
                <span className="font-mono font-semibold text-ink">{detailLog.action}</span>
              </div>
              <div>
                <span className="text-ink-muted block">Actor</span>
                <span className="font-mono text-ink">{detailLog.adminId || 'system'}</span>
              </div>
              <div>
                <span className="text-ink-muted block">Target</span>
                <span className="font-mono text-ink">{detailLog.targetId || '—'}</span>
              </div>
              <div>
                <span className="text-ink-muted block">Details (Masked)</span>
                <span className="text-ink break-words">{maskSensitive(detailLog.details)}</span>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
