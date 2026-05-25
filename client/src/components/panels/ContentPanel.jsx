import { useState } from 'react';
import Badge from '../Badge';
import AiResponseBox from '../AiResponseBox';
import { useApp } from '../../context/AppContext';

export default function ContentPanel() {
  const {
    state,
    setActiveTab,
    addContentIdea,
    removeCustomIdea,
    appendAiIdeas,
    askClaude,
    askClaudeJson,
  } = useApp();

  const [topic, setTopic] = useState('');
  const [format, setFormat] = useState('LinkedIn post');
  const [tone, setTone] = useState('Authority / expert');
  const [customIdea, setCustomIdea] = useState('');
  const [customFormat, setCustomFormat] = useState('LinkedIn post');
  const [ai, setAi] = useState({ loading: false, content: '', active: false });

  const generateContent = async (t, f, ton) => {
    setAi({ loading: true, content: '', active: true });
    const prompt = `You are a health tech content expert. Write a full ${f} on this topic: "${t}"

Tone: ${ton}
Audience: Health business owners, clinic managers, health tech founders in Pakistan
Format: ${f}

Write the complete, ready-to-publish piece. No preamble, no meta-commentary — just the content itself. Make it engaging, specific, and actionable. For LinkedIn posts, use short punchy paragraphs and a strong hook. For threads, number each tweet. For subject lines, give 5 options.`;

    try {
      const text = await askClaude(prompt);
      setAi({ loading: false, content: text, active: true });
    } catch (e) {
      setAi({ loading: false, content: e.message || 'API error.', active: true });
    }
  };

  const aiGenerateContent = () => {
    if (!topic.trim()) {
      alert('Enter a topic first');
      return;
    }
    generateContent(topic, format, tone);
  };

  const aiGenerateIdeas = async () => {
    setAi({ loading: true, content: '', active: true });
    const prompt = `You are a content strategist for a health tech growth business in Pakistan. Generate 5 high-performing content ideas that will attract health business owners, clinic managers, and health startup founders.

Format EXACTLY as JSON array (no markdown, no backticks):
[{"text":"hook/idea","format":"LinkedIn post"},...]

Formats to use: LinkedIn post, Twitter/X thread, Short video, Case study, Newsletter.
Make each hook specific, punchy, and data-driven or story-driven. No generic advice. Think: what would a health business owner stop scrolling for?`;

    try {
      const ideas = await askClaudeJson(prompt);
      appendAiIdeas(ideas);
      setAi({
        loading: false,
        content: `Generated ${ideas.length} new ideas and added to your idea bank above.`,
        active: true,
      });
    } catch {
      setAi({
        loading: false,
        content: 'Error generating ideas. Check API configuration.',
        active: true,
      });
    }
  };

  const expandIdea = async (idea) => {
    setTopic(idea.text);
    setFormat(idea.format);
    setActiveTab('content');
    await generateContent(idea.text, idea.format, tone);
  };

  return (
    <>
      <div className="topbar">
        <div>
          <div className="page-title">Content AI</div>
          <div className="page-sub">
            Generate authority content for health tech
          </div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ai" onClick={aiGenerateIdeas}>
            ⚡ Generate 5 Ideas
          </button>
        </div>
      </div>
      <div className="content">
        <div className="card">
          <div className="card-title">AI CONTENT GENERATOR</div>
          <div className="form-row">
            <div className="form-field-wide">
              <span className="label">Topic / angle / keyword</span>
              <input
                className="input"
                placeholder="e.g. patient retention, telehealth in Pakistan"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
            </div>
            <div className="form-field">
              <span className="label">Format</span>
              <select
                className="input"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
              >
                <option>LinkedIn post</option>
                <option>Twitter/X thread</option>
                <option>Cold email subject lines</option>
                <option>Newsletter intro</option>
                <option>Video hook</option>
                <option>Case study outline</option>
                <option>Webinar description</option>
              </select>
            </div>
            <div className="form-field">
              <span className="label">Tone</span>
              <select
                className="input"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
              >
                <option>Authority / expert</option>
                <option>Founder story</option>
                <option>Data-driven</option>
                <option>Conversational</option>
                <option>Urgent / FOMO</option>
              </select>
            </div>
            <div className="form-field-end">
              <button
                type="button"
                className="btn btn-ai"
                onClick={aiGenerateContent}
              >
                ⚡ Generate
              </button>
            </div>
          </div>
          <AiResponseBox
            label="⚡ AI-GENERATED CONTENT"
            content={ai.content}
            loading={ai.loading}
            active={ai.active}
          />
        </div>

        <div className="card">
          <div className="card-title">
            AI IDEA BANK <span>{state.aiIdeas.length} ideas</span>
          </div>
          {state.aiIdeas.length ? (
            state.aiIdeas.map((idea, i) => (
              <div key={i} className="idea-card">
                <div className="idea-idx">{String(i + 1).padStart(2, '0')}</div>
                <div className="idea-body">
                  <div className="idea-text">{idea.text}</div>
                  <div className="idea-meta">
                    <Badge variant="blue">{idea.format}</Badge>
                    <button
                      type="button"
                      className="btn btn-sm btn-ai"
                      onClick={() => expandIdea(idea)}
                    >
                      ⚡ Write this
                    </button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="empty">
              Click &quot;Generate 5 Ideas&quot; to fill your content bank
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">ADD YOUR OWN IDEA</div>
          <div className="form-row">
            <input
              className="input"
              placeholder="Content idea or hook..."
              style={{ flex: 3, minWidth: 180 }}
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
            />
            <select
              className="input"
              style={{ flex: 1, minWidth: 130 }}
              value={customFormat}
              onChange={(e) => setCustomFormat(e.target.value)}
            >
              <option>LinkedIn post</option>
              <option>Short video</option>
              <option>Newsletter</option>
              <option>Case study</option>
              <option>Thread</option>
              <option>Blog</option>
            </select>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => {
                if (!customIdea.trim()) return;
                addContentIdea({
                  text: customIdea.trim(),
                  format: customFormat,
                });
                setCustomIdea('');
              }}
            >
              Add
            </button>
          </div>
          {state.customContent.map((c, i) => (
            <div key={i} className="idea-card">
              <div className="idea-idx">{String(i + 1).padStart(2, '0')}</div>
              <div className="idea-body">
                <div className="idea-text">{c.text}</div>
                <div className="idea-meta">
                  <Badge variant="gray">{c.format}</Badge>
                  <button
                    type="button"
                    className="btn btn-sm btn-ai"
                    onClick={() => expandIdea(c)}
                  >
                    ⚡ Write this
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => removeCustomIdea(i)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
