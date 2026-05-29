import { aiConfigured } from '../data/settingsCatalog.js';
import { runAiActionNative } from '../services/aiService.js';

const ACTION_LABELS = {
  daily_brief: 'AI daily brief',
  lead_scoring: 'AI lead scoring',
  outreach_message: 'AI-generated message',
  content_generate: 'AI-generated content',
  content_ideas: 'Content ideas',
  offer_positioning: 'Offer positioning',
  weekly_analysis: 'Weekly analysis',
};

export async function handleAiRun(req, res) {
  const settings = await req.db.getRuntimeSettings();
  const provider = req.body?.provider || settings.ai_provider || 'anthropic';
  if (!aiConfigured(settings, provider)) {
    res.status(503).json({
      detail: `AI agent not configured for ${provider}. Add your API key in Settings.`,
    });
    return;
  }

  const action = req.body?.action;
  const payload = req.body?.payload || {};

  try {
    const workspace = await req.db.getWorkspaceSnapshot();
    const result = await runAiActionNative({
      action,
      payload,
      workspace,
      settings,
      provider: req.body?.provider,
      model: req.body?.model,
    });

    const outputText =
      result.type === 'json' ? JSON.stringify(result.content) : String(result.content || '');

    await req.db.addAiRun({
      action,
      label: ACTION_LABELS[action] || action,
      input_json: payload,
      output_text: outputText,
      provider: result.provider,
      model: result.model,
    });

    if (action === 'content_ideas' && result.type === 'json') {
      const created = await req.db.addContentIdeasBatch(result.content, 'ai');
      res.json({
        action,
        type: 'json',
        content: created,
        persisted: true,
        provider: result.provider,
        model: result.model,
      });
      return;
    }

    res.json({
      action,
      type: result.type,
      content: result.content,
      persisted: false,
      provider: result.provider,
      model: result.model,
    });
  } catch (e) {
    res.status(e.message?.includes('Unknown AI action') ? 400 : 502).json({ detail: e.message });
  }
}
