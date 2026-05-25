import CustomSelect from '../ui/CustomSelect';
import CustomTextarea from '../ui/CustomTextarea';
import Spinner from '../ui/Spinner';
import { LEAD_STAGES } from '../../utils/leadForm';

const URGENCY_OPTIONS = [
  { value: 'Normal', label: 'Normal' },
  { value: 'High', label: 'High' },
];

const STAGE_OPTIONS = LEAD_STAGES.map((s) => ({ value: s, label: s }));

function FormSection({ title, children }) {
  return (
    <div className="lead-form-section">
      <h3 className="lead-form-section-title">{title}</h3>
      {children}
    </div>
  );
}

export default function LeadForm({
  title,
  form,
  onChange,
  onSubmit,
  onCancel,
  submitLabel = 'Save',
  saving = false,
  embedded = false,
}) {
  const set = (key) => (e) =>
    onChange((f) => ({ ...f, [key]: e.target.value }));

  const formContent = (
    <>
      {!embedded && title && (
        <div className="lead-form-header">
          <div className="card-title">{title}</div>
          {saving && <Spinner size="sm" label="Saving…" />}
        </div>
      )}

      <fieldset className="lead-form-fieldset" disabled={saving}>
        <FormSection title="Contact">
          <div className="form-row">
            <div className="form-field-wide">
              <span className="label">Name / Company *</span>
              <input
                className="input"
                value={form.name}
                onChange={set('name')}
                placeholder="e.g. Dr. Ahmed Clinic"
                required
              />
            </div>
            <div className="form-field-wide">
              <span className="label">Job title</span>
              <input
                className="input"
                value={form.title}
                onChange={set('title')}
                placeholder="e.g. AI Automation Developer"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-field-wide">
              <span className="label">Role / ICP</span>
              <input
                className="input"
                value={form.role}
                onChange={set('role')}
                placeholder="e.g. Private clinic owner"
              />
            </div>
            <div className="form-field-wide">
              <span className="label">Company</span>
              <input
                className="input"
                value={form.company}
                onChange={set('company')}
                placeholder="Company name"
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Pipeline">
          <div className="form-row">
            <div className="form-field">
              <CustomSelect
                label="Stage"
                value={form.stage}
                onChange={(val) => onChange((f) => ({ ...f, stage: val }))}
                options={STAGE_OPTIONS}
                disabled={saving}
              />
            </div>
            <div className="form-field">
              <span className="label">Deal value ($)</span>
              <input
                className="input"
                type="number"
                min="0"
                value={form.value}
                onChange={set('value')}
                placeholder="3000"
              />
            </div>
            <div className="form-field">
              <span className="label">Platform</span>
              <input
                className="input"
                value={form.platform}
                onChange={set('platform')}
                placeholder="Manual, RemoteOK…"
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Scoring & source">
          <div className="form-row">
            <div className="form-field">
              <span className="label">AI score (0–100)</span>
              <input
                className="input"
                type="number"
                min="0"
                max="100"
                value={form.ai_score}
                onChange={set('ai_score')}
                placeholder="80"
              />
            </div>
            <div className="form-field">
              <span className="label">Category</span>
              <input
                className="input"
                value={form.category}
                onChange={set('category')}
                placeholder="High Quality"
              />
            </div>
            <div className="form-field">
              <CustomSelect
                label="Urgency"
                value={form.urgency}
                onChange={(val) => onChange((f) => ({ ...f, urgency: val }))}
                options={URGENCY_OPTIONS}
                disabled={saving}
              />
            </div>
            <div className="form-field-wide">
              <span className="label">Source URL</span>
              <input
                className="input"
                type="url"
                value={form.url}
                onChange={set('url')}
                placeholder="https://…"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-field-wide" style={{ flex: '1 1 100%' }}>
              <span className="label">Skills</span>
              <input
                className="input"
                value={form.skills}
                onChange={set('skills')}
                placeholder="python, automation, n8n"
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Notes">
          <div className="form-row">
            <div className="form-field-wide" style={{ flex: '1 1 100%' }}>
              <CustomTextarea
                label="Quick notes"
                rows={2}
                value={form.notes}
                onChange={(v) => onChange((f) => ({ ...f, notes: v }))}
                placeholder="Follow-up context, objections…"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-field-wide" style={{ flex: '1 1 100%' }}>
              <CustomTextarea
                label="Full description"
                rows={3}
                value={form.description}
                onChange={(v) => onChange((f) => ({ ...f, description: v }))}
                placeholder="Job posting or lead description…"
              />
            </div>
          </div>
        </FormSection>
      </fieldset>

      <div className="lead-form-actions">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
        <button
          type="button"
          className="btn btn-accent"
          onClick={onSubmit}
          disabled={saving || !form.name.trim()}
        >
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </>
  );

  if (embedded) {
    return <div className="lead-form-embedded">{formContent}</div>;
  }

  return <div className="card lead-form-card">{formContent}</div>;
}
