/**
 * @deprecated v2 — AI runs on the backend agent. Use runAiAction from ./api.js
 */
import { runAiAction } from './api';

export async function askClaude(_prompt, _maxTokens = 1000) {
  throw new Error(
    'Client-side Claude is disabled in v2. Use runAi() from AppContext (backend agent).'
  );
}

export async function askClaudeJson(_prompt) {
  throw new Error(
    'Client-side Claude is disabled in v2. Use runAi("content_ideas") from AppContext.'
  );
}

export { runAiAction };
