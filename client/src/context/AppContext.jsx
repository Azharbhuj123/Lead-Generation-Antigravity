import { createContext, useContext, useMemo, useState } from 'react';
import {
  BUILD_PLAN,
  INITIAL_STATE,
  PIPELINE_STAGES,
  STAGE_ORDER,
} from '../data/constants';
import { askClaude, askClaudeJson } from '../services/claude';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [state, setState] = useState(INITIAL_STATE);

  const stats = useMemo(() => {
    const { leads, outreach } = state;
    const replies = outreach.filter(
      (o) => o.status === 'Replied' || o.status === 'Meeting booked'
    ).length;
    const pipeVal = leads
      .filter((l) => l.stage !== 'Closed Lost')
      .reduce((a, l) => a + (Number(l.value) || 0), 0);
    const replyRate = outreach.length
      ? Math.round((replies / outreach.length) * 100)
      : 0;

    return { replies, pipeVal, replyRate };
  }, [state.leads, state.outreach]);

  const addLead = (lead) => {
    setState((s) => ({
      ...s,
      leads: [...s.leads, { ...lead, id: s.nextId, added: Date.now() }],
      nextId: s.nextId + 1,
    }));
  };

  const advanceLead = (id) => {
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => {
        if (l.id !== id) return l;
        const i = STAGE_ORDER.indexOf(l.stage);
        if (i < STAGE_ORDER.length - 1) {
          return { ...l, stage: STAGE_ORDER[i + 1] };
        }
        return l;
      }),
    }));
  };

  const removeLead = (id) => {
    setState((s) => ({ ...s, leads: s.leads.filter((l) => l.id !== id) }));
  };

  const addOutreach = (entry) => {
    setState((s) => ({
      ...s,
      outreach: [...s.outreach, { ...entry, id: s.nextId, ts: Date.now() }],
      nextId: s.nextId + 1,
    }));
  };

  const removeOutreach = (id) => {
    setState((s) => ({
      ...s,
      outreach: s.outreach.filter((o) => o.id !== id),
    }));
  };

  const addContentIdea = (idea) => {
    setState((s) => ({
      ...s,
      customContent: [...s.customContent, idea],
    }));
  };

  const removeCustomIdea = (index) => {
    setState((s) => ({
      ...s,
      customContent: s.customContent.filter((_, i) => i !== index),
    }));
  };

  const appendAiIdeas = (ideas) => {
    setState((s) => ({ ...s, aiIdeas: [...s.aiIdeas, ...ideas] }));
  };

  const addOffer = (offer) => {
    setState((s) => ({
      ...s,
      offers: [...s.offers, { ...offer, id: s.nextId, featured: false }],
      nextId: s.nextId + 1,
    }));
  };

  const removeOffer = (index) => {
    setState((s) => ({
      ...s,
      offers: s.offers.filter((_, i) => i !== index),
    }));
  };

  const updateKpi = (key, target, actual) => {
    setState((s) => {
      const kpis = { ...s.kpis };
      if (!kpis[key]) kpis[key] = { target: 0, actual: 0 };
      if (target !== '') kpis[key] = { ...kpis[key], target: Number(target) };
      if (actual !== '') kpis[key] = { ...kpis[key], actual: Number(actual) };
      return { ...s, kpis };
    });
  };

  const saveWeeklyNote = (text) => {
    setState((s) => ({
      ...s,
      weeklyNotes: [...s.weeklyNotes, { text, ts: Date.now() }],
    }));
  };

  const pipelineStages = useMemo(() => {
    return PIPELINE_STAGES.map((stage) => {
      const items = state.leads.filter((l) => l.stage === stage);
      const value = items.reduce((a, l) => a + (Number(l.value) || 0), 0);
      return { stage, count: items.length, value };
    });
  }, [state.leads]);

  const recentActivity = useMemo(() => {
    const all = [
      ...state.outreach.map((o) => ({
        ts: o.ts,
        text: `Outreach to ${o.name} via ${o.channel} — ${o.status}`,
        dot: 'act-blue',
      })),
      ...state.leads.map((l) => ({
        ts: l.added,
        text: `Lead added: ${l.name} (${l.stage})${l.value ? ` $${Number(l.value).toLocaleString()}` : ''}`,
        dot: 'act-green',
      })),
    ];
    return all.sort((a, b) => b.ts - a.ts).slice(0, 6);
  }, [state.leads, state.outreach]);

  const todayActions = useMemo(() => {
    const followUps = state.outreach
      .filter((o) => o.status === 'Sent')
      .slice(0, 2);
    const remaining = Math.max(0, 10 - state.outreach.length);
    return { followUps, remaining };
  }, [state.outreach]);

  const hotLeadCount = state.leads.filter((l) =>
    ['Interested', 'Demo', 'Proposal'].includes(l.stage)
  ).length;

  const value = {
    activeTab,
    setActiveTab,
    state,
    stats,
    pipelineStages,
    recentActivity,
    todayActions,
    hotLeadCount,
    buildPlan: BUILD_PLAN,
    addLead,
    advanceLead,
    removeLead,
    addOutreach,
    removeOutreach,
    addContentIdea,
    removeCustomIdea,
    appendAiIdeas,
    addOffer,
    removeOffer,
    updateKpi,
    saveWeeklyNote,
    askClaude,
    askClaudeJson,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
