import { AI_AGENTS } from '../data/settingsCatalog.js';

function getProviderMeta(provider) {
  const meta = AI_AGENTS[provider];
  if (!meta) throw new Error(`Unsupported AI provider: ${provider}`);
  return meta;
}

function pickModel(provider, requestedModel, settings) {
  if (requestedModel) return requestedModel;
  if (settings.ai_model) return settings.ai_model;
  return AI_AGENTS[provider]?.default_model;
}

function summarizeWorkspace(workspace) {
  const leads = workspace.leads || [];
  const outreach = workspace.outreach || [];
  const offers = workspace.offers || [];
  return {
    leads_count: leads.length,
    outreach_count: outreach.length,
    offers_count: offers.length,
    top_leads: leads.slice(0, 12).map((l) => ({
      name: l.name,
      title: l.title,
      platform: l.platform,
      stage: l.stage,
      value: l.value,
      country: l.country,
    })),
  };
}

function buildPrompt(action, payload, workspace) {
  if (action === 'content_ideas') {
    return [
      'Generate practical B2B growth content ideas.',
      'Return STRICT JSON array only, each item: {"text":"...", "format":"LinkedIn post|Email|X thread"}',
      `Count: ${Number(payload?.count || 8)}`,
      payload?.tone ? `Tone: ${payload.tone}` : '',
      payload?.audience ? `Audience: ${payload.audience}` : '',
      `Workspace summary: ${JSON.stringify(summarizeWorkspace(workspace))}`,
    ].filter(Boolean).join('\n');
  }
  return [
    `Action: ${action}`,
    'You are Growth OS assistant. Give concise, practical output.',
    `Payload: ${JSON.stringify(payload || {})}`,
    `Workspace summary: ${JSON.stringify(summarizeWorkspace(workspace))}`,
  ].join('\n');
}

function tryParseIdeas(text) {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) return null;
  try {
    const data = JSON.parse(match[0]);
    if (!Array.isArray(data)) return null;
    const out = data
      .map((x) => ({
        text: String(x?.text || '').trim(),
        format: String(x?.format || 'LinkedIn post').trim(),
      }))
      .filter((x) => x.text);
    return out.length ? out : null;
  } catch {
    return null;
  }
}

async function runAnthropic(prompt, apiKey, model, maxTokens) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'Anthropic API error');
  return (data.content || [])
    .map((c) => c?.text || '')
    .join('\n')
    .trim();
}

async function runOpenAi(prompt, apiKey, model, maxTokens) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'OpenAI API error');
  return data?.choices?.[0]?.message?.content?.trim() || '';
}

async function runGoogle(prompt, apiKey, model, maxTokens) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: maxTokens },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'Google API error');
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p?.text || '').join('\n').trim();
}

export async function runAiActionNative({
  action,
  payload,
  workspace,
  settings,
  provider,
  model,
}) {
  const useProvider = provider || settings.ai_provider || 'anthropic';
  const meta = getProviderMeta(useProvider);
  const apiKey = String(settings[meta.key_field] || '').trim();
  if (!apiKey) {
    throw new Error(`AI agent not configured for ${useProvider}. Add your API key in Settings.`);
  }
  const useModel = pickModel(useProvider, model, settings);
  const maxTokens = Number(settings.ai_max_tokens || 1200);
  const prompt = buildPrompt(action, payload, workspace);

  let text = '';
  if (useProvider === 'anthropic') {
    text = await runAnthropic(prompt, apiKey, useModel, maxTokens);
  } else if (useProvider === 'openai') {
    text = await runOpenAi(prompt, apiKey, useModel, maxTokens);
  } else if (useProvider === 'google') {
    text = await runGoogle(prompt, apiKey, useModel, maxTokens);
  } else {
    throw new Error(`Unsupported AI provider: ${useProvider}`);
  }

  if (action === 'content_ideas') {
    const ideas = tryParseIdeas(text);
    if (!ideas) {
      throw new Error('AI returned invalid JSON for content ideas. Try again or simplify prompt.');
    }
    return {
      action,
      type: 'json',
      content: ideas,
      provider: useProvider,
      model: useModel,
    };
  }

  return {
    action,
    type: 'text',
    content: text,
    provider: useProvider,
    model: useModel,
  };
}
