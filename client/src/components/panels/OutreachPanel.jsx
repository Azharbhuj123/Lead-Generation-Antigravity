import { useMemo, useState } from 'react';
import Badge from '../Badge';
import ConfirmDialog from '../leads/ConfirmDialog';
import AlertBanner from '../ui/AlertBanner';
import CustomSelect from '../ui/CustomSelect';
import CustomTextarea from '../ui/CustomTextarea';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import IconButton from '../ui/IconButton';
import PageHeader from '../ui/PageHeader';
import { OutreachPageSkeleton } from '../ui/PageSkeleton';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import {
  formatTimestamp,
  getStatusBadgeClass,
} from '../../utils/helpers';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';

const OUTREACH_META = TAB_PAGE_META.outreach;

const OUTREACH_DAILY_TARGET = 10;

const WRITER_CHANNELS = [
  { value: 'Cold email', label: 'Cold email' },
  { value: 'LinkedIn DM', label: 'LinkedIn DM' },
  { value: 'WhatsApp', label: 'WhatsApp' },
  { value: 'Follow-up email', label: 'Follow-up email' },
  { value: 'Demo invite', label: 'Demo invite' },
];

const LOG_CHANNELS = [
  { value: 'Email', label: 'Email' },
  { value: 'LinkedIn DM', label: 'LinkedIn DM' },
  { value: 'WhatsApp', label: 'WhatsApp' },
  { value: 'Phone', label: 'Phone' },
  { value: 'Referral', label: 'Referral' },
];

const LOG_STATUSES = [
  { value: 'Sent', label: 'Sent' },
  { value: 'Replied', label: 'Replied' },
  { value: 'Meeting booked', label: 'Meeting booked' },
  { value: 'No response', label: 'No response' },
];

const LOG_FILTER_OPTIONS = [
  { value: 'All', label: 'All statuses' },
  ...LOG_STATUSES,
];

function channelIcon(channel) {
  const c = channel.toLowerCase();
  if (c.includes('linkedin')) return 'users';
  if (c.includes('whatsapp')) return 'send';
  if (c.includes('phone')) return 'phone';
  return 'mail';
}

function statusToneClass(status) {
  return getStatusBadgeClass(status).replace('badge-', '');
}

function LogStatusSelect({ value, onChange, disabled }) {
  const tone = statusToneClass(value);
  return (
    <CustomSelect
      size="sm"
      className={`outreach-log-status-select outreach-status-${tone}`}
      label="Status"
      value={value}
      onChange={onChange}
      options={LOG_STATUSES}
      disabled={disabled}
    />
  );
}

function OutreachCardHeader({ icon, title, hint, action }) {
  return (
    <div className="outreach-card-head">
      <div className="outreach-card-head-main">
        {icon && (
          <span className="outreach-card-icon" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
        )}
        <div>
          <h2 className="outreach-card-title">{title}</h2>
          {hint && <p className="outreach-card-hint">{hint}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export default function OutreachPanel() {
  const {
    state,
    stats,
    addOutreach,
    removeOutreach,
    patchOutreach,
    addTemplate,
    removeTemplate,
    runAi,
    leadsLoading,
  } = useApp();

  const [writer, setWriter] = useState({
    name: '',
    pain: '',
    channel: 'Cold email',
  });
  const [leadPick, setLeadPick] = useState('');
  const [log, setLog] = useState({
    name: '',
    channel: 'Email',
    status: 'Sent',
    note: '',
  });
  const [logFilter, setLogFilter] = useState('All');
  const [expandedTmpl, setExpandedTmpl] = useState({});
  const [aiLoading, setAiLoading] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [statusSavingId, setStatusSavingId] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [toast, setToast] = useState(null);
  const [formError, setFormError] = useState(null);
  const [newTemplate, setNewTemplate] = useState({
    title: '',
    channel: 'Email',
    body: '',
  });

  const templates = state.templates ?? [];

  const leadOptions = useMemo(
    () => [
      { value: '', label: 'Pick from pipeline (optional)' },
      ...state.leads
        .filter((l) => (l.review_status || 'approved') === 'approved')
        .map((l) => ({
        value: String(l.id),
        label: `${l.name}${l.company ? ` · ${l.company}` : ''}`,
      })),
    ],
    [state.leads]
  );

  const outreachStats = useMemo(() => {
    const sent = state.outreach.length;
    const replies = state.outreach.filter((o) =>
      ['Replied', 'Meeting booked'].includes(o.status)
    ).length;
    const remaining = Math.max(0, OUTREACH_DAILY_TARGET - sent);
    const progress = Math.min(
      100,
      Math.round((sent / OUTREACH_DAILY_TARGET) * 100)
    );
    return { sent, replies, remaining, progress };
  }, [state.outreach]);

  const filteredLog = useMemo(() => {
    const list = [...state.outreach].reverse();
    if (logFilter === 'All') return list;
    return list.filter((o) => o.status === logFilter);
  }, [state.outreach, logFilter]);

  const showToast = (type, title, message) => {
    setToast({ type, title, message });
  };

  const applyLeadPick = (leadId) => {
    setLeadPick(leadId);
    if (!leadId) return;
    const lead = state.leads.find((l) => String(l.id) === leadId);
    if (!lead) return;
    setWriter((w) => ({
      ...w,
      name: lead.company ? `${lead.name}, ${lead.company}` : lead.name,
      pain: lead.notes || w.pain || '',
    }));
  };

  const aiWriteOutreach = async () => {
    setFormError(null);
    if (!writer.name.trim() || !writer.pain.trim()) {
      setFormError('Add a prospect name and pain point before generating.');
      return;
    }
    setAiLoading(true);
    const { name, pain, channel } = writer;
    try {
      await runAi('outreach_message', { name, pain, channel });
      showToast('success', 'Message ready', 'Copy from the modal or log your send below.');
    } catch (e) {
      showToast('error', 'Generation failed', e.message || 'Check backend AI config.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleLog = async () => {
    if (!log.name.trim()) {
      setFormError('Enter a contact name to log outreach.');
      return;
    }
    setFormError(null);
    await addOutreach(log);
    setLog({ name: '', channel: 'Email', status: 'Sent', note: '' });
    showToast('success', 'Logged', `Outreach to ${log.name} saved.`);
  };

  const useTemplateInWriter = (tmpl) => {
    setWriter((w) => ({
      ...w,
      channel:
        tmpl.channel === 'LinkedIn'
          ? 'LinkedIn DM'
          : tmpl.channel === 'Email'
            ? 'Cold email'
            : w.channel,
      pain: `Using template: ${tmpl.title}. Customize placeholders before sending.`,
    }));
    showToast('info', 'Template loaded', 'Fill in prospect details, then generate or edit.');
  };

  const copyTemplate = async (body) => {
    try {
      await navigator.clipboard.writeText(body);
      showToast('success', 'Copied', 'Template copied to clipboard.');
    } catch {
      showToast('error', 'Copy failed', 'Could not access clipboard.');
    }
  };

  const canGenerate = writer.name.trim() && writer.pain.trim() && !aiLoading;

  return (
    <>
      <PageHeader
        className="outreach-topbar"
        title={TAB_PAGE_TITLES.outreach}
        subtitle={OUTREACH_META.subtitle}
        icon={OUTREACH_META.icon}
        eyebrow={OUTREACH_META.eyebrow}
        actions={
          <button
            type="button"
            className="btn btn-ai"
            onClick={aiWriteOutreach}
            disabled={!canGenerate}
          >
            {aiLoading ? (
              <Spinner size="sm" />
            ) : (
              <Icon name="sparkles" size={16} />
            )}
            {aiLoading ? 'Writing…' : 'Generate message'}
          </button>
        }
      />

      <div className="content outreach-content">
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
          <OutreachPageSkeleton />
        ) : (
          <>
        <section className="outreach-stats" aria-label="Outreach metrics">
          <div className="outreach-stat">
            <span className="outreach-stat-icon" aria-hidden="true">
              <Icon name="send" size={18} />
            </span>
            <div>
              <span className="outreach-stat-label">Messages logged</span>
              <span className="outreach-stat-value">{outreachStats.sent}</span>
            </div>
          </div>
          <div className="outreach-stat">
            <span className="outreach-stat-icon outreach-stat-icon--green" aria-hidden="true">
              <Icon name="circle-check" size={18} />
            </span>
            <div>
              <span className="outreach-stat-label">Replies</span>
              <span className="outreach-stat-value">{outreachStats.replies}</span>
            </div>
          </div>
          <div className="outreach-stat">
            <span className="outreach-stat-icon outreach-stat-icon--blue" aria-hidden="true">
              <Icon name="activity" size={18} />
            </span>
            <div>
              <span className="outreach-stat-label">Reply rate</span>
              <span className="outreach-stat-value">{stats.replyRate}%</span>
            </div>
          </div>
          <div className="outreach-stat outreach-stat--wide">
            <div className="outreach-stat-progress-head">
              <span className="outreach-stat-label">Daily target</span>
              <span className="outreach-stat-meta">
                {outreachStats.remaining} left · goal {OUTREACH_DAILY_TARGET}
              </span>
            </div>
            <div className="prog-wrap">
              <div
                className="prog-fill"
                style={{
                  width: `${outreachStats.progress}%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
          </div>
        </section>

        <div className="outreach-grid-2">
          <section className="card outreach-card">
            <OutreachCardHeader
              icon="sparkles"
              title="AI message writer"
              hint="Personalized copy for your prospect and channel"
            />
            <div className="outreach-form-stack">
              {state.leads.length > 0 && (
                <CustomSelect
                  label="From pipeline"
                  value={leadPick}
                  onChange={applyLeadPick}
                  options={leadOptions}
                />
              )}
              <label className="outreach-field">
                <span className="label">Prospect name / company</span>
                <input
                  className="input"
                  placeholder="e.g. Dr. Hassan, TeleClinic PK"
                  value={writer.name}
                  onChange={(e) =>
                    setWriter((w) => ({ ...w, name: e.target.value }))
                  }
                />
              </label>
              <CustomTextarea
                className="outreach-field"
                label="Their role / pain point"
                rows={3}
                placeholder="What problem are they facing? Why reach out now?"
                value={writer.pain}
                onChange={(pain) => setWriter((w) => ({ ...w, pain }))}
              />
              <CustomSelect
                label="Channel"
                value={writer.channel}
                onChange={(v) => setWriter((w) => ({ ...w, channel: v }))}
                options={WRITER_CHANNELS}
              />
              <div className="outreach-form-actions">
                <button
                  type="button"
                  className="btn btn-ai"
                  onClick={aiWriteOutreach}
                  disabled={!canGenerate}
                >
                  {aiLoading ? (
                    <Spinner size="sm" />
                  ) : (
                    <Icon name="sparkles" size={16} />
                  )}
                  {aiLoading ? 'Generating…' : 'Generate message'}
                </button>
              </div>
            </div>

            <div className="outreach-ai-placeholder">
              <Icon name="sparkles" size={20} />
              <p>
                Fill in prospect details, then generate a tailored message. The
                result opens in a modal with copy support.
              </p>
            </div>
          </section>

          <section className="card outreach-card">
            <OutreachCardHeader
              icon="circle-check"
              title="Log outreach"
              hint="Record what you sent so reply rate stays accurate"
            />
            <div className="outreach-form-stack">
              <label className="outreach-field">
                <span className="label">Contact name</span>
                <input
                  className="input"
                  placeholder="Who did you reach out to?"
                  value={log.name}
                  onChange={(e) => setLog((l) => ({ ...l, name: e.target.value }))}
                />
              </label>
              <div className="outreach-form-row-2">
                <CustomSelect
                  label="Channel"
                  value={log.channel}
                  onChange={(v) => setLog((l) => ({ ...l, channel: v }))}
                  options={LOG_CHANNELS}
                />
                <CustomSelect
                  label="Status"
                  value={log.status}
                  onChange={(v) => setLog((l) => ({ ...l, status: v }))}
                  options={LOG_STATUSES}
                />
              </div>
              <label className="outreach-field">
                <span className="label">Note (optional)</span>
                <input
                  className="input"
                  placeholder="Subject line, hook, or follow-up date…"
                  value={log.note}
                  onChange={(e) => setLog((l) => ({ ...l, note: e.target.value }))}
                />
              </label>
              <button
                type="button"
                className="btn btn-accent outreach-log-btn"
                onClick={handleLog}
              >
                <Icon name="plus" size={16} />
                Log message
              </button>
            </div>
          </section>
        </div>

        <section className="card outreach-card">
          <OutreachCardHeader
            icon="inbox"
            title="Outreach log"
            hint={`${state.outreach.length} total · ${filteredLog.length} shown`}
            action={
              state.outreach.length > 0 ? (
                <div className="outreach-log-filter">
                  <CustomSelect
                    size="sm"
                    className="outreach-log-filter-select"
                    value={logFilter}
                    onChange={setLogFilter}
                    options={LOG_FILTER_OPTIONS}
                  />
                </div>
              ) : null
            }
          />
          {statusError && (
            <AlertBanner
              type="error"
              message={statusError}
              onDismiss={() => setStatusError('')}
            />
          )}
          {filteredLog.length ? (
            <ul className="outreach-log-list">
              {filteredLog.map((o) => (
                <li key={o.id} className="outreach-log-item">
                  <div className="outreach-log-row">
                    <span className="outreach-log-channel" aria-hidden="true">
                      <Icon name={channelIcon(o.channel)} size={16} />
                    </span>
                    <div className="outreach-log-body">
                      <div className="outreach-log-title">{o.name}</div>
                      <div className="outreach-log-meta">
                        <span className="outreach-log-channel-label">{o.channel}</span>
                        {o.note ? (
                          <>
                            <span className="outreach-log-sep">·</span>
                            <span className="outreach-log-note">{o.note}</span>
                          </>
                        ) : null}
                      </div>
                      <time className="outreach-log-time" dateTime={new Date(o.ts).toISOString()}>
                        {formatTimestamp(o.ts)}
                      </time>
                    </div>
                    <div className="outreach-log-row-actions">
                      <IconButton
                        icon="trash"
                        label={`Remove outreach to ${o.name}`}
                        variant="btn-danger"
                        onClick={() => setDeleteId(o.id)}
                      />
                    </div>
                  </div>
                  <div className="outreach-log-status-row">
                    <LogStatusSelect
                      value={o.status || 'Sent'}
                      disabled={statusSavingId === o.id}
                      onChange={async (v) => {
                        if (v === o.status) return;
                        setStatusError('');
                        setStatusSavingId(o.id);
                        try {
                          await patchOutreach(o.id, { status: v });
                        } catch (err) {
                          setStatusError(
                            err.message || 'Could not update outreach status'
                          );
                        } finally {
                          setStatusSavingId(null);
                        }
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              iconName="send"
              title={
                state.outreach.length
                  ? 'No messages match this filter'
                  : 'No outreach logged yet'
              }
              description={
                state.outreach.length
                  ? 'Try a different status filter or log a new message.'
                  : 'Log your first send to track reply rate and daily progress.'
              }
            />
          )}
        </section>

        <section className="card outreach-card">
          <OutreachCardHeader
            icon="mail"
            title="Proven templates"
            hint="Workspace templates · copy or load into the writer"
          />
          <div className="outreach-tmpl-grid">
            {templates.map((t) => {
              const expanded = !!expandedTmpl[t.id];
              return (
                <article key={t.id} className="outreach-tmpl">
                  <div className="outreach-tmpl-head">
                    <h3 className="outreach-tmpl-title">{t.title}</h3>
                    <Badge variant="gray">{t.channel}</Badge>
                    {t.is_system && <Badge variant="blue">System</Badge>}
                  </div>
                  <button
                    type="button"
                    className={`outreach-tmpl-preview ${expanded ? 'expanded' : ''}`}
                    onClick={() =>
                      setExpandedTmpl((e) => ({ ...e, [t.id]: !e[t.id] }))
                    }
                    aria-expanded={expanded}
                  >
                    {t.body}
                  </button>
                  <div className="outreach-tmpl-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => copyTemplate(t.body)}
                    >
                      <Icon name="copy" size={14} />
                      Copy
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ai"
                      onClick={() => useTemplateInWriter(t)}
                    >
                      <Icon name="sparkles" size={14} />
                      Use in writer
                    </button>
                    {!t.is_system && (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => removeTemplate(t.id)}
                      >
                        <Icon name="trash" size={14} />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          <div className="outreach-new-tmpl mt-8">
            <h3 className="outreach-card-title">Save custom template</h3>
            <div className="outreach-form-row-2">
              <label className="outreach-field">
                <span className="label">Title</span>
                <input
                  className="input"
                  value={newTemplate.title}
                  onChange={(e) =>
                    setNewTemplate((t) => ({ ...t, title: e.target.value }))
                  }
                />
              </label>
              <CustomSelect
                label="Channel"
                value={newTemplate.channel}
                onChange={(v) => setNewTemplate((t) => ({ ...t, channel: v }))}
                options={LOG_CHANNELS}
              />
            </div>
            <CustomTextarea
              label="Body"
              rows={4}
              value={newTemplate.body}
              onChange={(v) => setNewTemplate((t) => ({ ...t, body: v }))}
            />
            <button
              type="button"
              className="btn btn-accent mt-8"
              onClick={async () => {
                if (!newTemplate.title.trim() || !newTemplate.body.trim()) {
                  showToast('error', 'Missing fields', 'Title and body required.');
                  return;
                }
                await addTemplate(newTemplate);
                setNewTemplate({ title: '', channel: 'Email', body: '' });
                showToast('success', 'Saved', 'Template added to your workspace.');
              }}
            >
              Save template
            </button>
          </div>
        </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteId != null}
        title="Remove outreach entry?"
        message="This will delete the log entry from your outreach history."
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (deleteId != null) removeOutreach(deleteId);
          setDeleteId(null);
          showToast('success', 'Removed', 'Outreach entry deleted.');
        }}
        onCancel={() => setDeleteId(null)}
      />
    </>
  );
}
