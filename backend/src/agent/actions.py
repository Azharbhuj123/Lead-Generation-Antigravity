from datetime import datetime, timezone

from src.agent.providers import complete, complete_json


def _lead_lines(leads, limit=12):
    active = [l for l in leads if l.get("stage") not in ("Closed Won", "Closed Lost")][
        :limit
    ]
    if not active:
        return "No active leads."
    return "\n".join(
        f"- {l.get('name')} ({l.get('role')}) | Stage: {l.get('stage')} | "
        f"Value: ${float(l.get('value') or 0):,.0f} | Platform: {l.get('platform') or 'manual'} | "
        f"AI score: {l.get('ai_score') or 0} | Notes: {l.get('notes') or 'none'}"
        for l in active
    )


def run_action(
    action: str,
    payload: dict,
    workspace: dict,
    settings: dict | None = None,
    provider: str | None = None,
    model: str | None = None,
) -> dict:
    def _complete(prompt: str, max_tokens: int | None = None) -> str:
        return complete(
            prompt, settings, provider=provider, model=model, max_tokens=max_tokens
        )

    def _complete_json(prompt: str, max_tokens: int | None = None):
        return complete_json(
            prompt, settings, provider=provider, model=model, max_tokens=max_tokens
        )

    leads = workspace.get("leads") or []
    outreach = workspace.get("outreach") or []
    offers = workspace.get("offers") or []
    kpis = workspace.get("kpis") or {}

    replies = sum(
        1 for o in outreach if o.get("status") in ("Replied", "Meeting booked")
    )
    pipe_val = sum(
        float(l.get("value") or 0)
        for l in leads
        if l.get("stage") != "Closed Lost"
    )
    reply_rate = round((replies / len(outreach)) * 100) if outreach else 0
    hot = sum(
        1 for l in leads if l.get("stage") in ("Interested", "Demo", "Proposal")
    )

    if action == "daily_brief":
        prompt = f"""You are a senior growth advisor for a health tech business in Pakistan. Based on this data, give a sharp, actionable daily brief in 4-5 sentences. Be direct and specific.

Data:
- Total leads: {len(leads)}
- Hot leads (Interested/Demo/Proposal): {hot}
- Outreach sent: {len(outreach)}, replies: {replies}, reply rate: {reply_rate}%
- Pipeline value: ${pipe_val:,.0f}
- Today's date: {datetime.now(timezone.utc).strftime('%a %d %b %Y')}

Give: 1) What's the biggest opportunity right now, 2) The #1 action to take today, 3) One warning or risk to watch."""
        return {"type": "text", "content": _complete(prompt)}

    if action == "lead_scoring":
        prompt = f"""You are a B2B sales coach for health tech. Score and prioritise these leads.

{_lead_lines(leads, 15)}

Format: Lead name | Score X/10 | Next action (1 sentence). Then give a 1-sentence overall recommendation."""
        return {"type": "text", "content": _complete(prompt, max_tokens=1500)}

    if action == "outreach_message":
        name = payload.get("name", "").strip()
        pain = payload.get("pain", "").strip()
        channel = payload.get("channel", "Cold email")
        prompt = f"""Write a personalised {channel} outreach message for a health tech growth consultant in Pakistan.

Prospect: {name}
Their situation / pain: {pain}

Rules:
- Under 150 words for email, shorter for DM
- One clear CTA (book a call or reply)
- Professional but warm, no hype
- Do not use placeholder brackets — write ready-to-send copy"""
        return {"type": "text", "content": _complete(prompt)}

    if action == "content_generate":
        topic = payload.get("topic", "").strip()
        fmt = payload.get("format", "LinkedIn post")
        tone = payload.get("tone", "Authority / expert")
        prompt = f"""Write a complete, publish-ready {fmt} for a health tech founder in Pakistan.

Topic / angle: {topic}
Tone: {tone}

Make it specific, valuable, and credible. Include a hook, body, and CTA. No placeholder text."""
        return {"type": "text", "content": _complete(prompt, max_tokens=2000)}

    if action == "content_ideas":
        prompt = """Generate exactly 5 content ideas for a health tech growth brand in Pakistan.

Return ONLY valid JSON array (no markdown):
[{"text": "hook or angle", "format": "LinkedIn post"}, ...]

Mix formats: LinkedIn post, Twitter/X thread, case study outline, newsletter intro, video hook.
Topics: clinics, telehealth, EMR, patient acquisition, founder lessons."""
        ideas = _complete_json(prompt)
        if not isinstance(ideas, list):
            raise ValueError("AI returned invalid ideas format")
        return {"type": "json", "content": ideas}

    if action == "offer_positioning":
        if not offers:
            raise ValueError("Add at least one offer before running AI analysis.")
        stack = "\n\n".join(
            f"Offer: {o.get('name')}\nICP: {o.get('who')}\nPromise: {o.get('outcome')}\n"
            f"Price: ${float(o.get('price') or 0):,.0f} ({o.get('type')})"
            for o in offers
        )
        prompt = f"""You are a positioning strategist for health tech offers in Pakistan.

Current offer stack:
{stack}

Analyse: 1) Which offer to lead with and why, 2) One pricing or packaging tweak, 3) Sharpest ICP focus for the next 14 days. Be concise and actionable (under 250 words)."""
        return {"type": "text", "content": _complete(prompt)}

    if action == "weekly_analysis":
        kpi_lines = "\n".join(
            f"- {k}: {v.get('actual', 0)} / {v.get('target', 0)}"
            for k, v in kpis.items()
        )
        notes = workspace.get("weeklyNotes") or []
        extra = (payload.get("reflection") or "").strip()
        note_lines = [f"- {n.get('text')}" for n in notes[-3:]]
        if extra:
            note_lines.append(f"- (draft) {extra}")
        note_text = (
            "\n".join(note_lines) if note_lines else "No reflections logged yet."
        )
        prompt = f"""You are a growth coach for a health tech founder in Pakistan. Weekly review:

KPIs:
{kpi_lines}

Leads: {len(leads)} | Outreach logged: {len(outreach)} | Reply rate: {reply_rate}%
Pipeline value: ${pipe_val:,.0f}

Recent reflections:
{note_text}

Give: 1) Honest score /10 for the week, 2) What worked, 3) What to fix, 4) Top 3 priorities for next week. Under 300 words."""
        return {"type": "text", "content": _complete(prompt, max_tokens=1500)}

    raise ValueError(f"Unknown AI action: {action}")
