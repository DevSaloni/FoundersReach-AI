import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Upload,
  UserPlus,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import type { StartupRecord } from '../types';

export function StartupDatabasePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isDemo = Boolean(user?.isDemo);

  const [startups, setStartups] = useState<StartupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add/Edit Startup Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStartup, setEditingStartup] = useState<StartupRecord | null>(null);
  const [formName, setFormName] = useState('');
  const [formWebsite, setFormWebsite] = useState('');
  const [formIndustry, setFormIndustry] = useState('SaaS');
  const [formLocation, setFormLocation] = useState('Bengaluru');
  const [formStage, setFormStage] = useState('Seed');
  const [formType, setFormType] = useState('B2B SaaS');
  const [formTechs, setFormTechs] = useState('');
  const [formRoles, setFormRoles] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formSources, setFormSources] = useState('');
  const [formFounderName, setFormFounderName] = useState('');
  const [formFounderRole, setFormFounderRole] = useState('Co-founder & CEO');
  const [formFounderEmail, setFormFounderEmail] = useState('');
  const [saving, setSaving] = useState(false);

  // CSV Import Modal
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);

  // Add Founder to Existing Startup Modal
  const [addFounderStartup, setAddFounderStartup] = useState<StartupRecord | null>(null);
  const [newFounderName, setNewFounderName] = useState('');
  const [newFounderRole, setNewFounderRole] = useState('Co-founder');
  const [newFounderLinkedin, setNewFounderLinkedin] = useState('');
  const [newFounderEmail, setNewFounderEmail] = useState('');
  const [newFounderEmailSource, setNewFounderEmailSource] = useState('');
  const [savingFounder, setSavingFounder] = useState(false);

  const loadStartups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listStartups(search ? { search } : {});
      setStartups(res.startups);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load startups.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadStartups();
    }, 180);
    return () => clearTimeout(t);
  }, [loadStartups]);

  const openAddModal = () => {
    setEditingStartup(null);
    setFormName('');
    setFormWebsite('');
    setFormIndustry('SaaS');
    setFormLocation('Bengaluru');
    setFormStage('Seed');
    setFormType('B2B SaaS');
    setFormTechs('');
    setFormRoles('Full-Stack Developer, Backend Engineer');
    setFormDesc('');
    setFormSources('');
    setFormFounderName('');
    setFormFounderRole('Co-founder & CEO');
    setFormFounderEmail('');
    setModalOpen(true);
  };

  const openEditModal = (st: StartupRecord) => {
    setEditingStartup(st);
    setFormName(st.name);
    setFormWebsite(st.website);
    setFormIndustry(st.industry);
    setFormLocation(st.location);
    setFormStage(st.startupStage);
    setFormType(st.companyType);
    setFormTechs(st.technologies.join(', '));
    setFormRoles(st.hiringRoles.join(', '));
    setFormDesc(st.description);
    setFormSources(st.sourceUrls.join(', '));
    setModalOpen(true);
  };

  const handleSaveStartup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const splitComma = (v: string) =>
      v
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

    try {
      if (editingStartup) {
        await api.updateStartup(editingStartup.id, {
          name: formName,
          website: formWebsite,
          industry: formIndustry,
          location: formLocation,
          startupStage: formStage,
          companyType: formType,
          technologies: splitComma(formTechs),
          hiringRoles: splitComma(formRoles),
          description: formDesc,
          sourceUrls: splitComma(formSources),
        });
        showToast('Startup record updated.', 'success');
      } else {
        await api.createStartup({
          name: formName,
          website: formWebsite,
          industry: formIndustry,
          location: formLocation,
          startupStage: formStage,
          companyType: formType,
          technologies: splitComma(formTechs),
          hiringRoles: splitComma(formRoles),
          description: formDesc,
          sourceUrls: splitComma(formSources),
          founderName: formFounderName,
          founderRole: formFounderRole,
          founderPublicEmail: formFounderEmail,
        });
        showToast('Startup record added to database.', 'success');
      }
      setModalOpen(false);
      await loadStartups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save startup.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await api.exportStartupsCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'foundersreach_startups.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported startups and founders to CSV.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const handleCsvFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setImporting(true);
    try {
      const res = await api.importStartupsCsv(csvText);
      showToast(
        `Imported ${res.startupsAdded} startup(s) and ${res.foundersAdded} founder(s).`,
        'success',
      );
      setCsvModalOpen(false);
      setCsvText('');
      await loadStartups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const openAddFounderModal = (st: StartupRecord) => {
    setAddFounderStartup(st);
    setNewFounderName('');
    setNewFounderRole('Co-founder');
    setNewFounderLinkedin('');
    setNewFounderEmail('');
    setNewFounderEmailSource('');
  };

  const handleSaveNewFounder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addFounderStartup) return;
    setSavingFounder(true);
    try {
      await api.createFounder({
        companyId: addFounderStartup.id,
        name: newFounderName,
        role: newFounderRole,
        linkedinUrl: newFounderLinkedin || null,
        publicEmail: newFounderEmail || null,
        emailSource: newFounderEmailSource || null,
      });
      showToast(`Added ${newFounderName} to ${addFounderStartup.name}.`, 'success');
      setAddFounderStartup(null);
      await loadStartups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add founder.', 'error');
    } finally {
      setSavingFounder(false);
    }
  };

  return (
    <AppShell
      breadcrumbs={[{ label: 'Startup Database' }]}
      actions={
        <div className="flex items-center gap-2">
          {!isDemo ? (
            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import CSV</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          {!isDemo ? (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Startup</span>
            </button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Indian Startup Database
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Source-traceable directory of Indian startups. Curated{' '}
              <span className="font-mono text-xs text-slate-800">sourced</span> records are
              protected read-only; manually added entries appear as{' '}
              <span className="font-mono text-xs text-slate-800">user_added</span>.
              {isDemo ? ' Demo accounts can browse and export CSV in read-only mode.' : ''}
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {startups.length} companies
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter startups by name, city, industry, technology, or founder..."
              className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Startup</th>
                  <th className="px-4 py-3">Industry &amp; Stage</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Founders</th>
                  <th className="px-4 py-3">Origin &amp; Sources</th>
                  <th className="px-4 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {startups.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-slate-900">{st.name}</div>
                      {st.website ? (
                        <a
                          href={st.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-indigo-700 hover:underline mt-0.5"
                        >
                          <span>{st.website.replace(/^https?:\/\//, '')}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-700">
                      <p className="font-medium text-slate-900">{st.industry}</p>
                      <p className="text-slate-500 mt-0.5">
                        {st.startupStage} · {st.companyType}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-700 whitespace-nowrap">
                      {st.location}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      {st.founders && st.founders.length > 0 ? (
                        <div className="space-y-1">
                          {st.founders.map((f) => (
                            <div key={f.id}>
                              <Link
                                to={`/app/founders/${f.id}`}
                                className="font-medium text-indigo-700 hover:underline"
                              >
                                {f.name}
                              </Link>{' '}
                              <span className="text-slate-500">({f.role})</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">No founder linked</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-600">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 font-mono text-[11px] ${
                          st.dataOrigin === 'user_added'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {st.dataOrigin === 'user_added' ? 'Editable user_added' : 'Curated sourced'}
                      </span>
                      {st.sourceUrls.length > 0 ? (
                        <p className="text-[11px] text-slate-500 truncate max-w-[180px] mt-0.5">
                          {st.sourceUrls[0]}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 mt-0.5">No source URL</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                      {!isDemo && st.dataOrigin === 'user_added' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAddFounderModal(st)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Add founder to startup"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit startup"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Read-only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Startup Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveStartup}
            className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4 my-8"
          >
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {editingStartup ? `Edit ${editingStartup.name}` : 'Add Startup & Founder'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Startup Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Website</label>
                <input
                  type="text"
                  value={formWebsite}
                  onChange={(e) => setFormWebsite(e.target.value)}
                  placeholder="https://example.in"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Industry *</label>
                <input
                  type="text"
                  required
                  value={formIndustry}
                  onChange={(e) => setFormIndustry(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Location *</label>
                <input
                  type="text"
                  required
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stage</label>
                <input
                  type="text"
                  value={formStage}
                  onChange={(e) => setFormStage(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Company Type</label>
                <input
                  type="text"
                  value={formType}
                  onChange={(e) => setFormType(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Technologies (comma-separated)
                </label>
                <input
                  type="text"
                  value={formTechs}
                  onChange={(e) => setFormTechs(e.target.value)}
                  placeholder="TypeScript, React, Node.js, PostgreSQL"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hiring Roles (comma-separated)
                </label>
                <input
                  type="text"
                  value={formRoles}
                  onChange={(e) => setFormRoles(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Source URLs (comma-separated)
              </label>
              <input
                type="text"
                value={formSources}
                onChange={(e) => setFormSources(e.target.value)}
                placeholder="https://company.com/about"
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>

            {!editingStartup ? (
              <div className="border-t border-slate-100 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Founder Name
                  </label>
                  <input
                    type="text"
                    value={formFounderName}
                    onChange={(e) => setFormFounderName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Founder Role
                  </label>
                  <input
                    type="text"
                    value={formFounderRole}
                    onChange={(e) => setFormFounderRole(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Public Email (optional)
                  </label>
                  <input
                    type="email"
                    value={formFounderEmail}
                    onChange={(e) => setFormFounderEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Record'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* CSV Import Modal */}
      {csvModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Import Startups &amp; Founders from CSV
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Use the column structure from <span className="font-mono">data/startups.csv</span>{' '}
              (pipe-delimited lists for <span className="font-mono">technologies</span> and{' '}
              <span className="font-mono">sourceUrls</span>).
            </p>

            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileUpload}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700"
            />

            <textarea
              rows={8}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="name,website,description,industry,location,startupStage,companyType,technologies,hiringRoles,sourceUrls,dataOrigin,founderName,founderRole..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
            />

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || !csvText.trim()}
                onClick={handleImportCsv}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {importing ? 'Importing...' : 'Import CSV Rows'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Add Founder to Existing Startup Modal */}
      {addFounderStartup ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveNewFounder}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Add Founder to {addFounderStartup.name}
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Founder Name *
              </label>
              <input
                type="text"
                required
                value={newFounderName}
                onChange={(e) => setNewFounderName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <input
                type="text"
                value={newFounderRole}
                onChange={(e) => setNewFounderRole(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Public LinkedIn URL (optional)
              </label>
              <input
                type="url"
                value={newFounderLinkedin}
                onChange={(e) => setNewFounderLinkedin(e.target.value)}
                placeholder="https://www.linkedin.com/in/..."
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Public Email (optional)
                </label>
                <input
                  type="email"
                  value={newFounderEmail}
                  onChange={(e) => setNewFounderEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Source URL
                </label>
                <input
                  type="text"
                  value={newFounderEmailSource}
                  onChange={(e) => setNewFounderEmailSource(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAddFounderStartup(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingFounder}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingFounder ? 'Saving...' : 'Add Founder'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AppShell>
  );
}
