import TypingIndicator from './TypingIndicator';
import {
  formatAiErrorMessage,
  isAiErrorContent,
} from '../utils/aiErrors';

export default function AiResponseBox({
  label,
  content,
  loading,
  active,
  error,
  hideLabel = false,
}) {
  const displayContent = formatAiErrorMessage(content);
  const showError =
    Boolean(error) || (!loading && isAiErrorContent(displayContent, error));

  return (
    <div
      className={`ai-box ${active ? 'active' : ''} ${showError ? 'ai-box--error' : ''}`}
    >
      {!hideLabel && <div className="ai-label">{label}</div>}
      <div className="ai-content">
        {loading ? (
          <TypingIndicator />
        ) : showError ? (
          <div className="ai-error-message" role="alert">
            {displayContent}
          </div>
        ) : (
          displayContent
        )}
      </div>
    </div>
  );
}
