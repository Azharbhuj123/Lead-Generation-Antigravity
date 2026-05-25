import { useMemo, useRef, useState } from 'react';
import Badge from '../Badge';
import AiResponseBox from '../AiResponseBox';
import ConfirmDialog from '../leads/ConfirmDialog';
import AlertBanner from '../ui/AlertBanner';
import CustomSelect from '../ui/CustomSelect';
import CustomTextarea from '../ui/CustomTextarea';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import IconButton from '../ui/IconButton';
import PageHeader from '../ui/PageHeader';
import { ContentPageSkeleton } from '../ui/PageSkeleton';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';

const CONTENT_META = TAB_PAGE_META.content;

const FORMAT_OPTIONS = [
  { value: 'LinkedIn post', label: 'LinkedIn post' },
  { value: 'Twitter/X thread', label: 'Twitter/X thread' },
  { value: 'Cold email subject lines', label: 'Cold email subject lines' },
  { value: 'Newsletter intro', label: 'Newsletter intro' },
  { value: 'Video hook', label: 'Video hook' },
  { value: 'Case study outline', label: 'Case study outline' },
  { value: 'Webinar description', label: 'Webinar description' },
];

const TONE_OPTIONS = [
  { value: 'Authority / expert', label: 'Authority / expert' },
  { value: 'Founder story', label: 'Founder story' },
  { value: 'Data-driven', label: 'Data-driven' },
  { value: 'Conversational', label: 'Conversational' },
  { value: 'Urgent / FOMO', label: 'Urgent / FOMO' },
];

const CUSTOM_FORMAT_OPTIONS = [
  { value: 'LinkedIn post', label: 'LinkedIn post' },
  { value: 'Short video', label: 'Short video' },
  { value: 'Newsletter', label: 'Newsletter' },
  { value: 'Case study', label: 'Case study' },
  { value: 'Thread', label: 'Thread' },
  { value: 'Blog', label: 'Blog' },
];

const IDEA_FILTER_OPTIONS = [
  { value: 'All', label: 'All formats' },
  { value: 'LinkedIn post', label: 'LinkedIn' },
  { value: 'Twitter/X thread', label: 'Twitter / thread' },
  { value: 'Short video', label: 'Short video' },
  { value: 'Newsletter', label: 'Newsletter' },
  { value: 'Case study', label: 'Case study' },
];

function formatBadgeVariant(format) {
  const f = format.toLowerCase();
  if (f.includes('linkedin')) return 'blue';
  if (f.includes('video') || f.includes('webinar')) return 'amber';
  if (f.includes('newsletter') || f.includes('email')) return 'green';
  return 'gray';
}

function formatIcon(format) {
  const f = format.toLowerCase();
  if (f.includes('linkedin')) return 'users';
  if (f.includes('twitter') || f.includes('thread')) return 'send';
  if (f.includes('video')) return 'activity';
  if (f.includes('newsletter') || f.includes('email')) return 'mail';
  if (f.includes('case') || f.includes('blog')) return 'file-text';
  return 'sparkles';
}

function ContentCardHeader({ icon, title, hint, action }) {
  return (
    <div className="content-card-head">
      <div className="content-card-head-main">
        {icon && (
          <span className="content-card-icon" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
        )}
        <div>
          <h2 className="content-card-title">{title}</h2>
          {hint && <p className="content-card-hint">{hint}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function IdeaCard({ idea, index, onWrite, onRemove }) {
  return (
    <article className="content-idea-card">
      <span className="content-idea-num" aria-hidden="true">
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className="content-idea-format-icon" aria-hidden="true">
        <Icon name={formatIcon(idea.format)} size={16} />
      </span>
      <div className="content-idea-body">
        <p className="content-idea-text">{idea.text}</p>
        <div className="content-idea-meta">
          <Badge variant={formatBadgeVariant(idea.format)}>{idea.format}</Badge>
          <button type="button" className="btn btn-sm btn-ai" onClick={onWrite}>
            <Icon name="sparkles" size={14} />
            Write this
          </button>
          {onRemove && (
            <IconButton
              icon="trash"
              label="Remove idea"
              variant="btn-danger"
              onClick={onRemove}
            />
          )}
        </div>
      </div>
    </article>
  );
}

export default function ContentPanel() {
  const {
    state,
    addContentIdea,
    removeCustomIdea,
    appendAiIdeas,
    askClaude,
    askClaudeJson,
    leadsLoading,
  } = useApp();

  const generatorRef = useRef(null);

  const [topic, setTopic] = useState('');
  const [format, setFormat] = useState('LinkedIn post');
  const [tone, setTone] = useState('Authority / expert');
  const [customIdea, setCustomIdea] = useState('');
  const [customFormat, setCustomFormat] = useState('LinkedIn post');
  const [ideaFilter, setIdeaFilter] = useState('All');
  const [contentAi, setContentAi] = useState({
    loading: false,
    content: '',
    active: false,
  });
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [deleteIndex, setDeleteIndex] = useState(null);
  const [toast, setToast] = useState(null);
  const [formError, setFormError] = useState(null);

  const allIdeas = useMemo(
    () => [
      ...state.aiIdeas.map((idea, i) => ({ ...idea, source: 'ai', index: i })),
      ...state.customContent.map((idea, i) => ({
        ...idea,
        source: 'custom',
        index: i,
      })),
    ],
    [state.aiIdeas, state.customContent]
  );

  const filteredIdeas = useMemo(() => {
    if (ideaFilter === 'All') return allIdeas;
    return allIdeas.filter((idea) => {
      const f = idea.format.toLowerCase();
      const filter = ideaFilter.toLowerCase();
      if (filter.includes('twitter')) {
        return f.includes('twitter') || f.includes('thread');
      }
      if (filter.includes('linkedin')) return f.includes('linkedin');
      if (filter.includes('video')) return f.includes('video');
      if (filter.includes('newsletter')) return f.includes('newsletter');
      if (filter.includes('case')) return f.includes('case');
      return idea.format === ideaFilter;
    });
  }, [allIdeas, ideaFilter]);

  const contentStats = useMemo(
    () => ({
      aiCount: state.aiIdeas.length,
      customCount: state.customContent.length,
      total: state.aiIdeas.length + state.customContent.length,
      published: state.kpis['Content published']?.actual ?? 0,
      target: state.kpis['Content published']?.target ?? 20,
    }),
    [state.aiIdeas.length, state.customContent.length, state.kpis]
  );

  const publishProgress = Math.min(
    100,
    contentStats.target
      ? Math.round((contentStats.published / contentStats.target) * 100)
      : 0
  );

  const showToast = (type, title, message) => {
    setToast({ type, title, message });
  };

  const generateContent = async (t, f, ton) => {
    setContentAi({ loading: true, content: '', active: true });
    const prompt = `You are a health tech content expert. Write a full ${f} on this topic: "${t}"

Tone: ${ton}
Audience: Health business owners, clinic managers, health tech founders in Pakistan
Format: ${f}

Write the complete, ready-to-publish piece. No preamble, no meta-commentary — just the content itself. Make it engaging, specific, and actionable. For LinkedIn posts, use short punchy paragraphs and a strong hook. For threads, number each tweet. For subject lines, give 5 options.`;

    try {
      const text = await askClaude(prompt);
      setContentAi({ loading: false, content: text, active: true });
      showToast('success', 'Content ready', 'Copy it or tweak before publishing.');
    } catch (e) {
      setContentAi({
        loading: false,
        content: e.message || 'API error.',
        active: true,
      });
      showToast('error', 'Generation failed', e.message || 'Check your API key.');
    }
  };

  const aiGenerateContent = () => {
    setFormError(null);
    if (!topic.trim()) {
      setFormError('Enter a topic, angle, or keyword before generating.');
      return;
    }
    generatorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    generateContent(topic, format, tone);
  };

  const aiGenerateIdeas = async () => {
    setIdeasLoading(true);
    setFormError(null);
    const prompt = `You are a content strategist for a health tech growth business in Pakistan. Generate 5 high-performing content ideas that will attract health business owners, clinic managers, and health startup founders.

Format EXACTLY as JSON array (no markdown, no backticks):
[{"text":"hook/idea","format":"LinkedIn post"},...]

Formats to use: LinkedIn post, Twitter/X thread, Short video, Case study, Newsletter.
Make each hook specific, punchy, and data-driven or story-driven. No generic advice. Think: what would a health business owner stop scrolling for?`;

    try {
      const ideas = await askClaudeJson(prompt);
      appendAiIdeas(ideas);
      showToast(
        'success',
        'Ideas added',
        `${ideas.length} new hooks added to your idea bank.`
      );
    } catch {
      showToast('error', 'Could not generate ideas', 'Check your API configuration.');
    } finally {
      setIdeasLoading(false);
    }
  };

  const expandIdea = async (idea) => {
    setTopic(idea.text);
    const matchedFormat = FORMAT_OPTIONS.find(
      (o) => o.value.toLowerCase() === idea.format.toLowerCase()
    );
    setFormat(matchedFormat?.value || idea.format);
    generatorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await generateContent(
      idea.text,
      matchedFormat?.value || idea.format,
      tone
    );
  };

  const copyContent = async () => {
    if (!contentAi.content) return;
    try {
      await navigator.clipboard.writeText(contentAi.content);
      showToast('success', 'Copied', 'Content copied to clipboard.');
    } catch {
      showToast('error', 'Copy failed', 'Could not access clipboard.');
    }
  };

  const handleAddCustom = () => {
    if (!customIdea.trim()) {
      setFormError('Write your idea or hook before adding.');
      return;
    }
    setFormError(null);
    addContentIdea({
      text: customIdea.trim(),
      format: customFormat,
    });
    setCustomIdea('');
    showToast('success', 'Idea saved', 'Added to your personal idea bank.');
  };

  const canGenerate = topic.trim() && !contentAi.loading;

  return (
    <>
      <PageHeader
        className="content-topbar"
        title={TAB_PAGE_TITLES.content}
        subtitle={CONTENT_META.subtitle}
        icon={CONTENT_META.icon}
        eyebrow={CONTENT_META.eyebrow}
        actions={
          <button
            type="button"
            className="btn btn-ai"
            onClick={aiGenerateIdeas}
            disabled={ideasLoading}
          >
            {ideasLoading ? (
              <Spinner size="sm" />
            ) : (
              <Icon name="sparkles" size={16} />
            )}
            {ideasLoading ? 'Generating…' : 'Generate 5 ideas'}
          </button>
        }
      />

      <div className="content content-content">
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
          <ContentPageSkeleton />
        ) : (
          <>
        <section className="content-stats" aria-label="Content metrics">
          <div className="content-stat">
            <span className="content-stat-icon" aria-hidden="true">
              <Icon name="sparkles" size={18} />
            </span>
            <div>
              <span className="content-stat-label">AI ideas</span>
              <span className="content-stat-value">{contentStats.aiCount}</span>
            </div>
          </div>
          <div className="content-stat">
            <span className="content-stat-icon content-stat-icon--blue" aria-hidden="true">
              <Icon name="file-text" size={18} />
            </span>
            <div>
              <span className="content-stat-label">Your ideas</span>
              <span className="content-stat-value">{contentStats.customCount}</span>
            </div>
          </div>
          <div className="content-stat">
            <span className="content-stat-icon content-stat-icon--green" aria-hidden="true">
              <Icon name="inbox" size={18} />
            </span>
            <div>
              <span className="content-stat-label">Idea bank total</span>
              <span className="content-stat-value">{contentStats.total}</span>
            </div>
          </div>
          <div className="content-stat content-stat--wide">
            <div className="content-stat-progress-head">
              <span className="content-stat-label">Published this sprint</span>
              <span className="content-stat-meta">
                {contentStats.published} / {contentStats.target} pieces
              </span>
            </div>
            <div className="prog-wrap">
              <div
                className="prog-fill"
                style={{
                  width: `${publishProgress}%`,
                  background: 'var(--accent)',
                }}
              />
            </div>
          </div>
        </section>

        <section
          ref={generatorRef}
          className="card content-card content-generator-card"
          id="content-generator"
        >
          <ContentCardHeader
            icon="sparkles"
            title="AI content generator"
            hint="Full drafts ready to publish — pick format and tone"
          />
          <div className="content-form-stack">
            <CustomTextarea
              className="content-field"
              label="Topic / angle / keyword"
              rows={3}
              placeholder="e.g. Why clinics lose patients after the first visit, telehealth adoption in Pakistan…"
              value={topic}
              onChange={setTopic}
            />
            <div className="content-form-row-2">
              <CustomSelect
                label="Format"
                value={format}
                onChange={setFormat}
                options={FORMAT_OPTIONS}
              />
              <CustomSelect
                label="Tone"
                value={tone}
                onChange={setTone}
                options={TONE_OPTIONS}
              />
            </div>
            <div className="content-form-actions">
              <button
                type="button"
                className="btn btn-ai"
                onClick={aiGenerateContent}
                disabled={!canGenerate}
              >
                {contentAi.loading ? (
                  <Spinner size="sm" />
                ) : (
                  <Icon name="sparkles" size={16} />
                )}
                {contentAi.loading ? 'Writing…' : 'Generate content'}
              </button>
            </div>
          </div>

          {!contentAi.active && !contentAi.loading && (
            <div className="content-ai-placeholder">
              <Icon name="file-text" size={20} />
              <p>
                Describe your angle and choose a format. The AI will return a
                complete, publish-ready draft.
              </p>
            </div>
          )}
          {(contentAi.active || contentAi.loading) && (
            <div className="content-ai-output">
              <AiResponseBox
                label="AI-generated content"
                content={contentAi.content}
                loading={contentAi.loading}
                active={contentAi.active || contentAi.loading}
              />
              {contentAi.content && !contentAi.loading && (
                <button
                  type="button"
                  className="btn btn-sm content-copy-btn"
                  onClick={copyContent}
                >
                  <Icon name="copy" size={14} />
                  Copy to clipboard
                </button>
              )}
            </div>
          )}
        </section>

        <div className="content-grid-2">
          <section className="card content-card">
            <ContentCardHeader
              icon="inbox"
              title="Idea bank"
              hint={`${contentStats.total} ideas · ${filteredIdeas.length} shown`}
              action={
                contentStats.total > 0 ? (
                  <div className="content-idea-filter">
                    <CustomSelect
                      value={ideaFilter}
                      onChange={setIdeaFilter}
                      options={IDEA_FILTER_OPTIONS}
                    />
                  </div>
                ) : null
              }
            />
            {filteredIdeas.length ? (
              <div className="content-idea-list">
                {filteredIdeas.map((idea, i) => (
                  <IdeaCard
                    key={`${idea.source}-${idea.index}-${i}`}
                    idea={idea}
                    index={i}
                    onWrite={() => expandIdea(idea)}
                    onRemove={
                      idea.source === 'custom'
                        ? () => setDeleteIndex(idea.index)
                        : undefined
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                iconName="sparkles"
                title={
                  contentStats.total
                    ? 'No ideas match this filter'
                    : 'Your idea bank is empty'
                }
                description={
                  contentStats.total
                    ? 'Try another format filter or generate fresh ideas.'
                    : 'Generate 5 AI hooks or add your own idea below.'
                }
              >
                {!contentStats.total && (
                  <button
                    type="button"
                    className="btn btn-ai btn-sm"
                    onClick={aiGenerateIdeas}
                    disabled={ideasLoading}
                  >
                    {ideasLoading ? (
                      <Spinner size="sm" />
                    ) : (
                      <Icon name="sparkles" size={14} />
                    )}
                    Generate 5 ideas
                  </button>
                )}
              </EmptyState>
            )}
          </section>

          <section className="card content-card">
            <ContentCardHeader
              icon="plus"
              title="Add your own idea"
              hint="Save hooks you want to write later"
            />
            <div className="content-form-stack">
              <CustomTextarea
                className="content-field"
                label="Idea or hook"
                rows={3}
                placeholder="A punchy hook, story angle, or post idea…"
                value={customIdea}
                onChange={setCustomIdea}
              />
              <CustomSelect
                label="Format"
                value={customFormat}
                onChange={setCustomFormat}
                options={CUSTOM_FORMAT_OPTIONS}
              />
              <button
                type="button"
                className="btn btn-accent content-add-btn"
                onClick={handleAddCustom}
              >
                <Icon name="plus" size={16} />
                Add to idea bank
              </button>
            </div>

            {state.customContent.length > 0 && (
              <p className="content-custom-note">
                {state.customContent.length} personal idea
                {state.customContent.length === 1 ? '' : 's'} saved — shown in
                the bank with a remove option.
              </p>
            )}
          </section>
        </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteIndex != null}
        title="Remove this idea?"
        message="It will be deleted from your personal idea bank."
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (deleteIndex != null) removeCustomIdea(deleteIndex);
          setDeleteIndex(null);
          showToast('success', 'Removed', 'Idea deleted.');
        }}
        onCancel={() => setDeleteIndex(null)}
      />
    </>
  );
}
