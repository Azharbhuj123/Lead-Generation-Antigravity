/**
 * Normalize AI provider errors for display (fallback when backend returns raw JSON).
 */

function parseJsonError(text) {
  if (!text || typeof text !== 'string') return null;
  const t = text.trim();
  if (!t.startsWith('{')) return null;
  try {
    const data = JSON.parse(t);
    if (data?.error) return data.error;
    return null;
  } catch {
    return null;
  }
}

function retryHint(err) {
  const details = err?.details || [];
  for (const d of details) {
    if (String(d['@type'] || '').includes('RetryInfo') && d.retryDelay) {
      const secs = parseInt(String(d.retryDelay).replace(/s$/i, ''), 10);
      if (!Number.isNaN(secs)) return ` Try again in about ${secs} seconds.`;
    }
  }
  const match = (err?.message || '').match(/retry in ([\d.]+)s/i);
  if (match) return ` Try again in about ${Math.ceil(Number(match[1]))} seconds.`;
  return '';
}

function formatGoogleJsonError(err) {
  const status = err.status || '';
  const code = err.code;
  let model = 'this model';
  for (const d of err.details || []) {
    for (const v of d.violations || []) {
      if (v.quotaDimensions?.model) {
        model = v.quotaDimensions.model;
        break;
      }
    }
  }
  const retry = retryHint(err);

  if (code === 429 || status === 'RESOURCE_EXHAUSTED') {
    return (
      `Google Gemini quota exceeded for ${model}.\n\n` +
      'Your API key hit the free-tier or project rate limit. To fix it:\n' +
      '• Open Settings and switch provider (Anthropic/OpenAI) or pick another Gemini model\n' +
      '• Wait for the quota to reset, then retry\n' +
      '• Enable billing in Google AI Studio: https://ai.google.dev' +
      retry
    );
  }

  if (code === 401 || code === 403 || status === 'UNAUTHENTICATED' || status === 'PERMISSION_DENIED') {
    return (
      'Google Gemini rejected your API key (invalid or missing permissions).\n' +
      'Check the key in Settings → AI Agent.'
    );
  }

  if (code === 404 || status === 'NOT_FOUND') {
    return (
      'Gemini model not found or not available for your API key.\n' +
      'Pick another model in Settings (e.g. gemini-2.5-flash).' +
      retry
    );
  }

  const msg = (err.message || '').split('\n')[0].trim();
  return msg ? `Google Gemini error: ${msg}${retry}` : 'Google Gemini API error. Check Settings → AI Agent.';
}

export function formatAiErrorMessage(content) {
  if (!content || typeof content !== 'string') return content;

  const trimmed = content.trim();
  if (
    trimmed.startsWith('Google Gemini') ||
    trimmed.startsWith('OpenAI') ||
    trimmed.startsWith('Anthropic') ||
    trimmed.startsWith('AI provider')
  ) {
    return content;
  }

  const err = parseJsonError(trimmed);
  if (!err) return content;

  if (err.status === 'RESOURCE_EXHAUSTED' || err.code === 429) {
    return formatGoogleJsonError(err);
  }

  if (err.message) {
    const first = String(err.message).split('\n')[0].trim();
    if (first.toLowerCase().includes('quota') || first.toLowerCase().includes('rate limit')) {
      return formatGoogleJsonError(err);
    }
    return `AI error: ${first}${retryHint(err)}`;
  }

  return content;
}

export function isAiErrorContent(content, explicitError = false) {
  if (explicitError) return true;
  if (!content || typeof content !== 'string') return false;

  const formatted = formatAiErrorMessage(content);
  if (formatted !== content) return true;

  const t = content.trim();
  return (
    t.startsWith('Google Gemini') ||
    t.startsWith('OpenAI') ||
    t.startsWith('Anthropic') ||
    t.startsWith('AI provider') ||
    t.startsWith('AI error:') ||
    t.includes('quota exceeded') ||
    t.includes('rate limit') ||
    t.includes('API key')
  );
}
