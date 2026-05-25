import { useState } from 'react';
import AiResponseBox from '../AiResponseBox';
import SprintWeekList from '../SprintWeekList';
import { useApp } from '../../context/AppContext';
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

export default function TrackerPanel() {
  const {
    state,
    stats,
    hotLeadCount,
    buildPlan,
    updateKpi,
    saveWeeklyNote,
    askClaude,
  } = useApp();

  const [kpiSel, setKpiSel] = useState('Leads generated');
  const [kpiTarget, setKpiTarget] = useState('');
  const [kpiActual, setKpiActual] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [ai, setAi] = useState({ loading: false, content: '', active: false });

  const handleUpdateKpi = () => {
    updateKpi(kpiSel, kpiTarget, kpiActual);
    setKpiTarget('');
    setKpiActual('');
  };

  const handleSaveNote = () => {
    if (!noteInput.trim()) return;
    saveWeeklyNote(noteInput.trim());
    setNoteInput('');
  };

  const aiWeeklyAnalysis = async () => {
    setAi({ loading: true, content: '', active: true });
    const note =
      noteInput.trim() ||
      state.weeklyNotes.slice(-1)[0]?.text ||
      '';
    const kpiSummary = Object.entries(state.kpis)
      .map(([k, v]) => `${k}: ${v.actual}/${v.target}`)
      .join(', ');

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
    } catch (e) {
      setAi({ loading: false, content: e.message || 'API error.', active: true });
    }
  };

  return (
    <>
      <div className="topbar">
        <div>
          <div className="page-title">Performance Tracker</div>
          <div className="page-sub">KPIs, sprint plan & weekly review</div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ai" onClick={aiWeeklyAnalysis}>
            📊 AI Weekly Analysis
          </button>
        </div>
      </div>
      <div className="content">
        <div className="card">
          <div className="card-title">30-DAY KPI DASHBOARD</div>
          {Object.entries(state.kpis).map(([k, v]) => {
            const pct =
              v.target > 0
                ? Math.min(100, Math.round((v.actual / v.target) * 100))
                : 0;
            return (
              <div key={k} className="kpi-row">
                <div className="kpi-header">
                  <span className="kpi-name">{k}</span>
                  <span className="kpi-nums">
                    {v.actual} / {v.target}{' '}
                    <span style={{ color: 'var(--text3)' }}>({pct}%)</span>
                  </span>
                </div>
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
            );
          })}
          <div className="divider" />
          <div className="flex-gap" style={{ flexWrap: 'wrap' }}>
            <select
              className="input"
              style={{ flex: 2, minWidth: 160 }}
              value={kpiSel}
              onChange={(e) => setKpiSel(e.target.value)}
            >
              {KPI_KEYS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <input
              className="input"
              placeholder="Target"
              style={{ flex: 1, maxWidth: 90 }}
              value={kpiTarget}
              onChange={(e) => setKpiTarget(e.target.value)}
            />
            <input
              className="input"
              placeholder="Actual"
              style={{ flex: 1, maxWidth: 90 }}
              value={kpiActual}
              onChange={(e) => setKpiActual(e.target.value)}
            />
            <button type="button" className="btn btn-accent" onClick={handleUpdateKpi}>
              Update
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-title">4-WEEK BUILD PLAN</div>
          <SprintWeekList items={buildPlan} />
        </div>

        <div className="card">
          <div className="card-title">WEEKLY REFLECTION</div>
          {state.weeklyNotes
            .slice(-3)
            .reverse()
            .map((n, i) => (
              <div key={i} className="note-card">
                {n.text}
                <div className="note-date">{formatNoteDate(n.ts)}</div>
              </div>
            ))}
          <textarea
            className="input mt-8"
            rows={3}
            placeholder="What worked this week? What didn't? What's the #1 move for next week?"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
          />
          <div className="flex-gap mt-8">
            <button type="button" className="btn btn-accent" onClick={handleSaveNote}>
              Save Note
            </button>
            <button type="button" className="btn btn-ai" onClick={aiWeeklyAnalysis}>
              📊 AI Analyse My Week
            </button>
          </div>
          <AiResponseBox
            label="📊 AI WEEKLY ANALYSIS"
            content={ai.content}
            loading={ai.loading}
            active={ai.active}
          />
        </div>
      </div>
    </>
  );
}
