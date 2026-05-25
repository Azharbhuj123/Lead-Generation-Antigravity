import TypingIndicator from './TypingIndicator';

export default function AiResponseBox({ label, content, loading, active }) {
  return (
    <div className={`ai-box ${active ? 'active' : ''}`}>
      <div className="ai-label">{label}</div>
      <div className="ai-content">
        {loading ? <TypingIndicator /> : content}
      </div>
    </div>
  );
}
