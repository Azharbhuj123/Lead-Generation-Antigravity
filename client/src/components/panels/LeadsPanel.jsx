import { useState } from 'react';
import Badge from '../Badge';
import AiResponseBox from '../AiResponseBox';
import { useApp } from '../../context/AppContext';
import {
  formatValue,
  getStageBadgeClass,
} from '../../utils/helpers';

const STAGES = [
  'New',
  'Contacted',
  'Interested',
  'Demo',
  'Proposal',
  'Closed Won',
  'Closed Lost',
];

export default function LeadsPanel() {
  const {
    state,
    addLead,
    advanceLead,
    removeLead,
    askClaude,
    leadsLoading,
    leadsError,
    scraperRunning,
    refreshLeads,
    triggerScraper,
  } = useApp();
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState('All');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    role: '',
    stage: 'New',
    value: '',
    notes: '',
  });
  const [ai, setAi] = useState({ loading: false, content: '', active: false });
  const [actionMsg, setActionMsg] = useState('');

  const leads =
    filter === 'All'
      ? state.leads
      : state.leads.filter((l) => l.stage === filter);

  const handleAdd = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    setActionMsg('');
    try {
      await addLead({
        name: form.name.trim(),
        role: form.role || '—',
        stage: form.stage,
        value: form.value || 0,
        notes: form.notes,
      });
      setForm({ name: '', role: '', stage: 'New', value: '', notes: '' });
      setShowForm(false);
    } catch (e) {
      setActionMsg(e.message || 'Failed to save lead');
    } finally {
      setSaving(false);
    }
  };

  const handleAdvance = async (id) => {
    try {
      await advanceLead(id);
    } catch (e) {
      setActionMsg(e.message || 'Failed to update lead');
    }
  };

  const handleRemove = async (id) => {
    try {
      await removeLead(id);
    } catch (e) {
      setActionMsg(e.message || 'Failed to delete lead');
    }
  };

  const handleScrape = async () => {
    setActionMsg('');
    try {
      const result = await triggerScraper();
      setActionMsg(result.message);
    } catch (e) {
      setActionMsg(e.message || 'Failed to start scraper');
    }
  };

  const aiScoreLeads = async () => {
    const active = state.leads.filter(
      (l) => l.stage !== 'Closed Won' && l.stage !== 'Closed Lost'
    );
    if (!active.length) {
      alert('Add some leads first');
      return;
    }
    setAi({ loading: true, content: '', active: true });
    const prompt = `You are a B2B health tech sales advisor. Score and prioritise these leads for a health tech founder in Pakistan. For each lead, give a score 1-10 and one specific action to take.

Leads:
${active.map((l) => `- ${l.name} (${l.role}) | Stage: ${l.stage} | Value: $${l.value} | Platform: ${l.platform || 'manual'} | AI score: ${l.ai_score || 0} | Notes: ${l.notes || 'none'}`).join('\n')}

Format: Lead name | Score X/10 | Next action (1 sentence). Then give a 1-sentence overall recommendation.`;

    try {
      const text = await askClaude(prompt);
      setAi({ loading: false, content: text, active: true });
    } catch (e) {
      setAi({
        loading: false,
        content: e.message || 'API error.',
        active: true,
      });
    }
  };

  return (
    <>
      <div className="topbar">
        <div>
          <div className="page-title">Lead Pipeline</div>
          <div className="page-sub">
            Live from PostgreSQL · {state.leads.length} leads
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn"
            onClick={refreshLeads}
            disabled={leadsLoading}
          >
            ↻ Refresh
          </button>
          <button
            type="button"
            className="btn btn-ai"
            onClick={handleScrape}
            disabled={scraperRunning}
          >
            {scraperRunning ? '⏳ Scraping…' : '🔍 Fetch New Leads'}
          </button>
          <button type="button" className="btn btn-ai" onClick={aiScoreLeads}>
            🧠 AI Score All Leads
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => setShowForm((v) => !v)}
          >
            + Add Lead
          </button>
        </div>
      </div>
      <div className="content">
        {leadsError && (
          <div className="card" style={{ borderColor: 'var(--danger, #e55)' }}>
            <div className="list-sub" style={{ color: 'var(--danger, #e55)' }}>
              {leadsError} — start the API with:{' '}
              <code>uvicorn src.api.app:app --reload --port 8000</code> from the
              backend folder.
            </div>
          </div>
        )}

        {actionMsg && (
          <div className="card">
            <div className="list-sub">{actionMsg}</div>
          </div>
        )}

        {showForm && (
          <div className="card">
            <div className="card-title">NEW LEAD</div>
            <div className="form-row">
              <div className="form-field-wide">
                <span className="label">Name / Company</span>
                <input
                  className="input"
                  placeholder="e.g. Dr. Ahmed Clinic"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </div>
              <div className="form-field-wide">
                <span className="label">Role / ICP</span>
                <input
                  className="input"
                  placeholder="e.g. Private clinic owner"
                  value={form.role}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, role: e.target.value }))
                  }
                />
              </div>
              <div className="form-field">
                <span className="label">Stage</span>
                <select
                  className="input"
                  value={form.stage}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, stage: e.target.value }))
                  }
                >
                  {STAGES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-field">
                <span className="label">Deal Value ($)</span>
                <input
                  className="input"
                  type="number"
                  placeholder="e.g. 3000"
                  value={form.value}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, value: e.target.value }))
                  }
                />
              </div>
              <div className="form-field-wide">
                <span className="label">Notes</span>
                <input
                  className="input"
                  placeholder="Quick note..."
                  value={form.notes}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, notes: e.target.value }))
                  }
                />
              </div>
              <div className="form-field-end">
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={handleAdd}
                  disabled={saving}
                >
                  {saving ? 'Saving…' : 'Add Lead'}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="flex-between" style={{ marginBottom: 14 }}>
            <div className="card-title" style={{ margin: 0 }}>
              ALL LEADS <span>{state.leads.length}</span>
            </div>
            <select
              className="input"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ width: 'auto', fontSize: 12 }}
            >
              <option value="All">All stages</option>
              {STAGES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {leadsLoading ? (
            <div className="empty">Loading leads from database…</div>
          ) : leads.length ? (
            leads.map((l) => (
              <div key={l.id} className="list-row">
                <div className="list-main">
                  <div className="list-title">
                    {l.url ? (
                      <a
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent"
                      >
                        {l.name}
                      </a>
                    ) : (
                      l.name
                    )}
                  </div>
                  <div className="list-sub">
                    {l.role}
                    {l.platform ? ` · ${l.platform}` : ''}
                    {l.ai_score ? ` · AI ${l.ai_score}` : ''}
                    {l.notes ? ` · ${l.notes.slice(0, 80)}` : ''}
                  </div>
                </div>
                <Badge variant={getStageBadgeClass(l.stage).replace('badge-', '')}>
                  {l.stage}
                </Badge>
                <span
                  className="text-accent mono text-sm"
                  style={{ minWidth: 50, textAlign: 'right' }}
                >
                  {formatValue(l.value)}
                </span>
                <div className="list-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleAdvance(l.id)}
                    title="Advance stage"
                  >
                    →
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => handleRemove(l.id)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="empty">
              No leads yet — click &quot;Fetch New Leads&quot; or add one manually
            </div>
          )}
        </div>

        <AiResponseBox
          label="🧠 AI LEAD SCORING"
          content={ai.content}
          loading={ai.loading}
          active={ai.active}
        />
      </div>
    </>
  );
}
