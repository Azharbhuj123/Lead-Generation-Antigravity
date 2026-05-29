import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchDashboard, runAiAction } from '../services/api';
import { queryKeys } from './queryKeys';
import { useSettingsBundle } from './useSettingsBundle';
import {
  formatAiErrorMessage,
  isAiErrorContent,
} from '../utils/aiErrors';

function deriveDashboardView(data) {
  const pipelineStages = data?.pipelineStages ?? [];
  const maxStageCount =
    data?.maxStageCount ??
    Math.max(1, ...pipelineStages.map((s) => s.count ?? 0));

  return {
    dashboard: data ?? null,
    hero: data?.hero ?? null,
    metrics: data?.metrics ?? [],
    insights: data?.insights ?? [],
    priorities: data?.priorities ?? [],
    setupHealth: data?.setupHealth ?? null,
    pipelineStages,
    recentActivity: data?.recentActivity ?? [],
    buildPlan: data?.sprintWeeks ?? [],
    hotLeadCount: data?.hero?.hotLeadCount ?? 0,
    maxStageCount,
  };
}

/** Cached dashboard payload from `/v3/dashboard`. */
export function useDashboardQuery(options = {}) {
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: fetchDashboard,
    staleTime: 30_000,
    ...options,
  });
}

/** Dashboard data + AI settings used on the dashboard page. */
export function useDashboardPage() {
  const dashboardQuery = useDashboardQuery();
  const settingsQuery = useSettingsBundle();

  const view = useMemo(
    () => deriveDashboardView(dashboardQuery.data),
    [dashboardQuery.data]
  );

  const agents = settingsQuery.data?.agents ?? [];
  const aiReady = settingsQuery.data?.aiReady ?? false;
  const aiProvider = settingsQuery.data?.activeProvider ?? 'anthropic';
  const aiModel = settingsQuery.data?.activeModel ?? '';

  const isLoading = dashboardQuery.isLoading || settingsQuery.isLoading;
  const isFetching = dashboardQuery.isFetching || settingsQuery.isFetching;
  const error =
    dashboardQuery.error?.message || settingsQuery.error?.message || null;

  const refetchAll = async () => {
    await Promise.all([dashboardQuery.refetch(), settingsQuery.refetch()]);
  };

  return {
    ...view,
    agents,
    aiReady,
    aiProvider,
    aiModel,
    isLoading,
    isFetching,
    error,
    refetchAll,
    dashboardQuery,
    settingsQuery,
  };
}

const DAILY_BRIEF_LABEL = 'AI daily brief';

/**
 * Daily brief mutation — invalidates dashboard/workspace cache when AI persists results.
 * Pass `onModalUpdate` to drive the shared AI modal (from AppContext).
 */
export function useDailyBriefMutation({ aiProvider, aiModel, onModalUpdate } = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      runAiAction('daily_brief', {}, {
        provider: aiProvider,
        model: aiModel || undefined,
      }),
    onMutate: () => {
      onModalUpdate?.({
        open: true,
        label: DAILY_BRIEF_LABEL,
        content: '',
        loading: true,
        error: false,
      });
    },
    onSuccess: async (result) => {
      if (result.persisted) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
          queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
        ]);
      }

      let displayContent = result.content;
      if (typeof displayContent === 'string') {
        displayContent = formatAiErrorMessage(displayContent);
      }

      onModalUpdate?.({
        open: true,
        label: DAILY_BRIEF_LABEL,
        content:
          typeof displayContent === 'string'
            ? displayContent
            : displayContent != null
              ? String(displayContent)
              : '',
        loading: false,
        error: isAiErrorContent(displayContent, false),
      });
    },
    onError: (err) => {
      const content = formatAiErrorMessage(
        err.message || 'AI request failed. Check Settings → AI Agent.'
      );
      onModalUpdate?.({
        open: true,
        label: DAILY_BRIEF_LABEL,
        content,
        loading: false,
        error: true,
      });
    },
  });
}
