const MODEL = 'claude-sonnet-4-20250514';

export async function askClaude(prompt, maxTokens = 1000) {
  const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY;

  if (!apiKey) {
    throw new Error(
      'Anthropic API key not configured. Add VITE_ANTHROPIC_API_KEY to client/.env'
    );
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `API request failed (${res.status})`);
  }

  const data = await res.json();
  return data.content?.find((b) => b.type === 'text')?.text || 'No response.';
}

export async function askClaudeJson(prompt) {
  const text = await askClaude(prompt);
  const clean = text.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}
