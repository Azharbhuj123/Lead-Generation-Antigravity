import { useState } from 'react';
import Badge from '../Badge';
import AiResponseBox from '../AiResponseBox';
import { TEMPLATES } from '../../data/constants';
import { useApp } from '../../context/AppContext';
import {
  formatTimestamp,
  getStatusBadgeClass,
} from '../../utils/helpers';

export default function OutreachPanel() {
  const { state, addOutreach, removeOutreach, askClaude } = useApp();
  const [writer, setWriter] = useState({ name: '', pain: '', channel: 'Cold email' });
  const [log, setLog] = useState({
    name: '',
    channel: 'Email',
    status: 'Sent',
    note: '',
  });
  const [expandedTmpl, setExpandedTmpl] = useState({});
  const [ai, setAi] = useState({ loading: false, content: '', active: false });

  const aiWriteOutreach = async () => {
    if (!writer.name.trim() || !writer.pain.trim()) {
      alert('Fill in the prospect details first');
      return;
    }
    setAi({ loading: true, content: '', active: true });
    const { name, pain, channel } = writer;
    const prompt = `You are a B2B health tech growth expert. Write a ${channel} message for this prospect.

Prospect: ${name}
Their situation / pain: ${pain}
Channel: ${channel}
My business: A health tech growth consultancy helping clinics, health startups, and wellness businesses in Pakistan grow faster.

Rules: Be specific, not generic. Show you understand their world. Include a clear, low-friction CTA. Keep it short (max 120 words for DMs, 200 for emails). Sound like a smart founder, not a salesperson.

${channel === 'Cold email' ? 'Include a compelling subject line.' : ''}`;

    try {
      const text = await askClaude(prompt);
      setAi({ loading: false, content: text, active: true });
    } catch (e) {
      setAi({ loading: false, content: e.message || 'API error.', active: true });
    }
  };

  const handleLog = () => {
    if (!log.name.trim()) return;
    addOutreach(log);
    setLog({ name: '', channel: 'Email', status: 'Sent', note: '' });
  };

  return (
    <>
      <div className="topbar">
        <div>
          <div className="page-title">Outreach Engine</div>
          <div className="page-sub">AI-crafted messages + activity log</div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ai" onClick={aiWriteOutreach}>
            ✍️ AI Write Message
          </button>
        </div>
      </div>
      <div className="content">
        <div className="card">
          <div className="card-title">AI MESSAGE WRITER</div>
          <div className="form-row">
            <div className="form-field-wide">
              <span className="label">Prospect name / company</span>
              <input
                className="input"
                placeholder="e.g. Dr. Hassan, TeleClinic PK"
                value={writer.name}
                onChange={(e) =>
                  setWriter((w) => ({ ...w, name: e.target.value }))
                }
              />
            </div>
            <div className="form-field-wide">
              <span className="label">Their role / pain point</span>
              <input
                className="input"
                placeholder="e.g. clinic owner losing patients to competitors"
                value={writer.pain}
                onChange={(e) =>
                  setWriter((w) => ({ ...w, pain: e.target.value }))
                }
              />
            </div>
            <div className="form-field">
              <span className="label">Channel</span>
              <select
                className="input"
                value={writer.channel}
                onChange={(e) =>
                  setWriter((w) => ({ ...w, channel: e.target.value }))
                }
              >
                <option>Cold email</option>
                <option>LinkedIn DM</option>
                <option>WhatsApp</option>
                <option>Follow-up email</option>
                <option>Demo invite</option>
              </select>
            </div>
          </div>
          <div className="flex-gap mt-8">
            <button type="button" className="btn btn-ai" onClick={aiWriteOutreach}>
              ⚡ Generate message
            </button>
          </div>
          <AiResponseBox
            label="✍️ AI-GENERATED MESSAGE"
            content={ai.content}
            loading={ai.loading}
            active={ai.active}
          />
        </div>

        <div className="card">
          <div className="card-title">LOG OUTREACH</div>
          <div className="form-row">
            <div className="form-field-wide">
              <span className="label">Contact</span>
              <input
                className="input"
                placeholder="Name"
                value={log.name}
                onChange={(e) => setLog((l) => ({ ...l, name: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <span className="label">Channel</span>
              <select
                className="input"
                value={log.channel}
                onChange={(e) =>
                  setLog((l) => ({ ...l, channel: e.target.value }))
                }
              >
                <option>Email</option>
                <option>LinkedIn DM</option>
                <option>WhatsApp</option>
                <option>Phone</option>
                <option>Referral</option>
              </select>
            </div>
            <div className="form-field">
              <span className="label">Status</span>
              <select
                className="input"
                value={log.status}
                onChange={(e) =>
                  setLog((l) => ({ ...l, status: e.target.value }))
                }
              >
                <option>Sent</option>
                <option>Replied</option>
                <option>Meeting booked</option>
                <option>No response</option>
              </select>
            </div>
            <div className="form-field-wide">
              <span className="label">Note</span>
              <input
                className="input"
                placeholder="Quick note..."
                value={log.note}
                onChange={(e) => setLog((l) => ({ ...l, note: e.target.value }))}
              />
            </div>
            <div className="form-field-end">
              <button type="button" className="btn btn-accent" onClick={handleLog}>
                Log
              </button>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            OUTREACH LOG <span>{state.outreach.length} messages</span>
          </div>
          {[...state.outreach].reverse().map((o) => (
            <div key={o.id} className="list-row">
              <div className="list-main">
                <div className="list-title">{o.name}</div>
                <div className="list-sub">
                  {o.channel}
                  {o.note ? ` · ${o.note}` : ''}
                </div>
              </div>
              <Badge variant={getStatusBadgeClass(o.status).replace('badge-', '')}>
                {o.status}
              </Badge>
              <span className="text-sm text-muted mono">
                {formatTimestamp(o.ts)}
              </span>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => removeOutreach(o.id)}
              >
                ✕
              </button>
            </div>
          ))}
          {!state.outreach.length && (
            <div className="empty">No outreach logged yet</div>
          )}
        </div>

        <div className="card">
          <div className="card-title">PROVEN TEMPLATES</div>
          {TEMPLATES.map((t, i) => (
            <div key={i} className="tmpl-card">
              <div className="tmpl-head">
                <span className="tmpl-title">{t.title}</span>
                <Badge variant="gray">{t.channel}</Badge>
              </div>
              <div
                className={`tmpl-body ${expandedTmpl[i] ? 'expanded' : ''}`}
                onClick={() =>
                  setExpandedTmpl((e) => ({ ...e, [i]: !e[i] }))
                }
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    setExpandedTmpl((e) => ({ ...e, [i]: !e[i] }));
                  }
                }}
                role="button"
                tabIndex={0}
              >
                {t.body}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
