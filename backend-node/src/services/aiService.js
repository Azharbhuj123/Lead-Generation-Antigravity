import { AI_AGENTS } from '../data/settingsCatalog.js';
import { externalFetch } from '../utils/externalFetch.js';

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

function leadLines(leads, limit = 12) {
  const active = leads
    .filter((l) => !['Closed Won', 'Closed Lost'].includes(l.stage))
    .slice(0, limit);
  if (!active.length) return 'No active leads.';
  return active
    .map(
      (l) =>
        `- ${l.name} (${l.role}) | Stage: ${l.stage} | Value: $${Number(l.value || 0).toLocaleString()} | Platform: ${l.platform || 'manual'} | AI score: ${l.ai_score || 0} | Notes: ${l.notes || 'none'}`
    )
    .join('\n');
}

function workspaceStats(workspace) {
  const leads = workspace.leads || [];
  const outreach = workspace.outreach || [];
  const kpis = workspace.kpis || {};
  const replies = outreach.filter((o) =>
    ['Replied', 'Meeting booked'].includes(o.status)
  ).length;
  const pipeVal = leads
    .filter((l) => l.stage !== 'Closed Lost')
    .reduce((sum, l) => sum + Number(l.value || 0), 0);
  const replyRate = outreach.length ? Math.round((replies / outreach.length) * 100) : 0;
  const hot = leads.filter((l) =>
    ['Interested', 'Demo', 'Proposal'].includes(l.stage)
  ).length;
  return { leads, outreach, kpis, replies, pipeVal, replyRate, hot };
}

function buildPrompt(action, payload, workspace) {
  const { leads, outreach, kpis, replies, pipeVal, replyRate, hot } = workspaceStats(workspace);
  const offers = workspace.offers || [];
  const today = new Date().toUTCString().slice(0, 16);

  if (action === 'daily_brief') {
    return `You are a senior growth advisor for a health tech business in Pakistan. Based on this data, give a sharp, actionable daily brief in 4-5 sentences. Be direct and specific.

Data:
- Total leads: ${leads.length}
- Hot leads (Interested/Demo/Proposal): ${hot}
- Outreach sent: ${outreach.length}, replies: ${replies}, reply rate: ${replyRate}%
- Pipeline value: $${pipeVal.toLocaleString()}
- Today's date: ${today}

Give: 1) What's the biggest opportunity right now, 2) The #1 action to take today, 3) One warning or risk to watch.`;
  }

  if (action === 'lead_scoring') {
    return `You are a B2B sales coach for health tech. Score and prioritise these leads.

${leadLines(leads, 15)}

Format: Lead name | Score X/10 | Next action (1 sentence). Then give a 1-sentence overall recommendation.`;
  }

  if (action === 'outreach_message') {
    const name = (payload?.name || '').trim();
    const pain = (payload?.pain || '').trim();
    const channel = payload?.channel || 'Cold email';
    return `Write a personalised ${channel} outreach message for a health tech growth consultant in Pakistan.

Prospect: ${name}
Their situation / pain: ${pain}

Rules:
- Under 150 words for email, shorter for DM
- One clear CTA (book a call or reply)
- Professional but warm, no hype
- Do not use placeholder brackets — write ready-to-send copy`;
  }

  if (action === 'content_generate') {
    const topic = (payload?.topic || '').trim();
    const fmt = payload?.format || 'LinkedIn post';
    const tone = payload?.tone || 'Authority / expert';
    return `Write a complete, publish-ready ${fmt} for a health tech founder in Pakistan.

Topic / angle: ${topic}
Tone: ${tone}

Make it specific, valuable, and credible. Include a hook, body, and CTA. No placeholder text.`;
  }

  if (action === 'content_ideas') {
    const count = Number(payload?.count || 5);
    return `Generate exactly ${count} content ideas for a health tech growth brand in Pakistan.

Return ONLY valid JSON array (no markdown):
[{"text": "hook or angle", "format": "LinkedIn post"}, ...]

Mix formats: LinkedIn post, Twitter/X thread, case study outline, newsletter intro, video hook.
Topics: clinics, telehealth, EMR, patient acquisition, founder lessons.
${payload?.tone ? `Tone: ${payload.tone}` : ''}
${payload?.audience ? `Audience: ${payload.audience}` : ''}`;
  }

  if (action === 'offer_positioning') {
    if (!offers.length) {
      throw new Error('Add at least one offer before running AI analysis.');
    }
    const stack = offers
      .map(
        (o) =>
          `Offer: ${o.name}\nICP: ${o.who}\nPromise: ${o.outcome}\nPrice: $${Number(o.price || 0).toLocaleString()} (${o.type})`
      )
      .join('\n\n');
    return `You are a positioning strategist for health tech offers in Pakistan.

Current offer stack:
${stack}

Analyse: 1) Which offer to lead with and why, 2) One pricing or packaging tweak, 3) Sharpest ICP focus for the next 14 days. Be concise and actionable (under 250 words).`;
  }

  if (action === 'weekly_analysis') {
    const kpiLines = Object.entries(kpis)
      .map(([k, v]) => `- ${k}: ${v?.actual ?? 0} / ${v?.target ?? 0}`)
      .join('\n');
    const notes = workspace.weeklyNotes || [];
    const extra = (payload?.reflection || '').trim();
    const noteLines = notes.slice(-3).map((n) => `- ${n.text}`);
    if (extra) noteLines.push(`- (draft) ${extra}`);
    const noteText = noteLines.length ? noteLines.join('\n') : 'No reflections logged yet.';
    return `You are a growth coach for a health tech founder in Pakistan. Weekly review:

KPIs:
${kpiLines}

Leads: ${leads.length} | Outreach logged: ${outreach.length} | Reply rate: ${replyRate}%
Pipeline value: $${pipeVal.toLocaleString()}

Recent reflections:
${noteText}

Give: 1) Honest score /10 for the week, 2) What worked, 3) What to fix, 4) Top 3 priorities for next week. Under 300 words.`;
  }

  throw new Error(`Unknown AI action: ${action}`);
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
  const res = await externalFetch('https://api.anthropic.com/v1/messages', {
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
  const res = await externalFetch('https://api.openai.com/v1/chat/completions', {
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
  const res = await externalFetch(url, {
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

const ACTION_MAX_TOKENS = {
  lead_scoring: 1500,
  content_generate: 2000,
  weekly_analysis: 1500,
};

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
  const maxTokens = ACTION_MAX_TOKENS[action] || Number(settings.ai_max_tokens || 1200);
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
