import { useEffect, useMemo, useState } from 'react';
import AiResponseBox from '../AiResponseBox';
import SprintWeekList from '../SprintWeekList';
import AlertBanner from '../ui/AlertBanner';
import CustomSelect from '../ui/CustomSelect';
import CustomTextarea from '../ui/CustomTextarea';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import PageHeader from '../ui/PageHeader';
import { TrackerPageSkeleton } from '../ui/PageSkeleton';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';

const TRACKER_META = TAB_PAGE_META.tracker;
import { formatNoteDate, kpiBarColor } from '../../utils/helpers';

const KPI_KEYS = [
  'Leads generated',
  'Outreach sent',
  'Replies received',
  'Demos booked',
  'Deals closed',
  'Revenue ($)',
  'Content published',
];

const KPI_OPTIONS = KPI_KEYS.map((k) => ({ value: k, label: k }));

function kpiIcon(key) {
  const map = {
    'Leads generated': 'users',
    'Outreach sent': 'send',
    'Replies received': 'inbox',
    'Demos booked': 'target',
    'Deals closed': 'circle-check',
    'Revenue ($)': 'dollar-sign',
    'Content published': 'sparkles',
  };
  return map[key] || 'bar-chart';
}

function TrackerCardHeader({ icon, title, hint, action }) {
  return (
    <div className="tracker-card-head">
      <div className="tracker-card-head-main">
        {icon && (
          <span className="tracker-card-icon" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
        )}
        <div>
          <h2 className="tracker-card-title">{title}</h2>
          {hint && <p className="tracker-card-hint">{hint}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function KpiProgressCard({ name, actual, target, selected, onSelect }) {
  const pct =
    target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;
  const status =
    pct >= 100 ? 'on-track' : pct >= 50 ? 'progress' : target > 0 ? 'behind' : 'unset';

  return (
    <button
      type="button"
      className={`tracker-kpi-card tracker-kpi-card--${status} ${selected ? 'is-selected' : ''}`}
      onClick={() => onSelect(name)}
      aria-pressed={selected}
    >
      <span className="tracker-kpi-card-icon" aria-hidden="true">
        <Icon name={kpiIcon(name)} size={16} />
      </span>
      <div className="tracker-kpi-card-body">
        <span className="tracker-kpi-card-name">{name}</span>
        <span className="tracker-kpi-card-nums">
          <strong>{actual}</strong>
          <span className="tracker-kpi-card-sep">/</span>
          {target || '—'}
          {target > 0 && (
            <span className="tracker-kpi-card-pct">{pct}%</span>
          )}
        </span>
        <div className="prog-wrap">
          <div
            className="prog-fill"
            style={{
              width: `${pct}%`,
              background: kpiBarColor(pct),
            }}
          />
        </div>
      </div>
    </button>
  );
}

export default function TrackerPanel() {
  const {
    state,
    stats,
    hotLeadCount,
    buildPlan,
    updateKpi,
    saveWeeklyNote,
    askClaude,
    leadsLoading,
  } = useApp();

  const [kpiSel, setKpiSel] = useState('Leads generated');
  const [kpiTarget, setKpiTarget] = useState('');
  const [kpiActual, setKpiActual] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [ai, setAi] = useState({ loading: false, content: '', active: false });
  const [toast, setToast] = useState(null);
  const [formError, setFormError] = useState(null);

  const recentNotes = useMemo(
    () => [...state.weeklyNotes].slice(-3).reverse(),
    [state.weeklyNotes]
  );

  const trackerStats = useMemo(() => {
    const entries = Object.entries(state.kpis);
    const withTarget = entries.filter(([, v]) => v.target > 0);
    const onTrack = withTarget.filter(
      ([, v]) => v.actual >= v.target
    ).length;
    const avgPct =
      withTarget.length > 0
        ? Math.round(
            withTarget.reduce((sum, [, v]) => {
              const pct = Math.min(100, (v.actual / v.target) * 100);
              return sum + pct;
            }, 0) / withTarget.length
          )
        : 0;
    const sprintWeek = buildPlan.find((w) => w.prog < 100) || buildPlan[0];
    return {
      onTrack,
      totalKpis: withTarget.length,
      avgPct,
      notes: state.weeklyNotes.length,
      sprintFocus: sprintWeek?.title || 'Sprint',
      sprintProg: sprintWeek?.prog ?? 0,
    };
  }, [state.kpis, state.weeklyNotes.length, buildPlan]);

  useEffect(() => {
    const k = state.kpis[kpiSel];
    if (k) {
      setKpiTarget(k.target ? String(k.target) : '');
      setKpiActual(k.actual !== undefined && k.actual !== null ? String(k.actual) : '');
    }
  }, [kpiSel, state.kpis]);

  const showToast = (type, title, message) => {
    setToast({ type, title, message });
  };

  const handleUpdateKpi = () => {
    setFormError(null);
    if (kpiTarget === '' && kpiActual === '') {
      setFormError('Enter a target and/or actual value to update.');
      return;
    }
    updateKpi(kpiSel, kpiTarget, kpiActual);
    showToast('success', 'KPI updated', `${kpiSel} saved.`);
  };

  const handleSaveNote = () => {
    if (!noteInput.trim()) {
      setFormError('Write a short reflection before saving.');
      return;
    }
    setFormError(null);
    saveWeeklyNote(noteInput.trim());
    setNoteInput('');
    showToast('success', 'Note saved', 'Added to your weekly reflection log.');
  };

  const aiWeeklyAnalysis = async () => {
    setFormError(null);
    const note =
      noteInput.trim() || state.weeklyNotes.slice(-1)[0]?.text || '';
    const kpiSummary = Object.entries(state.kpis)
      .map(([k, v]) => `${k}: ${v.actual}/${v.target}`)
      .join(', ');

    setAi({ loading: true, content: '', active: true });
    const prompt = `You are a growth coach for a health tech founder. Analyse this week's performance and give a sharp, actionable coaching note.

KPIs this week: ${kpiSummary}
Leads in pipeline: ${state.leads.length} (${hotLeadCount} hot)
Outreach sent: ${state.outreach.length}, reply rate: ${stats.replyRate}%
Founder's reflection: ${note || 'Not provided'}

Give:
1. What's working (be specific, 2 sentences)
2. The single biggest bottleneck right now
3. The #1 priority for next week (one clear action)
4. A motivating but realistic statement about where they'll be in 30 days if they execute

Be direct, coach-like, and data-driven. Max 200 words.`;

    try {
      const text = await askClaude(prompt);
      setAi({ loading: false, content: text, active: true });
      showToast('success', 'Analysis ready', 'Review your coaching note below.');
    } catch (e) {
      setAi({
        loading: false,
        content: e.message || 'API error.',
        active: true,
      });
      showToast('error', 'Analysis failed', e.message || 'Check your API key.');
    }
  };

  const copyAnalysis = async () => {
    if (!ai.content) return;
    try {
      await navigator.clipboard.writeText(ai.content);
      showToast('success', 'Copied', 'Weekly analysis copied to clipboard.');
    } catch {
      showToast('error', 'Copy failed', 'Could not access clipboard.');
    }
  };

  return (
    <>
      <PageHeader
        className="tracker-topbar"
        title={TAB_PAGE_TITLES.tracker}
        subtitle={TRACKER_META.subtitle}
        icon={TRACKER_META.icon}
        eyebrow={TRACKER_META.eyebrow}
        actions={
          <button
            type="button"
            className="btn btn-ai"
            onClick={aiWeeklyAnalysis}
            disabled={ai.loading}
          >
            {ai.loading ? (
              <Spinner size="sm" />
            ) : (
              <Icon name="sparkles" size={16} />
            )}
            {ai.loading ? 'Analysing…' : 'AI weekly analysis'}
          </button>
        }
      />

      <div className="content tracker-content">
        {toast && (
          <AlertBanner
            type={toast.type}
            title={toast.title}
            message={toast.message}
            onDismiss={() => setToast(null)}
            autoDismissMs={toast.type === 'error' ? 0 : 4500}
          />
        )}

        {formError && (
          <AlertBanner
            type="warning"
            message={formError}
            onDismiss={() => setFormError(null)}
            autoDismissMs={5000}
          />
        )}

        {leadsLoading ? (
          <TrackerPageSkeleton />
        ) : (
          <>
        <section className="tracker-stats" aria-label="Sprint summary">
          <div className="tracker-stat">
            <span className="tracker-stat-icon" aria-hidden="true">
              <Icon name="target" size={18} />
            </span>
            <div>
              <span className="tracker-stat-label">KPIs on track</span>
              <span className="tracker-stat-value">
                {trackerStats.onTrack}/{trackerStats.totalKpis || KPI_KEYS.length}
              </span>
            </div>
          </div>
          <div className="tracker-stat">
            <span className="tracker-stat-icon tracker-stat-icon--green" aria-hidden="true">
              <Icon name="activity" size={18} />
            </span>
            <div>
              <span className="tracker-stat-label">Avg. progress</span>
              <span className="tracker-stat-value">{trackerStats.avgPct}%</span>
            </div>
          </div>
          <div className="tracker-stat">
            <span className="tracker-stat-icon tracker-stat-icon--blue" aria-hidden="true">
              <Icon name="users" size={18} />
            </span>
            <div>
              <span className="tracker-stat-label">Hot leads</span>
              <span className="tracker-stat-value">{hotLeadCount}</span>
            </div>
          </div>
          <div className="tracker-stat tracker-stat--wide">
            <div className="tracker-stat-progress-head">
              <span className="tracker-stat-label">
                Sprint · {trackerStats.sprintFocus}
              </span>
              <span className="tracker-stat-meta">
                {trackerStats.notes} reflection
                {trackerStats.notes === 1 ? '' : 's'} saved
              </span>
            </div>
            <div className="prog-wrap">
              <div
                className="prog-fill"
                style={{
                  width: `${trackerStats.sprintProg}%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
          </div>
        </section>

        <section className="card tracker-card">
          <TrackerCardHeader
            icon="bar-chart"
            title="30-day KPI dashboard"
            hint="Click a metric to update target or actual"
          />
          <div className="tracker-kpi-grid">
            {KPI_KEYS.map((key) => {
              const v = state.kpis[key] || { target: 0, actual: 0 };
              return (
                <KpiProgressCard
                  key={key}
                  name={key}
                  actual={v.actual}
                  target={v.target}
                  selected={kpiSel === key}
                  onSelect={setKpiSel}
                />
              );
            })}
          </div>

          <div className="tracker-kpi-update">
            <p className="tracker-kpi-update-label">
              Update <strong>{kpiSel}</strong>
            </p>
            <div className="tracker-kpi-update-form">
              <CustomSelect
                label="Metric"
                value={kpiSel}
                onChange={setKpiSel}
                options={KPI_OPTIONS}
              />
              <label className="tracker-field">
                <span className="label">Target</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  placeholder="Goal"
                  value={kpiTarget}
                  onChange={(e) => setKpiTarget(e.target.value)}
                />
              </label>
              <label className="tracker-field">
                <span className="label">Actual</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  placeholder="Current"
                  value={kpiActual}
                  onChange={(e) => setKpiActual(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn btn-accent tracker-save-kpi"
                onClick={handleUpdateKpi}
              >
                <Icon name="check" size={16} />
                Save KPI
              </button>
            </div>
          </div>
        </section>

        <div className="tracker-grid-2">
          <section className="card tracker-card">
            <TrackerCardHeader
              icon="target"
              title="4-week build plan"
              hint="Sprint milestones and focus areas"
            />
            <SprintWeekList items={buildPlan} />
          </section>

          <section className="card tracker-card tracker-reflect-card">
            <TrackerCardHeader
              icon="file-text"
              title="Weekly reflection"
              hint="Capture wins, misses, and next week's priority"
            />

            {recentNotes.length ? (
              <ul className="tracker-notes-list">
                {recentNotes.map((n, i) => (
                  <li key={i} className="tracker-note">
                    <p className="tracker-note-text">{n.text}</p>
                    <time className="tracker-note-date">
                      {formatNoteDate(n.ts)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                iconName="file-text"
                title="No reflections yet"
                description="Save a short weekly note — the AI coach uses it for sharper analysis."
              />
            )}

            <CustomTextarea
              className="tracker-field tracker-note-input"
              label="This week's reflection"
              rows={4}
              placeholder="What worked? What didn't? What's the #1 move for next week?"
              value={noteInput}
              onChange={setNoteInput}
            />
            <div className="tracker-reflect-actions">
              <button
                type="button"
                className="btn btn-accent"
                onClick={handleSaveNote}
              >
                <Icon name="check" size={16} />
                Save note
              </button>
              <button
                type="button"
                className="btn btn-ai"
                onClick={aiWeeklyAnalysis}
                disabled={ai.loading}
              >
                {ai.loading ? (
                  <Spinner size="sm" />
                ) : (
                  <Icon name="sparkles" size={16} />
                )}
                Analyse my week
              </button>
            </div>

            {!ai.active && !ai.loading && (
              <div className="tracker-ai-placeholder">
                <Icon name="sparkles" size={18} />
                <p>
                  Run AI analysis for a coach-style summary: what's working,
                  your bottleneck, and next week's priority.
                </p>
              </div>
            )}
            {(ai.active || ai.loading) && (
              <div className="tracker-ai-output">
                <AiResponseBox
                  label="AI weekly analysis"
                  content={ai.content}
                  loading={ai.loading}
                  active={ai.active || ai.loading}
                />
                {ai.content && !ai.loading && (
                  <button
                    type="button"
                    className="btn btn-sm tracker-copy-btn"
                    onClick={copyAnalysis}
                  >
                    <Icon name="copy" size={14} />
                    Copy analysis
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
          </>
        )}
      </div>
    </>
  );
}
