import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Edit3,
  ExternalLink,
  Kanban,
  Plus,
  Search,
  Send,
  Table2,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { OutreachItem, OutreachStatus } from '../types';

const STATUS_OPTIONS: Array<{ value: OutreachStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'ready_to_send', label: 'Ready to send' },
  { value: 'test_sent', label: 'Test sent' },
  { value: 'sent', label: 'Sent' },
  { value: 'replied', label: 'Replied' },
  { value: 'follow_up_required', label: 'Follow-up required' },
  { value: 'not_interested', label: 'Not interested' },
];

export function OutreachPage() {
  const { showToast } = useToast();

  const [records, setRecords] = useState<OutreachItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  const [editingItem, setEditingItem] = useState<OutreachItem | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<OutreachItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editingDateId, setEditingDateId] = useState<string | null>(null);

  const getSuggestedDate = (days = 5) =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const loadOutreach = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listOutreach();
      setRecords(res.outreach);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load outreach records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadOutreach();
  }, [loadOutreach]);

  const handleStatusChange = async (id: string, status: OutreachStatus) => {
    try {
      const res = await api.updateOutreach(id, { status });
      setRecords((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: res.outreach.status, updatedAt: res.outreach.updatedAt } : r)),
      );
      showToast(`Status updated to "${status.replace(/_/g, ' ')}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleFollowUpChange = async (id: string, followUpDate: string) => {
    try {
      const res = await api.updateOutreach(id, { followUpDate: followUpDate || null });
      setRecords((prev) =>
        prev.map((r) => (r.id === id ? { ...r, followUpDate: res.outreach.followUpDate } : r)),
      );
      showToast('Follow-up date updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update follow-up date.', 'error');
    }
  };

  const openEdit = (item: OutreachItem) => {
    setEditingItem(item);
    setEditSubject(item.subject);
    setEditBody(item.body);
    setEditFollowUp(item.followUpDate || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingEdit(true);
    try {
      const res = await api.updateOutreach(editingItem.id, {
        subject: editSubject,
        body: editBody,
        followUpDate: editFollowUp || null,
      });
      setRecords((prev) =>
        prev.map((r) =>
          r.id === editingItem.id
            ? {
                ...r,
                subject: res.outreach.subject,
                body: res.outreach.body,
                followUpDate: res.outreach.followUpDate,
                updatedAt: res.outreach.updatedAt,
              }
            : r,
        ),
      );
      setEditingItem(null);
      showToast('Draft changes saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save draft.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteOutreach(deleteTarget.id);
      setRecords((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast('Outreach draft deleted.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = records.filter((r) => {
    if (statusFilter && r.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${r.subject} ${r.founder?.name || ''} ${r.startup?.name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <AppShell
      breadcrumbs={[{ label: 'Outreach Tracker' }]}
      actions={
        <Link
          to="/app/emails/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Draft</span>
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Outreach Tracker</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage cold-email drafts, follow-up dates, and response states. Statuses are updated
              by you—never inferred automatically.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-slate-200/70 p-1 self-start">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by founder, startup, or email subject"
              className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by outreach status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Send className="h-5 w-5" />}
            title="No outreach records match your filter"
            description="Generate a personalized email from Discovery or clear your search filter to see existing drafts."
            action={
              <Link
                to="/app/emails/new"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Generate an email draft
              </Link>
            }
          />
        ) : viewMode === 'table' ? (
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Founder / Startup</th>
                  <th className="px-4 py-3">Email Subject</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Follow-up Date</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3.5 align-top">
                      <Link
                        to={`/app/founders/${item.founderId}`}
                        className="font-medium text-slate-900 hover:text-indigo-700"
                      >
                        {item.founder?.name || 'Founder'}
                      </Link>
                      <p className="text-xs text-slate-500">{item.startup?.name || 'Startup'}</p>
                    </td>
                    <td className="px-4 py-3.5 align-top max-w-xs">
                      <p className="text-slate-800 truncate">{item.subject}</p>
                      {item.lastTestSentTo ? (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Test-sent to {item.lastTestSentTo}
                          {item.sendMode ? ` (${item.sendMode})` : ''}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <select
                        aria-label={`Status for ${item.subject}`}
                        value={item.status}
                        onChange={(e) =>
                          handleStatusChange(item.id, e.target.value as OutreachStatus)
                        }
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      {item.followUpDate || editingDateId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="date"
                            autoFocus={editingDateId === item.id}
                            aria-label={`Follow-up date for ${item.subject}`}
                            value={item.followUpDate || ''}
                            onChange={(e) => {
                              handleFollowUpChange(item.id, e.target.value);
                              setEditingDateId(null);
                            }}
                            onBlur={() => {
                              if (!item.followUpDate) setEditingDateId(null);
                            }}
                            className="rounded-md border border-slate-200 px-2 py-1 text-xs font-mono tabular-nums text-slate-700"
                          />
                          {item.followUpDate ? (
                            <button
                              type="button"
                              onClick={() => handleFollowUpChange(item.id, '')}
                              className="text-[11px] text-slate-400 hover:text-slate-700"
                              title="Clear follow-up date"
                            >
                              Clear
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-slate-400">Not scheduled</span>
                          <button
                            type="button"
                            onClick={() => setEditingDateId(item.id)}
                            className="font-medium text-indigo-700 hover:underline"
                          >
                            Set
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFollowUpChange(item.id, getSuggestedDate(5))}
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            title="Schedule follow-up 5 days from today"
                          >
                            +5d
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {item.updatedAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/app/emails/new?outreachId=${item.id}`}
                          className="rounded-md border border-slate-200 p-1.5 text-indigo-600 hover:bg-indigo-50"
                          title="Open in Email Composer & Test-Send"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit draft"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-md border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Delete draft"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-3">
            {STATUS_OPTIONS.map((col) => {
              const colItems = filtered.filter((r) => r.status === col.value);
              return (
                <div
                  key={col.value}
                  className="min-w-[260px] flex-1 rounded-xl border border-slate-200 bg-slate-100/60 p-3 space-y-3"
                >
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-semibold text-slate-800">{col.label}</h2>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {colItems.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-200 bg-white/60 p-3 text-xs text-slate-400 text-center">
                        Empty
                      </p>
                    ) : (
                      colItems.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2"
                        >
                          <p className="text-xs font-semibold text-slate-900">
                            {item.founder?.name || 'Founder'} · {item.startup?.name || 'Startup'}
                          </p>
                          <p className="text-xs text-slate-600 line-clamp-2">{item.subject}</p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            Follow-up: {item.followUpDate || 'Not scheduled'}
                          </p>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => openEdit(item)}
                                className="text-xs font-medium text-indigo-700 hover:underline"
                              >
                                Edit
                              </button>
                              <Link
                                to={`/app/emails/new?outreachId=${item.id}`}
                                className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline"
                              >
                                Composer
                              </Link>
                            </div>
                            <select
                              aria-label={`Move ${item.subject}`}
                              value={item.status}
                              onChange={(e) =>
                                handleStatusChange(item.id, e.target.value as OutreachStatus)
                              }
                              className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]"
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {editingItem ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Edit Outreach Draft ({editingItem.founder?.name})
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <input
                type="text"
                required
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Body</label>
              <textarea
                rows={9}
                required
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm leading-relaxed"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Next Follow-up Date
              </label>
              <input
                type="date"
                value={editFollowUp}
                onChange={(e) => setEditFollowUp(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete outreach draft?"
        description={`This will permanently remove the draft "${deleteTarget?.subject || ''}" from your outreach tracker.`}
        confirmLabel="Delete draft"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
