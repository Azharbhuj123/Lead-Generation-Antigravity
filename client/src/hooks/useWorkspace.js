import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { INITIAL_STATE } from '../data/constants';
import { fetchDashboard, fetchWorkspace } from '../services/api';
import { queryKeys } from './queryKeys';

export function workspaceToState(workspace) {
  if (!workspace) return INITIAL_STATE;
  return {
    ...INITIAL_STATE,
    leads: workspace.leads,
    outreach: workspace.outreach,
    offers: workspace.offers,
    kpis: workspace.kpis,
    weeklyNotes: workspace.weeklyNotes,
    customContent: workspace.customContent,
    aiIdeas: workspace.aiIdeas,
    contentIdeas: workspace.contentIdeas ?? [],
  };
}

export function useWorkspaceQuery(options = {}) {
  return useQuery({
    queryKey: queryKeys.workspace,
    queryFn: fetchWorkspace,
    staleTime: 30_000,
    ...options,
  });
}

export function useDashboardQuery(options = {}) {
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: fetchDashboard,
    staleTime: 30_000,
    ...options,
  });
}

/** Workspace + dashboard queries shared across Leads, Outreach, Content, Offers, Tracker. */
export function useWorkspacePage() {
  const workspaceQuery = useWorkspaceQuery();
  const dashboardQuery = useDashboardQuery();

  const state = useMemo(
    () => workspaceToState(workspaceQuery.data),
    [workspaceQuery.data]
  );

  const dashboard = dashboardQuery.data ?? null;

  const stats = useMemo(() => {
    if (dashboard?.stats) return dashboard.stats;
    const { leads, outreach } = state;
    const replies = outreach.filter((o) =>
      ['Replied', 'Meeting booked'].includes(o.status)
    ).length;
    const pipeVal = leads
      .filter((l) => l.stage !== 'Closed Lost')
      .reduce((a, l) => a + (Number(l.value) || 0), 0);
    const replyRate = outreach.length
      ? Math.round((replies / outreach.length) * 100)
      : 0;
    return { replies, pipeVal, replyRate };
  }, [dashboard, state.leads, state.outreach]);

  const hotLeadCount = dashboard?.hero?.hotLeadCount ?? 0;
  const buildPlan = dashboard?.sprintWeeks ?? [];

  const isLoading = workspaceQuery.isLoading || dashboardQuery.isLoading;
  const isFetching = workspaceQuery.isFetching || dashboardQuery.isFetching;
  const error =
    workspaceQuery.error?.message || dashboardQuery.error?.message || null;

  const refetchAll = async () => {
    await Promise.all([workspaceQuery.refetch(), dashboardQuery.refetch()]);
  };

  return {
    state,
    dashboard,
    stats,
    hotLeadCount,
    buildPlan,
    isLoading,
    isFetching,
    error,
    refetchAll,
    workspaceQuery,
    dashboardQuery,
  };
}
