import { useState } from 'react';
import AiResponseBox from '../AiResponseBox';
import SprintWeekList from '../SprintWeekList';
import { useApp } from '../../context/AppContext';
import { formatTimestamp, formatTodayDate, formatValue } from '../../utils/helpers';

export default function DashboardPanel() {
  const {
    state,
    stats,
    pipelineStages,
    recentActivity,
    todayActions,
    buildPlan,
    askClaude,
  } = useApp();

  const [brief, setBrief] = useState({ loading: false, content: '', active: false });

  const aiDailyBrief = async () => {
    setBrief({ loading: true, content: '', active: true });
    const { leads, outreach } = state;
    const prompt = `You are a senior growth advisor for a health tech business in Pakistan. Based on this data, give a sharp, actionable daily brief in 4-5 sentences. Be direct and specific.

Data:
- Total leads: ${leads.length}
- Outreach sent: ${outreach.length}, replies: ${stats.replies}, reply rate: ${stats.replyRate}%
- Pipeline value: $${leads.reduce((a, l) => a + (Number(l.value) || 0), 0).toLocaleString()}
- Today's date: ${new Date().toDateString()}

Give: 1) What's the biggest opportunity right now, 2) The #1 action to take today, 3) One warning or risk to watch.`;

    try {
      const text = await askClaude(prompt);
      setBrief({ loading: false, content: text, active: true });
    } catch (e) {
      setBrief({
        loading: false,
        content: e.message || 'API error. Configure your Anthropic API key.',
        active: true,
      });
    }
  };

  return (
    <>
      <div className="topbar">
        <div>
          <div className="page-title">Command Center</div>
          <div className="page-sub">{formatTodayDate()}</div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ai" onClick={aiDailyBrief}>
            ⚡ AI Daily Brief
          </button>
        </div>
      </div>
      <div className="content">
        <div className="grid-4 section-gap">
          <div className="metric-card">
            <div className="metric-label">TOTAL LEADS</div>
            <div className="metric-val accent">{state.leads.length}</div>
            <div className="metric-sub">in pipeline</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">OUTREACH SENT</div>
            <div className="metric-val blue">{state.outreach.length}</div>
            <div className="metric-sub">messages logged</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">REPLY RATE</div>
            <div className="metric-val">{stats.replyRate}%</div>
            <div className="metric-sub">{stats.replies} replies</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">PIPELINE VALUE</div>
            <div className="metric-val accent">
              ${stats.pipeVal.toLocaleString()}
            </div>
            <div className="metric-sub">est. total</div>
          </div>
        </div>

        <AiResponseBox
          label="⚡ AI DAILY BRIEF"
          content={brief.content}
          loading={brief.loading}
          active={brief.active}
        />

        <div className="grid-2 section-gap">
          <div className="card">
            <div className="card-title">PIPELINE STAGES</div>
            <div className="stage-row">
              {pipelineStages.map(({ stage, count, value }) => (
                <div key={stage} className="stage-box">
                  <div className="stage-num">{count}</div>
                  <div className="stage-name">{stage}</div>
                  {value > 0 && (
                    <div className="stage-val">{formatValue(value)}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="card-title">TODAY&apos;S PRIORITIES</div>
            <div className="list-row">
              <div className="act-dot act-amber" />
              <div className="list-main">
                <div className="list-title">
                  Send {todayActions.remaining} outreach messages today
                </div>
                <div className="list-sub">Daily target: 10 messages</div>
              </div>
            </div>
            {todayActions.followUps.map((f) => (
              <div key={f.id} className="list-row">
                <div className="act-dot act-blue" />
                <div className="list-main">
                  <div className="list-title">Follow up: {f.name}</div>
                  <div className="list-sub">3-day follow-up window open</div>
                </div>
              </div>
            ))}
            <div className="list-row">
              <div className="act-dot act-green" />
              <div className="list-main">
                <div className="list-title">Publish 1 content piece</div>
                <div className="list-sub">Consistency = inbound</div>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            30-DAY SPRINT <span>WEEK PROGRESS</span>
          </div>
          <SprintWeekList items={buildPlan} />
        </div>

        <div className="card">
          <div className="card-title">RECENT ACTIVITY</div>
          {recentActivity.length ? (
            recentActivity.map((a, i) => (
              <div key={i} className="list-row">
                <div className={`act-dot ${a.dot}`} />
                <div className="list-main">
                  <div className="list-title">{a.text}</div>
                  <div className="list-sub">{formatTimestamp(a.ts)}</div>
                </div>
              </div>
            ))
          ) : (
            <div className="empty">No activity yet — add your first lead</div>
          )}
        </div>
      </div>
    </>
  );
}
