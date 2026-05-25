from datetime import datetime, timezone

from src.config import APP_VERSION
from src.data.workspace_defaults import (
    BUILD_PLAN,
    HOT_STAGES,
    OUTREACH_DAILY_TARGET,
    PIPELINE_STAGES,
)


def _pct(actual, target):
    if not target or target <= 0:
        return 0
    return min(100, round((actual / target) * 100))


def build_dashboard(workspace: dict) -> dict:
    all_leads = workspace.get("leads") or []
    leads = [
        l
        for l in all_leads
        if (l.get("review_status") or "approved") == "approved"
    ]
    outreach = workspace.get("outreach") or []
    kpis = workspace.get("kpis") or {}

    replies = sum(
        1 for o in outreach if o.get("status") in ("Replied", "Meeting booked")
    )
    outreach_sent = len(outreach)
    reply_rate = round((replies / outreach_sent) * 100) if outreach_sent else 0
    pipe_val = sum(
        float(l.get("value") or 0)
        for l in leads
        if l.get("stage") != "Closed Lost"
    )
    hot_lead_count = sum(1 for l in leads if l.get("stage") in HOT_STAGES)

    pipeline_stages = []
    max_count = 1
    for stage in PIPELINE_STAGES:
        items = [l for l in leads if l.get("stage") == stage]
        count = len(items)
        value = sum(float(l.get("value") or 0) for l in items)
        max_count = max(max_count, count)
        pipeline_stages.append({"stage": stage, "count": count, "value": value})

    recent_activity = []
    for o in outreach[:20]:
        recent_activity.append(
            {
                "ts": o.get("ts"),
                "text": f"Outreach to {o.get('name')} via {o.get('channel')} — {o.get('status')}",
                "dot": "act-blue",
            }
        )
    for l in leads[:20]:
        val = l.get("value") or 0
        val_str = f" ${float(val):,.0f}" if val else ""
        recent_activity.append(
            {
                "ts": l.get("added"),
                "text": f"Lead added: {l.get('name')} ({l.get('stage')}){val_str}",
                "dot": "act-green",
            }
        )
    recent_activity.sort(key=lambda x: x.get("ts") or 0, reverse=True)
    recent_activity = recent_activity[:6]

    follow_ups = [
        o for o in outreach if o.get("status") == "Sent"
    ][:2]
    remaining = max(0, OUTREACH_DAILY_TARGET - outreach_sent)
    outreach_progress = min(
        100, round((outreach_sent / OUTREACH_DAILY_TARGET) * 100)
    )

    priorities = [
        {
            "id": "outreach",
            "icon": "send",
            "tone": "amber",
            "title": f"Send {remaining} outreach messages",
            "sub": f"Daily target: {OUTREACH_DAILY_TARGET} messages · {outreach_sent} logged so far",
            "progress": outreach_progress,
        },
        *[
            {
                "id": f"fu-{f.get('id')}",
                "icon": "target",
                "tone": "blue",
                "title": f"Follow up: {f.get('name')}",
                "sub": "3-day follow-up window is open",
            }
            for f in follow_ups
        ],
        {
            "id": "content",
            "icon": "sparkles",
            "tone": "green",
            "title": "Publish 1 content piece",
            "sub": "Consistency drives inbound leads",
        },
    ]

    leads_kpi = kpis.get("Leads generated", {})
    outreach_kpi = kpis.get("Outreach sent", {})
    demos_kpi = kpis.get("Demos booked", {})
    deals_kpi = kpis.get("Deals closed", {})
    content_kpi = kpis.get("Content published", {})

    sprint_weeks = []
    week_targets = [
        _pct(leads_kpi.get("actual", len(leads)), max(leads_kpi.get("target", 40), 1)),
        _pct(outreach_kpi.get("actual", outreach_sent), max(outreach_kpi.get("target", 30), 1)),
        _pct(demos_kpi.get("actual", 0), max(demos_kpi.get("target", 3), 1)),
        _pct(deals_kpi.get("actual", 0), max(deals_kpi.get("target", 2), 1)),
    ]
    for i, plan in enumerate(BUILD_PLAN):
        sprint_weeks.append(
            {
                **plan,
                "prog": week_targets[i] if i < len(week_targets) else 0,
            }
        )

    return {
        "version": APP_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "metrics": [
            {
                "id": "leads",
                "icon": "users",
                "label": "Total leads",
                "value": str(len(leads)),
                "sub": "Active in pipeline",
                "tone": "accent",
            },
            {
                "id": "outreach",
                "icon": "send",
                "label": "Outreach sent",
                "value": str(outreach_sent),
                "sub": "Messages logged",
                "tone": "blue",
            },
            {
                "id": "reply",
                "icon": "activity",
                "label": "Reply rate",
                "value": f"{reply_rate}%",
                "sub": f"{replies} positive replies",
                "tone": "",
            },
            {
                "id": "pipe",
                "icon": "dollar-sign",
                "label": "Pipeline value",
                "value": f"${pipe_val:,.0f}",
                "sub": "Excludes closed lost",
                "tone": "accent",
            },
        ],
        "stats": {
            "replies": replies,
            "pipeVal": pipe_val,
            "replyRate": reply_rate,
            "outreachSent": outreach_sent,
            "outreachDailyTarget": OUTREACH_DAILY_TARGET,
            "outreachProgress": outreach_progress,
            "remainingOutreach": remaining,
        },
        "hero": {
            "leadCount": len(leads),
            "hotLeadCount": hot_lead_count,
            "tagline": "Growth OS · HealthTech",
        },
        "pipelineStages": pipeline_stages,
        "maxStageCount": max_count,
        "recentActivity": recent_activity,
        "priorities": priorities,
        "sprintWeeks": sprint_weeks,
        "contentPublished": int(content_kpi.get("actual", 0)),
        "contentTarget": int(content_kpi.get("target", 20)),
    }
