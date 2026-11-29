/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  DollarSign,
  Globe,
  Layers,
  LayoutDashboard,
  Menu,
  Play,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type {User as SupabaseAuthUser} from '@supabase/supabase-js';
import type {
  CalendarItem,
  Channel,
  CoachChatMessage,
  ContentStatus,
  GeneratedScript,
  GrowthCoachReport,
  Language,
  MonetizationStrategy,
  NavSection,
  ReminderItem,
  SavedScript,
  SeoResult,
  TaskItem,
  UserProfile,
  WorkspaceState,
} from './types';
import {normalizeContentStatus} from './types';
import {translations} from './i18n';
import {
  buildBlankChannelData,
  createInitialWorkspace,
  isLegacyDemoTask,
  sanitizeLegacyDemoWorkspace,
} from './data/demoData';
import {api} from './lib/api';
import {isSupabaseConfigured, isValidUuid, sanitizeExternalUrl, supabase} from './lib/supabase';
import {
  bulkInsertContentCalendar,
  createCompetitorAnalysis,
  createContentCalendarEntry,
  createKeywordResearchProject,
  createSeoProject,
  createThumbnailProject,
  createVideoIdea,
  deleteCompetitorAnalysis,
  deleteContentCalendarEntriesByIds,
  deleteContentCalendarEntry,
  deleteKeywordResearchProject,
  deleteSeoProject,
  deleteThumbnailProject,
  deleteVideoIdea,
  fetchAllSupabaseData,
  fetchRecentActivities,
  fetchVideoIdeas,
  logUserActivity,
  saveWorkspaceSection,
  updateContentCalendarItem,
  updateContentCalendarStatus,
  updateKeywordResearchProject,
  updateSeoProject,
  updateThumbnailProjectStatus,
  updateVideoIdeaStatus,
  upsertProfile,
  type DbCompetitorAnalysis,
  type DbContentCalendarItem,
  type DbKeywordResearchProject,
  type DbProfile,
  type DbSeoProject,
  type DbThumbnailProject,
  type DbUserActivity,
  type DbVideoIdea,
  type WorkspaceCloudSections,
  type WorkspaceSyncSection,
} from './lib/supabaseDb';
import {ChannelAvatar} from './components/ChannelAvatar';
import {AuthModal} from './components/AuthModal';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {DashboardView} from './views/DashboardView';
import {SeoAssistantView} from './views/SeoAssistantView';
import {ContentPlannerView} from './views/ContentPlannerView';
import {TaskManagerView} from './views/TaskManagerView';
import {RemindersView} from './views/RemindersView';
import {MonetizationView} from './views/MonetizationView';
import {GrowthCoachView} from './views/GrowthCoachView';
import {ChannelsView} from './views/ChannelsView';

const DEMO_STORAGE_KEY = 'yt_growth_demo_workspace_v1';
const TASKS_STORAGE_KEY = 'yt_growth_tasks_v1';
const LANG_STORAGE_KEY = 'yt_growth_lang_v1';

function loadInitialLang(): Language {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'bn') return saved;
  } catch {
    // ignore storage errors
  }
  return 'bn';
}

function normalizeWorkspace(ws: WorkspaceState): WorkspaceState {
  return {
    ...ws,
    calendarItems: Array.isArray(ws.calendarItems)
      ? ws.calendarItems.map((ci) => ({
          ...ci,
          status: normalizeContentStatus(ci.status),
        }))
      : [],
  };
}

function loadSavedTasks(): TaskItem[] | null {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as TaskItem[];
    }
  } catch {
    // ignore corrupted localStorage
  }
  return null;
}

function saveTasksToLocalStorage(tasks: TaskItem[]): void {
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // ignore quota errors
  }
}

function loadInitialWorkspace(lang: Language): WorkspaceState {
  let base: WorkspaceState = createInitialWorkspace(lang);
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (Array.isArray(parsed.channels) && parsed.channels.length > 0) {
        base = sanitizeLegacyDemoWorkspace(parsed, lang);
      }
    }
  } catch {
    // fallback to clean initial workspace
  }

  const normalized = normalizeWorkspace(base);
  const persistedTasks = loadSavedTasks();
  if (persistedTasks) {
    const validIds = new Set(normalized.channels.map((c) => c.id));
    const cleanedTasks = persistedTasks.filter(
      (tk) => !isLegacyDemoTask(tk) && validIds.has(tk.channelId),
    );
    return {...normalized, tasks: cleanedTasks};
  }
  return normalized;
}

function mapSupabaseUser(authUser: SupabaseAuthUser, profile?: DbProfile | null): UserProfile {
  const metaName =
    typeof authUser.user_metadata?.full_name === 'string'
      ? authUser.user_metadata.full_name
      : undefined;
  return {
    id: authUser.id,
    name: profile?.full_name || metaName || authUser.email?.split('@')[0] || 'Creator',
    email: authUser.email || '',
    createdAt: authUser.created_at || new Date().toISOString(),
  };
}

function serializeCalendarNotes(item: {
  channelId: string;
  day?: number;
  topic?: string;
  hook?: string;
  cta?: string;
  targetKeyword?: string;
  script?: GeneratedScript;
}): string {
  return JSON.stringify({
    channelId: item.channelId,
    ...(typeof item.day === 'number' ? {day: item.day} : {}),
    topic: item.topic ?? '',
    hook: item.hook ?? '',
    cta: item.cta ?? '',
    targetKeyword: item.targetKeyword ?? '',
    ...(item.script ? {script: item.script} : {}),
  });
}

function mapDbCalendarToUi(
  rows: DbContentCalendarItem[],
  fallbackChannelId: string,
  validChannelIds?: Set<string>,
): CalendarItem[] {
  const dayCountByChannel = new Map<string, number>();
  return rows.map((row, idx) => {
    const dt = row.scheduled_at ? new Date(row.scheduled_at) : new Date();
    const dateLabel = Number.isNaN(dt.getTime())
      ? `Day ${idx + 1}`
      : dt.toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
    let resolvedChannelId = fallbackChannelId;
    let parsedDay: number | undefined;
    let topic = row.notes || '';
    let hook = '';
    let cta = '';
    let targetKeyword = row.platform || 'youtube';
    let script: GeneratedScript | undefined;

    if (row.notes && row.notes.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(row.notes) as {
          channelId?: string;
          day?: number;
          topic?: string;
          hook?: string;
          cta?: string;
          targetKeyword?: string;
          script?: GeneratedScript;
        };
        if (
          typeof parsed.channelId === 'string' &&
          parsed.channelId.trim() &&
          (!validChannelIds || validChannelIds.has(parsed.channelId.trim()))
        ) {
          resolvedChannelId = parsed.channelId.trim();
        }
        if (typeof parsed.day === 'number' && Number.isFinite(parsed.day) && parsed.day > 0) {
          parsedDay = parsed.day;
        }
        topic = parsed.topic ?? '';
        hook = parsed.hook ?? '';
        cta = parsed.cta ?? '';
        targetKeyword = parsed.targetKeyword ?? targetKeyword;
        if (parsed.script && typeof parsed.script === 'object' && typeof parsed.script.title === 'string') {
          script = parsed.script;
        }
      } catch {
        // plain text note
      }
    }

    const nextChannelDay = (dayCountByChannel.get(resolvedChannelId) ?? 0) + 1;
    dayCountByChannel.set(resolvedChannelId, nextChannelDay);
    const isLong = (row.content_type ?? '').toLowerCase().includes('long');

    return {
      id: row.id,
      channelId: resolvedChannelId,
      day: parsedDay ?? nextChannelDay,
      dateLabel,
      format: isLong ? 'long' : 'short',
      title: row.title,
      topic: topic || row.title,
      hook: hook || (row.notes && !row.notes.trim().startsWith('{') ? row.notes : '—'),
      cta: cta || 'Subscribe for more!',
      targetKeyword,
      status: normalizeContentStatus(row.status ?? undefined),
      ...(script ? {script} : {}),
    };
  });
}

export default function App() {
  const [lang, setLang] = useState<Language>(loadInitialLang);
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    loadInitialWorkspace(loadInitialLang()),
  );
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [channelMenuOpen, setChannelMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Supabase Auth & Database state
  const [user, setUser] = useState<UserProfile | null>(null);
  const [dbProfile, setDbProfile] = useState<DbProfile | null>(null);
  const [dbSeoProjects, setDbSeoProjects] = useState<DbSeoProject[]>([]);
  const [dbThumbnails, setDbThumbnails] = useState<DbThumbnailProject[]>([]);
  const [dbKeywords, setDbKeywords] = useState<DbKeywordResearchProject[]>([]);
  const [dbVideoIdeas, setDbVideoIdeas] = useState<DbVideoIdea[]>([]);
  const [dbCalendar, setDbCalendar] = useState<DbContentCalendarItem[]>([]);
  const [dbCompetitors, setDbCompetitors] = useState<DbCompetitorAnalysis[]>([]);
  const [dbActivities, setDbActivities] = useState<DbUserActivity[]>([]);
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Keep synchronous ref to latest workspace to avoid stale closures during cloud sync
  const workspaceRef = useRef<WorkspaceState>(workspace);
  workspaceRef.current = workspace;

  const updateWorkspaceSync = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState): WorkspaceState => {
      const next = updater(workspaceRef.current);
      workspaceRef.current = next;
      setWorkspace(next);
      return next;
    },
    [],
  );

  // Active in-app reminder toast
  const [activeToast, setActiveToast] = useState<{title: string; body: string} | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const t = translations[lang];

  const activeChannel = useMemo(() => {
    return (
      workspace.channels.find((c) => c.id === workspace.activeChannelId) ?? workspace.channels[0]
    );
  }, [workspace.channels, workspace.activeChannelId]);

  const channelTasks = useMemo(
    () => workspace.tasks.filter((tk) => tk.channelId === activeChannel.id),
    [workspace.tasks, activeChannel.id],
  );
  const channelReminders = useMemo(
    () => workspace.reminders.filter((r) => r.channelId === activeChannel.id),
    [workspace.reminders, activeChannel.id],
  );
  const channelCalendar = useMemo(
    () => workspace.calendarItems.filter((c) => c.channelId === activeChannel.id),
    [workspace.calendarItems, activeChannel.id],
  );
  const channelSeoHistory = useMemo(
    () => workspace.seoHistory.filter((s) => s.channelId === activeChannel.id),
    [workspace.seoHistory, activeChannel.id],
  );
  const channelStrategy = workspace.monetizationStrategies[activeChannel.id];
  const channelCoachReport = workspace.coachReports[activeChannel.id];
  const channelCoachChat = useMemo(
    () => workspace.coachChats?.[activeChannel.id] ?? [],
    [workspace.coachChats, activeChannel.id],
  );
  const channelSavedScripts = useMemo(
    () => (workspace.savedScripts ?? []).filter((sc) => sc.channelId === activeChannel.id),
    [workspace.savedScripts, activeChannel.id],
  );

  const refreshActivities = useCallback(async (userId: string) => {
    const latest = await fetchRecentActivities(userId);
    setDbActivities(latest);
  }, []);

  const persistSectionToCloud = useCallback(
    async <K extends WorkspaceSyncSection>(
      userId: string | undefined,
      section: K,
      payload: NonNullable<WorkspaceCloudSections[K]>,
      rethrow = false,
    ): Promise<void> => {
      if (!userId) return;
      setSyncState('saving');
      setSyncError(null);
      try {
        await saveWorkspaceSection(userId, section, payload);
        setSyncState('saved');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : `Failed to sync ${section} to Supabase.`;
        setSyncState('idle');
        setSyncError(`Supabase sync error (${section}): ${msg}`);
        if (rethrow) throw err;
      }
    },
    [],
  );

  const hydrateSupabaseForUser = useCallback(
    async (authUser: SupabaseAuthUser) => {
      setSyncState('saving');
      setSyncError(null);
      try {
        const bundle = await fetchAllSupabaseData(authUser.id);
        let profile = bundle.profile;
        if (!profile) {
          const metaName =
            typeof authUser.user_metadata?.full_name === 'string'
              ? authUser.user_metadata.full_name
              : authUser.email?.split('@')[0] || 'Creator';
          const metaChannel =
            typeof authUser.user_metadata?.channel_name === 'string'
              ? authUser.user_metadata.channel_name
              : null;
          profile = await upsertProfile(authUser.id, {
            full_name: metaName,
            channel_name: metaChannel,
          }).catch(() => null);
        }

        setDbProfile(profile);
        setUser(mapSupabaseUser(authUser, profile));
        setDbSeoProjects(bundle.seoProjects);
        setDbThumbnails(bundle.thumbnailProjects);
        setDbKeywords(bundle.keywordProjects);
        setDbVideoIdeas(bundle.videoIdeas);
        setDbCalendar(bundle.contentCalendar);
        setDbCompetitors(bundle.competitorAnalyses);
        setDbActivities(bundle.activities);

        if (bundle.loadErrors.length > 0) {
          setSyncError(`Supabase load warning: ${bundle.loadErrors.join(' | ')}`);
        }

        const ws = bundle.workspaceSections;
        const currentLocal = workspaceRef.current;

        // 1. Resolve Channels + Active Channel (Supabase authoritative when present)
        let resolvedChannels: Channel[] =
          ws.channels && ws.channels.channels.length > 0
            ? ws.channels.channels
            : currentLocal.channels;

        if (profile?.channel_name?.trim()) {
          const savedChannelName = profile.channel_name.trim();
          resolvedChannels = resolvedChannels.map((ch) =>
            ch.id === 'ch_primary' && !ch.name.trim() ? {...ch, name: savedChannelName} : ch,
          );
        }

        const validChannelIds = new Set(resolvedChannels.map((c) => c.id));
        const preferredActiveId =
          ws.channels?.activeChannelId && validChannelIds.has(ws.channels.activeChannelId)
            ? ws.channels.activeChannelId
            : validChannelIds.has(currentLocal.activeChannelId)
              ? currentLocal.activeChannelId
              : resolvedChannels[0].id;

        // 2. Resolve Tasks, Reminders, Monetization, Coach (Report + Chat), Scripts
        const resolvedTasks = ws.tasks
          ? ws.tasks.tasks.filter((tk) => validChannelIds.has(tk.channelId))
          : currentLocal.tasks.filter((tk) => validChannelIds.has(tk.channelId));

        const resolvedReminders = ws.reminders
          ? ws.reminders.reminders.filter((r) => validChannelIds.has(r.channelId))
          : currentLocal.reminders.filter((r) => validChannelIds.has(r.channelId));

        const resolvedStrategies: Record<string, MonetizationStrategy> = ws.monetization
          ? ws.monetization.monetizationStrategies
          : currentLocal.monetizationStrategies;

        const resolvedCoachReports: Record<string, GrowthCoachReport> = ws.coach
          ? ws.coach.coachReports
          : currentLocal.coachReports;

        const resolvedCoachChats: Record<string, CoachChatMessage[]> = ws.coach
          ? ws.coach.coachChats
          : currentLocal.coachChats ?? {};

        const resolvedSavedScripts: SavedScript[] = ws.scripts
          ? ws.scripts.savedScripts.filter((sc) => validChannelIds.has(sc.channelId))
          : (currentLocal.savedScripts ?? []).filter((sc) => validChannelIds.has(sc.channelId));

        // 3. Resolve 30-Day Content Calendar from Supabase content_calendar table
        const mappedCalendar =
          bundle.contentCalendar.length > 0
            ? mapDbCalendarToUi(bundle.contentCalendar, preferredActiveId, validChannelIds)
            : [];

        const nextWorkspace: WorkspaceState = {
          ...currentLocal,
          channels: resolvedChannels,
          activeChannelId: preferredActiveId,
          tasks: resolvedTasks,
          reminders: resolvedReminders,
          calendarItems: mappedCalendar,
          monetizationStrategies: resolvedStrategies,
          coachReports: resolvedCoachReports,
          coachChats: resolvedCoachChats,
          savedScripts: resolvedSavedScripts,
        };

        workspaceRef.current = nextWorkspace;
        setWorkspace(nextWorkspace);
        saveTasksToLocalStorage(resolvedTasks);

        // First-time migration: if cloud snapshots don't exist yet but local workspace has user data, push them up so refresh preserves everything
        const seedPromises: Promise<void>[] = [];
        if (!ws.channels) {
          seedPromises.push(
            saveWorkspaceSection(authUser.id, 'channels', {
              channels: resolvedChannels,
              activeChannelId: preferredActiveId,
            }),
          );
        }
        if (!ws.tasks && resolvedTasks.length > 0) {
          seedPromises.push(saveWorkspaceSection(authUser.id, 'tasks', {tasks: resolvedTasks}));
        }
        if (!ws.reminders && resolvedReminders.length > 0) {
          seedPromises.push(
            saveWorkspaceSection(authUser.id, 'reminders', {reminders: resolvedReminders}),
          );
        }
        if (!ws.monetization && Object.keys(resolvedStrategies).length > 0) {
          seedPromises.push(
            saveWorkspaceSection(authUser.id, 'monetization', {
              monetizationStrategies: resolvedStrategies,
            }),
          );
        }
        if (
          !ws.coach &&
          (Object.keys(resolvedCoachReports).length > 0 ||
            Object.keys(resolvedCoachChats).length > 0)
        ) {
          seedPromises.push(
            saveWorkspaceSection(authUser.id, 'coach', {
              coachReports: resolvedCoachReports,
              coachChats: resolvedCoachChats,
            }),
          );
        }
        if (!ws.scripts && resolvedSavedScripts.length > 0) {
          seedPromises.push(
            saveWorkspaceSection(authUser.id, 'scripts', {savedScripts: resolvedSavedScripts}),
          );
        }

        if (seedPromises.length > 0) {
          await Promise.all(seedPromises).catch((seedErr) => {
            setSyncError(
              seedErr instanceof Error
                ? `Initial Supabase sync failed: ${seedErr.message}`
                : 'Initial Supabase sync failed.',
            );
          });
        }

        setSyncState('saved');
      } catch (err) {
        setUser(mapSupabaseUser(authUser, null));
        setSyncState('idle');
        setSyncError(
          err instanceof Error
            ? `Failed to load saved data from Supabase: ${err.message}`
            : 'Failed to load saved data from Supabase.',
        );
      }
    },
    [],
  );

  // Initialize & subscribe to Supabase Auth session
  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({data}) => {
        if (!mounted) return;
        if (data.session?.user) {
          hydrateSupabaseForUser(data.session.user);
        }
      })
      .catch(() => {});

    const {data: authListener} = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        hydrateSupabaseForUser(session.user);
      } else {
        setUser(null);
        setDbProfile(null);
        setDbSeoProjects([]);
        setDbThumbnails([]);
        setDbKeywords([]);
        setDbVideoIdeas([]);
        setDbCalendar([]);
        setDbCompetitors([]);
        setDbActivities([]);
        setSyncState('idle');
        setSyncError(null);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [hydrateSupabaseForUser]);

  // Sync HTML lang attribute & save preference
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Check server Gemini AI availability on mount
  useEffect(() => {
    let active = true;
    api
      .getHealth()
      .then((res) => {
        if (active) setAiConfigured(Boolean(res.aiConfigured));
      })
      .catch(() => {
        if (active) setAiConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // Always persist tasks in browser localStorage as offline cache
  useEffect(() => {
    saveTasksToLocalStorage(workspace.tasks);
  }, [workspace.tasks]);

  // Persist local workspace snapshot in browser storage as fast offline cache
  useEffect(() => {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // ignore quota errors
    }
  }, [workspace]);

  // Trigger real Browser Notification (when granted) + in-app toast banner
  const triggerReminderAlert = useCallback((title: string, body: string) => {
    setActiveToast({title, body});
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
        });
      } catch {
        // Fallback to in-app toast already shown
      }
    }
  }, []);

  // Poll reminders every 30s to alert when due
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      for (const rem of workspace.reminders) {
        if (rem.completed || notifiedIdsRef.current.has(rem.id)) continue;
        const dueAt = Date.parse(rem.scheduledAt);
        if (!Number.isNaN(dueAt) && dueAt <= now && now - dueAt < 1000 * 60 * 15) {
          notifiedIdsRef.current.add(rem.id);
          const ch = workspace.channels.find((c) => c.id === rem.channelId);
          triggerReminderAlert(
            `${ch ? `${ch.name} — ` : ''}${rem.title}`,
            rem.note || t.reminders.dueNow,
          );
        }
      }
    };

    const interval = setInterval(checkDue, 30_000);
    return () => clearInterval(interval);
  }, [workspace.reminders, workspace.channels, triggerReminderAlert, t.reminders.dueNow]);

  // Auto-dismiss toast after 8s
  useEffect(() => {
    if (!activeToast) return;
    const timer = setTimeout(() => setActiveToast(null), 8000);
    return () => clearTimeout(timer);
  }, [activeToast]);

  // Supabase table handlers
  const handleCreateSeoProject = async (payload: {
    title: string;
    target_keyword?: string | null;
    secondary_keywords?: string[];
    target_language?: string | null;
    status?: string;
    seo_score?: number | null;
    notes?: string | null;
  }) => {
    if (!user) return null;
    setSyncState('saving');
    try {
      const created = await createSeoProject(user.id, payload);
      setDbSeoProjects((prev) => [created, ...prev]);
      refreshActivities(user.id);
      setSyncState('saved');
      return created;
    } catch (err) {
      setSyncState('idle');
      throw err;
    }
  };

  const handleUpdateSeoProjectStatus = async (id: string, status: string) => {
    if (!user) return;
    const updated = await updateSeoProject(user.id, id, {status});
    setDbSeoProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    refreshActivities(user.id);
  };

  const handleDeleteSeoProject = async (id: string) => {
    if (!user) return;
    await deleteSeoProject(user.id, id);
    setDbSeoProjects((prev) => prev.filter((p) => p.id !== id));
    refreshActivities(user.id);
  };

  const handleCreateThumbnailProject = async (payload: {
    seo_project_id?: string | null;
    title: string;
    thumbnail_text?: string | null;
    prompt?: string | null;
    image_url?: string | null;
    aspect_ratio?: string | null;
    ctr_score?: number | null;
    status?: string | null;
  }) => {
    if (!user) return null;
    setSyncState('saving');
    try {
      const created = await createThumbnailProject(user.id, payload);
      setDbThumbnails((prev) => [created, ...prev]);
      refreshActivities(user.id);
      setSyncState('saved');
      return created;
    } catch (err) {
      setSyncState('idle');
      throw err;
    }
  };

  const handleUpdateThumbnailStatus = async (id: string, status: string) => {
    if (!user) return;
    const updated = await updateThumbnailProjectStatus(user.id, id, status);
    setDbThumbnails((prev) => prev.map((tp) => (tp.id === id ? updated : tp)));
    refreshActivities(user.id);
  };

  const handleDeleteThumbnailProject = async (id: string) => {
    if (!user) return;
    await deleteThumbnailProject(user.id, id);
    setDbThumbnails((prev) => prev.filter((tp) => tp.id !== id));
    refreshActivities(user.id);
  };

  const handleCreateKeywordProject = async (payload: {
    seo_project_id?: string | null;
    project_name?: string | null;
    keyword: string;
    search_volume?: number | null;
    competition?: string | null;
    keyword_difficulty?: number | null;
    search_intent?: string | null;
    related_keywords?: string[];
    notes?: string | null;
  }) => {
    if (!user) return null;
    setSyncState('saving');
    try {
      const created = await createKeywordResearchProject(user.id, payload);
      setDbKeywords((prev) => [created, ...prev]);
      refreshActivities(user.id);
      setSyncState('saved');
      return created;
    } catch (err) {
      setSyncState('idle');
      throw err;
    }
  };

  const handleUpdateKeywordProject = async (
    id: string,
    patch: {competition?: string | null; notes?: string | null},
  ) => {
    if (!user) return;
    const updated = await updateKeywordResearchProject(user.id, id, patch);
    setDbKeywords((prev) => prev.map((kp) => (kp.id === id ? updated : kp)));
    refreshActivities(user.id);
  };

  const handleDeleteKeywordProject = async (id: string) => {
    if (!user) return;
    await deleteKeywordResearchProject(user.id, id);
    setDbKeywords((prev) => prev.filter((kp) => kp.id !== id));
    refreshActivities(user.id);
  };

  const handleCreateVideoIdea = async (payload: {
    keyword_id?: string | null;
    seo_project_id?: string | null;
    title: string;
    hook?: string | null;
    description_outline?: string | null;
    video_format?: string | null;
    target_audience?: string | null;
    priority?: string | null;
    status?: string | null;
  }) => {
    if (!user) return null;
    setSyncState('saving');
    try {
      const created = await createVideoIdea(user.id, payload);
      try {
        const refreshed = await fetchVideoIdeas(user.id);
        setDbVideoIdeas(refreshed.length > 0 ? refreshed : [created]);
      } catch {
        setDbVideoIdeas((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      }
      refreshActivities(user.id);
      setSyncState('saved');
      return created;
    } catch (err) {
      setSyncState('idle');
      throw err;
    }
  };

  const handleUpdateVideoIdeaStatus = async (id: string, status: string) => {
    if (!user) return;
    const updated = await updateVideoIdeaStatus(user.id, id, status);
    setDbVideoIdeas((prev) => prev.map((vi) => (vi.id === id ? updated : vi)));
    refreshActivities(user.id);
  };

  const handleDeleteVideoIdea = async (id: string) => {
    if (!user) return;
    await deleteVideoIdea(user.id, id);
    setDbVideoIdeas((prev) => prev.filter((vi) => vi.id !== id));
    refreshActivities(user.id);
  };

  const handleCreateCompetitor = async (payload: {
    seo_project_id?: string | null;
    competitor_channel: string;
    video_url?: string | null;
    video_title?: string | null;
    views?: number | null;
    subscribers?: number | null;
    top_tags?: string[];
    content_gap?: string | null;
    notes?: string | null;
  }) => {
    if (!user) return null;
    setSyncState('saving');
    try {
      const created = await createCompetitorAnalysis(user.id, payload);
      setDbCompetitors((prev) => [created, ...prev]);
      refreshActivities(user.id);
      setSyncState('saved');
      return created;
    } catch (err) {
      setSyncState('idle');
      throw err;
    }
  };

  const handleDeleteCompetitor = async (id: string) => {
    if (!user) return;
    await deleteCompetitorAnalysis(user.id, id);
    setDbCompetitors((prev) => prev.filter((c) => c.id !== id));
    refreshActivities(user.id);
  };

  const handleCreateCalendarEntry = async (payload: {
    seo_project_id?: string | null;
    thumbnail_project_id?: string | null;
    title: string;
    scheduled_at?: string | null;
    content_type?: string | null;
    status?: string | null;
    platform?: string | null;
    notes?: string | null;
  }) => {
    if (!user) return null;
    setSyncState('saving');
    setSyncError(null);
    try {
      const channelId = activeChannel.id;
      const existingCount = workspaceRef.current.calendarItems.filter(
        (ci) => ci.channelId === channelId,
      ).length;
      const structuredNotes = serializeCalendarNotes({
        channelId,
        day: existingCount + 1,
        topic: payload.notes?.trim() || payload.title.trim(),
        hook: payload.notes?.trim() || '',
        cta: 'Subscribe for more!',
        targetKeyword: payload.platform || 'youtube',
      });
      const created = await createContentCalendarEntry(user.id, {
        ...payload,
        notes: structuredNotes,
      });
      setDbCalendar((prev) => [created, ...prev]);
      const uiItem = mapDbCalendarToUi([created], channelId)[0];
      updateWorkspaceSync((prev) => {
        const channelExisting = prev.calendarItems.filter((ci) => ci.channelId === channelId);
        return {
          ...prev,
          calendarItems: [
            ...prev.calendarItems,
            {...uiItem, channelId, day: channelExisting.length + 1},
          ],
        };
      });
      refreshActivities(user.id);
      setSyncState('saved');
      return created;
    } catch (err) {
      setSyncState('idle');
      setSyncError(err instanceof Error ? err.message : 'Failed to save calendar entry to Supabase.');
      throw err;
    }
  };

  // Workspace mutation handlers (all synced to Supabase for authenticated users)
  const handleSwitchChannel = (channelId: string) => {
    const next = updateWorkspaceSync((prev) => ({...prev, activeChannelId: channelId}));
    setChannelMenuOpen(false);
    if (user) {
      void persistSectionToCloud(user.id, 'channels', {
        channels: next.channels,
        activeChannelId: next.activeChannelId,
      });
    }
  };

  const handleAddChannel = async (newChannel: Channel) => {
    const starter = buildBlankChannelData(newChannel, lang);
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      channels: [...prev.channels, newChannel],
      activeChannelId: newChannel.id,
      tasks: [...starter.tasks, ...prev.tasks],
      reminders: [...starter.reminders, ...prev.reminders],
      calendarItems: [...prev.calendarItems, ...starter.calendarItems],
    }));
    if (user) {
      await persistSectionToCloud(
        user.id,
        'channels',
        {channels: next.channels, activeChannelId: next.activeChannelId},
        true,
      );
      logUserActivity(user.id, {
        activity_type: 'channel_added',
        description: `Added channel: ${newChannel.name}`,
        entity_type: 'profiles',
        metadata: {channel_name: newChannel.name, niche: newChannel.niche},
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleUpdateChannel = async (updated: Channel) => {
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.id === updated.id ? updated : c)),
    }));
    if (user) {
      await persistSectionToCloud(
        user.id,
        'channels',
        {channels: next.channels, activeChannelId: next.activeChannelId},
        true,
      );
      if (updated.id === next.activeChannelId && updated.name.trim()) {
        upsertProfile(user.id, {
          full_name: dbProfile?.full_name ?? user.name,
          channel_name: updated.name.trim(),
        })
          .then((prof) => setDbProfile(prof))
          .catch(() => {});
      }
      logUserActivity(user.id, {
        activity_type: 'channel_updated',
        description: `Updated channel metrics: ${updated.name}`,
        entity_type: 'profiles',
        metadata: {subscribers: updated.stats.subscribers},
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleDeleteChannel = async (channelId: string) => {
    const prevSnapshot = workspaceRef.current;
    const removedCalendarIds = prevSnapshot.calendarItems
      .filter((ci) => ci.channelId === channelId && isValidUuid(ci.id))
      .map((ci) => ci.id);

    const next = updateWorkspaceSync((prev) => {
      const remaining = prev.channels.filter((c) => c.id !== channelId);
      if (remaining.length === 0) return prev;
      const nextActive =
        prev.activeChannelId === channelId ? remaining[0].id : prev.activeChannelId;
      const nextStrategies = {...prev.monetizationStrategies};
      delete nextStrategies[channelId];
      const nextCoach = {...prev.coachReports};
      delete nextCoach[channelId];
      const nextChats = {...(prev.coachChats ?? {})};
      delete nextChats[channelId];
      return {
        ...prev,
        channels: remaining,
        activeChannelId: nextActive,
        tasks: prev.tasks.filter((tk) => tk.channelId !== channelId),
        reminders: prev.reminders.filter((r) => r.channelId !== channelId),
        calendarItems: prev.calendarItems.filter((ci) => ci.channelId !== channelId),
        seoHistory: prev.seoHistory.filter((s) => s.channelId !== channelId),
        monetizationStrategies: nextStrategies,
        coachReports: nextCoach,
        coachChats: nextChats,
        savedScripts: (prev.savedScripts ?? []).filter((sc) => sc.channelId !== channelId),
      };
    });

    if (user) {
      await Promise.all([
        persistSectionToCloud(
          user.id,
          'channels',
          {channels: next.channels, activeChannelId: next.activeChannelId},
          true,
        ),
        persistSectionToCloud(user.id, 'tasks', {tasks: next.tasks}),
        persistSectionToCloud(user.id, 'reminders', {reminders: next.reminders}),
        persistSectionToCloud(user.id, 'monetization', {
          monetizationStrategies: next.monetizationStrategies,
        }),
        persistSectionToCloud(user.id, 'coach', {
          coachReports: next.coachReports,
          coachChats: next.coachChats,
        }),
        persistSectionToCloud(user.id, 'scripts', {savedScripts: next.savedScripts}),
        removedCalendarIds.length > 0
          ? deleteContentCalendarEntriesByIds(user.id, removedCalendarIds).then(() => {
              setDbCalendar((prev) => prev.filter((row) => !removedCalendarIds.includes(row.id)));
            })
          : Promise.resolve(),
      ]);
    }
  };

  const handleAddTask = (taskInput: Omit<TaskItem, 'id' | 'createdAt'>) => {
    const created: TaskItem = {
      ...taskInput,
      id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    const next = updateWorkspaceSync((prev) => {
      const nextTasks = [created, ...prev.tasks];
      saveTasksToLocalStorage(nextTasks);
      return {...prev, tasks: nextTasks};
    });
    if (user) {
      void persistSectionToCloud(user.id, 'tasks', {tasks: next.tasks});
      logUserActivity(user.id, {
        activity_type: 'task_created',
        description: `Created task: ${created.title}`,
        entity_type: 'tasks',
        metadata: {priority: created.priority, dueDate: created.dueDate},
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleAddTasksBatch = (taskInputs: Omit<TaskItem, 'id' | 'createdAt'>[]) => {
    if (taskInputs.length === 0) return;
    const nowIso = new Date().toISOString();
    const baseTs = Date.now();
    const createdBatch: TaskItem[] = taskInputs.map((input, idx) => ({
      ...input,
      id: `tsk_${baseTs}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
    }));
    const next = updateWorkspaceSync((prev) => {
      const nextTasks = [...createdBatch, ...prev.tasks];
      saveTasksToLocalStorage(nextTasks);
      return {...prev, tasks: nextTasks};
    });
    if (user) {
      void persistSectionToCloud(user.id, 'tasks', {tasks: next.tasks});
      logUserActivity(user.id, {
        activity_type: 'ai_tasks_autoscheduled',
        description: `AI Smart Auto-Scheduled ${createdBatch.length} tasks`,
        entity_type: 'tasks',
        metadata: {
          count: createdBatch.length,
          sources: Array.from(new Set(createdBatch.map((t) => t.sourceTag || 'hybrid'))),
        },
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleAddRemindersBatch = (remInputs: Omit<ReminderItem, 'id'>[]) => {
    if (remInputs.length === 0) return;
    const baseTs = Date.now();
    const createdBatch: ReminderItem[] = remInputs.map((remInput, idx) => ({
      ...remInput,
      id: `rem_${baseTs}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    }));
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      reminders: [...createdBatch, ...prev.reminders],
    }));
    if (user) {
      void persistSectionToCloud(user.id, 'reminders', {reminders: next.reminders});
    }
  };

  const handleUpdateTask = (updatedTask: TaskItem) => {
    const next = updateWorkspaceSync((prev) => {
      const nextTasks = prev.tasks.map((tk) => (tk.id === updatedTask.id ? updatedTask : tk));
      saveTasksToLocalStorage(nextTasks);
      return {...prev, tasks: nextTasks};
    });
    if (user) {
      void persistSectionToCloud(user.id, 'tasks', {tasks: next.tasks});
      logUserActivity(user.id, {
        activity_type: 'task_updated',
        description: `Updated task: ${updatedTask.title}`,
        entity_type: 'tasks',
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleToggleTask = (taskId: string) => {
    let toggledTitle = '';
    let nextCompleted = false;
    const next = updateWorkspaceSync((prev) => {
      const nextTasks = prev.tasks.map((tk) => {
        if (tk.id === taskId) {
          toggledTitle = tk.title;
          nextCompleted = !tk.completed;
          return {...tk, completed: nextCompleted};
        }
        return tk;
      });
      saveTasksToLocalStorage(nextTasks);
      return {...prev, tasks: nextTasks};
    });
    if (user) {
      void persistSectionToCloud(user.id, 'tasks', {tasks: next.tasks});
      if (toggledTitle) {
        logUserActivity(user.id, {
          activity_type: nextCompleted ? 'task_completed' : 'task_reopened',
          description: `${nextCompleted ? 'Completed' : 'Reopened'} task: ${toggledTitle}`,
          entity_type: 'tasks',
        }).then(() => refreshActivities(user.id));
      }
    }
  };

  const handleDeleteTask = (taskId: string) => {
    const next = updateWorkspaceSync((prev) => {
      const nextTasks = prev.tasks.filter((tk) => tk.id !== taskId);
      saveTasksToLocalStorage(nextTasks);
      return {...prev, tasks: nextTasks};
    });
    if (user) {
      void persistSectionToCloud(user.id, 'tasks', {tasks: next.tasks});
      logUserActivity(user.id, {
        activity_type: 'task_deleted',
        description: 'Deleted a task',
        entity_type: 'tasks',
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleAddReminder = (remInput: Omit<ReminderItem, 'id'>) => {
    const created: ReminderItem = {
      ...remInput,
      id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      reminders: [created, ...prev.reminders],
    }));
    if (user) {
      void persistSectionToCloud(user.id, 'reminders', {reminders: next.reminders});
      logUserActivity(user.id, {
        activity_type: 'reminder_created',
        description: `Set reminder: ${created.title}`,
        entity_type: 'reminders',
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleToggleReminder = (id: string) => {
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? {...r, completed: !r.completed} : r)),
    }));
    if (user) {
      void persistSectionToCloud(user.id, 'reminders', {reminders: next.reminders});
    }
  };

  const handleSnoozeReminder = (id: string, minutes: number) => {
    notifiedIdsRef.current.delete(id);
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => {
        if (r.id !== id) return r;
        const base = Math.max(Date.now(), Date.parse(r.scheduledAt) || Date.now());
        return {...r, scheduledAt: new Date(base + minutes * 60_000).toISOString()};
      }),
    }));
    if (user) {
      void persistSectionToCloud(user.id, 'reminders', {reminders: next.reminders});
    }
  };

  const handleDeleteReminder = (id: string) => {
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.id !== id),
    }));
    if (user) {
      void persistSectionToCloud(user.id, 'reminders', {reminders: next.reminders});
    }
  };

  const handleSaveSeoResult = (result: SeoResult) => {
    updateWorkspaceSync((prev) => ({
      ...prev,
      seoHistory: [result, ...prev.seoHistory],
    }));
  };

  const handleUpdateSeoChecklist = (resultId: string, checklistId: string) => {
    updateWorkspaceSync((prev) => ({
      ...prev,
      seoHistory: prev.seoHistory.map((res) => {
        if (res.id !== resultId) return res;
        return {
          ...res,
          checklist: res.checklist.map((item) =>
            item.id === checklistId ? {...item, passed: !item.passed} : item,
          ),
        };
      }),
    }));
  };

  const handleReplaceCalendar = async (
    channelId: string,
    items: CalendarItem[],
  ): Promise<CalendarItem[]> => {
    const previousChannelUuidIds = workspaceRef.current.calendarItems
      .filter((ci) => ci.channelId === channelId && isValidUuid(ci.id))
      .map((ci) => ci.id);

    updateWorkspaceSync((prev) => ({
      ...prev,
      calendarItems: [
        ...prev.calendarItems.filter((ci) => ci.channelId !== channelId),
        ...items,
      ],
    }));

    if (!user || items.length === 0) {
      return items;
    }

    setSyncState('saving');
    setSyncError(null);
    try {
      // Remove previous Supabase rows for this channel so regenerating doesn't duplicate 30-day plans
      if (previousChannelUuidIds.length > 0) {
        await deleteContentCalendarEntriesByIds(user.id, previousChannelUuidIds);
      }

      const now = Date.now();
      const dbPayload = items.map((item, idx) => ({
        title: item.title,
        scheduled_at: new Date(now + idx * 86_400_000).toISOString(),
        content_type: item.format,
        status: normalizeContentStatus(item.status),
        platform: 'youtube',
        notes: serializeCalendarNotes({
          channelId,
          day: item.day || idx + 1,
          topic: item.topic,
          hook: item.hook,
          cta: item.cta,
          targetKeyword: item.targetKeyword,
          script: item.script,
        }),
      }));

      const inserted = await bulkInsertContentCalendar(user.id, dbPayload);
      const validIds = new Set(workspaceRef.current.channels.map((c) => c.id));
      const mapped = mapDbCalendarToUi(inserted, channelId, validIds);

      setDbCalendar((prev) => [
        ...prev.filter((row) => !previousChannelUuidIds.includes(row.id)),
        ...inserted,
      ]);

      updateWorkspaceSync((prev) => ({
        ...prev,
        calendarItems: [
          ...prev.calendarItems.filter((ci) => ci.channelId !== channelId),
          ...mapped,
        ],
      }));

      refreshActivities(user.id);
      setSyncState('saved');
      return mapped;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to save 30-day calendar to Supabase.';
      setSyncState('idle');
      setSyncError(`Supabase content_calendar error: ${msg}`);
      throw err;
    }
  };

  const handleUpdateCalendarStatus = async (itemId: string, status: ContentStatus) => {
    updateWorkspaceSync((prev) => ({
      ...prev,
      calendarItems: prev.calendarItems.map((ci) => (ci.id === itemId ? {...ci, status} : ci)),
    }));
    setDbCalendar((prev) => prev.map((row) => (row.id === itemId ? {...row, status} : row)));

    if (user && isValidUuid(itemId)) {
      setSyncState('saving');
      setSyncError(null);
      try {
        const updated = await updateContentCalendarStatus(user.id, itemId, status);
        setDbCalendar((prev) => prev.map((row) => (row.id === itemId ? updated : row)));
        refreshActivities(user.id);
        setSyncState('saved');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to update calendar status in Supabase.';
        setSyncState('idle');
        setSyncError(`Supabase content_calendar error: ${msg}`);
        throw err;
      }
    }
  };

  const handleDeleteCalendarItem = async (itemId: string) => {
    updateWorkspaceSync((prev) => ({
      ...prev,
      calendarItems: prev.calendarItems.filter((ci) => ci.id !== itemId),
    }));
    setDbCalendar((prev) => prev.filter((row) => row.id !== itemId));

    if (user && isValidUuid(itemId)) {
      setSyncState('saving');
      setSyncError(null);
      try {
        await deleteContentCalendarEntry(user.id, itemId);
        refreshActivities(user.id);
        setSyncState('saved');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to delete calendar item from Supabase.';
        setSyncState('idle');
        setSyncError(`Supabase content_calendar error: ${msg}`);
        throw err;
      }
    }
  };

  const handleSaveItemScript = async (itemId: string, script: GeneratedScript) => {
    const existingItem = workspaceRef.current.calendarItems.find((ci) => ci.id === itemId);
    const nextStatus: ContentStatus = existingItem
      ? normalizeContentStatus(existingItem.status) === 'planned'
        ? 'in_progress'
        : normalizeContentStatus(existingItem.status)
      : 'in_progress';
    const scriptChannelId = existingItem?.channelId ?? activeChannel.id;

    const savedScriptEntry: SavedScript = {
      id: `scr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      channelId: scriptChannelId,
      calendarItemId: itemId,
      title: script.title,
      format: script.format,
      estimatedDuration: script.estimatedDuration,
      hooks: script.hooks,
      sections: script.sections,
      ctas: script.ctas,
      createdAt: new Date().toISOString(),
    };

    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      calendarItems: prev.calendarItems.map((ci) =>
        ci.id === itemId
          ? {
              ...ci,
              script,
              status: nextStatus,
            }
          : ci,
      ),
      savedScripts: [
        savedScriptEntry,
        ...(prev.savedScripts ?? []).filter((sc) => sc.calendarItemId !== itemId),
      ],
    }));

    if (user) {
      setSyncState('saving');
      setSyncError(null);
      try {
        const tasksToRun: Promise<unknown>[] = [
          saveWorkspaceSection(user.id, 'scripts', {savedScripts: next.savedScripts}),
        ];
        if (existingItem && isValidUuid(itemId)) {
          const updatedNotes = serializeCalendarNotes({
            channelId: existingItem.channelId,
            day: existingItem.day,
            topic: existingItem.topic,
            hook: existingItem.hook,
            cta: existingItem.cta,
            targetKeyword: existingItem.targetKeyword,
            script,
          });
          tasksToRun.push(
            updateContentCalendarItem(user.id, itemId, {
              notes: updatedNotes,
              status: nextStatus,
            }).then((updatedRow) => {
              setDbCalendar((prev) => prev.map((r) => (r.id === itemId ? updatedRow : r)));
            }),
          );
        }
        await Promise.all(tasksToRun);
        logUserActivity(user.id, {
          activity_type: 'script_generated',
          description: `Generated script: ${script.title}`,
          entity_type: 'content_calendar',
          entity_id: isValidUuid(itemId) ? itemId : null,
        }).then(() => refreshActivities(user.id));
        setSyncState('saved');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to save script to Supabase.';
        setSyncState('idle');
        setSyncError(`Supabase script sync error: ${msg}`);
        throw err;
      }
    }
  };

  const handleSaveStandaloneScript = async (script: GeneratedScript): Promise<SavedScript> => {
    const savedEntry: SavedScript = {
      id: `scr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      channelId: activeChannel.id,
      calendarItemId: null,
      title: script.title,
      format: script.format,
      estimatedDuration: script.estimatedDuration,
      hooks: script.hooks,
      sections: script.sections,
      ctas: script.ctas,
      createdAt: new Date().toISOString(),
    };

    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      savedScripts: [savedEntry, ...(prev.savedScripts ?? [])],
    }));

    if (user) {
      await persistSectionToCloud(user.id, 'scripts', {savedScripts: next.savedScripts}, true);
      logUserActivity(user.id, {
        activity_type: 'script_generated',
        description: `Saved script: ${script.title}`,
        entity_type: 'content_calendar',
      }).then(() => refreshActivities(user.id));
    }

    return savedEntry;
  };

  const handleDeleteSavedScript = async (scriptId: string) => {
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      savedScripts: (prev.savedScripts ?? []).filter((sc) => sc.id !== scriptId),
    }));
    if (user) {
      await persistSectionToCloud(user.id, 'scripts', {savedScripts: next.savedScripts}, true);
    }
  };

  const handleSaveStrategy = async (strategy: MonetizationStrategy) => {
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      monetizationStrategies: {
        ...prev.monetizationStrategies,
        [strategy.channelId]: strategy,
      },
    }));
    if (user) {
      await persistSectionToCloud(
        user.id,
        'monetization',
        {monetizationStrategies: next.monetizationStrategies},
        true,
      );
      logUserActivity(user.id, {
        activity_type: 'monetization_strategy_generated',
        description: `Generated monetization roadmap (${strategy.recommendedPath})`,
        entity_type: 'profiles',
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleSaveCoachReport = async (report: GrowthCoachReport) => {
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      coachReports: {
        ...prev.coachReports,
        [report.channelId]: report,
      },
    }));
    if (user) {
      await persistSectionToCloud(
        user.id,
        'coach',
        {coachReports: next.coachReports, coachChats: next.coachChats ?? {}},
        true,
      );
      logUserActivity(user.id, {
        activity_type: 'growth_audit_generated',
        description: `Completed AI Growth Audit: ${report.headline}`,
        entity_type: 'profiles',
      }).then(() => refreshActivities(user.id));
    }
  };

  const handleUpdateCoachChat = async (channelId: string, messages: CoachChatMessage[]) => {
    const next = updateWorkspaceSync((prev) => ({
      ...prev,
      coachChats: {
        ...(prev.coachChats ?? {}),
        [channelId]: messages,
      },
    }));
    if (user) {
      await persistSectionToCloud(
        user.id,
        'coach',
        {coachReports: next.coachReports, coachChats: next.coachChats ?? {}},
        true,
      );
    }
  };

  const handleProfileUpdated = (updatedProfile: DbProfile) => {
    setDbProfile(updatedProfile);
    setUser((prev) =>
      prev
        ? {
            ...prev,
            name: updatedProfile.full_name || prev.name,
          }
        : prev,
    );
    if (updatedProfile.channel_name?.trim()) {
      const nextChName = updatedProfile.channel_name.trim();
      setWorkspace((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) =>
          ch.id === 'ch_primary' && !ch.name.trim() ? {...ch, name: nextChName} : ch,
        ),
      }));
    }
    if (user) {
      refreshActivities(user.id);
    }
  };

  const handleLogout = async () => {
    if (user) {
      await logUserActivity(user.id, {
        activity_type: 'user_signed_out',
        description: 'Signed out of creator account',
        entity_type: 'profiles',
        entity_id: user.id,
      }).catch(() => {});
    }
    await supabase.auth.signOut().catch(() => {});
    setUser(null);
    setDbProfile(null);
    setDbSeoProjects([]);
    setDbThumbnails([]);
    setDbKeywords([]);
    setDbVideoIdeas([]);
    setDbCalendar([]);
    setDbCompetitors([]);
    setDbActivities([]);
    setSyncState('idle');
    setSyncError(null);
  };

  const pendingTasksCount = channelTasks.filter((tk) => !tk.completed).length;
  const activeRemindersCount = channelReminders.filter((r) => !r.completed).length;

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{className?: string}>;
    count?: number;
  }[] = [
    {id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard},
    {id: 'seo', label: t.nav.seo, icon: Search},
    {id: 'planner', label: t.nav.planner, icon: CalendarDays},
    {id: 'tasks', label: t.nav.tasks, icon: CheckSquare, count: pendingTasksCount},
    {id: 'reminders', label: t.nav.reminders, icon: Bell, count: activeRemindersCount},
    {id: 'monetization', label: t.nav.monetization, icon: DollarSign},
    {id: 'coach', label: t.nav.coach, icon: Sparkles},
    {id: 'channels', label: t.nav.channels, icon: Layers, count: workspace.channels.length},
  ];

  const handleSelectNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0E1420] border-r border-slate-800/90">
      {/* Brand Wordmark */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => handleSelectNav('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap"
        >
          <span className="h-7 w-7 rounded-lg bg-rose-600 flex items-center justify-center shrink-0">
            <Play className="h-3.5 w-3.5 text-white fill-white ml-0.5" />
          </span>
          <span className="font-display text-sm font-bold tracking-tight text-white">
            YouTube Growth
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          aria-label={t.common.close}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Multi-Channel Switcher */}
      <div className="p-3.5 border-b border-slate-800/80 relative">
        <button
          type="button"
          onClick={() => setChannelMenuOpen((v) => !v)}
          className="w-full rounded-lg border border-slate-800 bg-[#111827] px-3 py-2.5 flex items-center justify-between gap-2.5 hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ChannelAvatar
              name={
                activeChannel.name.trim() ||
                dbProfile?.channel_name?.trim() ||
                (lang === 'bn' ? 'আমার চ্যানেল' : 'My Channel')
              }
              avatarUrl={activeChannel.channelIconUrl || activeChannel.avatarUrl}
              size="sm"
            />
            <div className="min-w-0 text-left">
              <p className="text-xs font-semibold text-white truncate">
                {activeChannel.name.trim() ||
                  dbProfile?.channel_name?.trim() ||
                  (lang === 'bn' ? 'আমার চ্যানেল' : 'My Channel')}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {activeChannel.niche.trim()
                  ? activeChannel.niche
                  : `${activeChannel.stats.subscribers.toLocaleString('en-US')} ${
                      lang === 'bn' ? 'সাবস্ক্রাইবার' : 'subs'
                    }`}
              </p>
            </div>
          </div>
          <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
        </button>

        {channelMenuOpen && (
          <div className="absolute left-3.5 right-3.5 top-full mt-1.5 z-30 rounded-xl border border-slate-700 bg-[#111827] p-1.5 shadow-2xl space-y-1">
            {workspace.channels.map((ch) => {
              const displayChName =
                ch.name.trim() ||
                (ch.id === 'ch_primary' ? dbProfile?.channel_name?.trim() : '') ||
                (lang === 'bn' ? 'আমার চ্যানেল' : 'My Channel');
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSwitchChannel(ch.id)}
                  className={`w-full rounded-lg px-2.5 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    ch.id === activeChannel.id
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-300 hover:bg-slate-800/60'
                  }`}
                >
                  <ChannelAvatar
                    name={displayChName}
                    avatarUrl={ch.channelIconUrl || ch.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{displayChName}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {ch.niche.trim() || ch.handle.trim() || (lang === 'bn' ? 'নিশ সেট করুন' : 'Set channel niche')}
                    </p>
                  </div>
                </button>
              );
            })}
            <div className="pt-1 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setChannelMenuOpen(false);
                  handleSelectNav('channels');
                }}
                className="w-full rounded-lg px-2.5 py-2 text-left text-xs font-medium text-rose-400 hover:bg-slate-800/60 cursor-pointer"
              >
                + {t.common.addChannel}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Primary Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-rose-600/15 text-white'
                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-rose-400' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="font-mono-tabular text-xs text-slate-400 shrink-0">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer: PWA Install + Supabase Account */}
      <div className="p-3.5 border-t border-slate-800/80 space-y-2.5 shrink-0">
        <PWAInstallButton lang={lang} />

        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="w-full rounded-lg border border-slate-800 bg-[#111827] px-3 py-2 flex items-center gap-2.5 hover:border-slate-700 transition-colors cursor-pointer"
        >
          {user && sanitizeExternalUrl(dbProfile?.avatar_url) ? (
            <img
              src={sanitizeExternalUrl(dbProfile?.avatar_url)!}
              alt={dbProfile?.full_name || user.name}
              className="h-7 w-7 rounded-full object-cover border border-slate-700 shrink-0"
            />
          ) : (
            <span className="h-7 w-7 rounded-full bg-slate-800 flex items-center justify-center text-slate-300 shrink-0 text-xs font-semibold">
              {user ? (dbProfile?.full_name || user.name || user.email || 'U').charAt(0).toUpperCase() : <User className="h-3.5 w-3.5" />}
            </span>
          )}
          <div className="min-w-0 text-left flex-1">
            <p className="text-xs font-medium text-white truncate">
              {user ? dbProfile?.full_name || user.name : t.common.signIn}
            </p>
            <p
              className={`text-[11px] truncate ${
                user ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {user
                ? syncState === 'saving'
                  ? t.supabase.syncingCloud
                  : t.supabase.cloudConnected
                : t.common.guestMode}
            </p>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Slim Sticky Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-[#0B0F17]/95 backdrop-blur border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-slate-800 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-400 truncate hidden sm:inline">
                {activeChannel.name.trim() ||
                  dbProfile?.channel_name?.trim() ||
                  (lang === 'bn' ? 'আমার চ্যানেল' : 'My Channel')}
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-white truncate">{t.nav[activeNav]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Bengali / English Switcher */}
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
            >
              <Globe className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              <span>{lang === 'bn' ? 'বাংলা → EN' : 'EN → বাংলা'}</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center gap-2 rounded-lg border border-slate-700 bg-[#111827] pl-1.5 pr-2.5 py-1 text-xs font-semibold text-white hover:border-slate-600 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={dbProfile?.full_name || user.name}
              >
                {sanitizeExternalUrl(dbProfile?.avatar_url) ? (
                  <img
                    src={sanitizeExternalUrl(dbProfile?.avatar_url)!}
                    alt={dbProfile?.full_name || user.name}
                    className="h-6 w-6 rounded-full object-cover border border-slate-600 shrink-0"
                  />
                ) : (
                  <span className="h-6 w-6 rounded-full bg-rose-600/20 border border-rose-500/40 flex items-center justify-center text-[11px] font-bold text-rose-300 shrink-0">
                    {(dbProfile?.full_name || user.name || user.email || 'U')
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {(dbProfile?.full_name || user.name).split(' ')[0]}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="h-3.5 w-3.5" />
                <span>{t.common.account}</span>
              </button>
            )}
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {syncError && (
            <div
              role="alert"
              className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{syncError}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="text-rose-300/80 hover:text-rose-100 shrink-0 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeNav === 'dashboard' && (
            <DashboardView
              lang={lang}
              channel={activeChannel}
              profileChannelName={dbProfile?.channel_name ?? null}
              tasks={channelTasks}
              reminders={channelReminders}
              calendarItems={channelCalendar}
              seoProjects={dbSeoProjects}
              videoIdeas={dbVideoIdeas}
              user={user}
              activities={dbActivities}
              onRefreshActivities={() => {
                if (user) refreshActivities(user.id);
              }}
              onOpenAuth={() => setAuthModalOpen(true)}
              onToggleTask={handleToggleTask}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'seo' && (
            <SeoAssistantView
              lang={lang}
              channel={activeChannel}
              history={channelSeoHistory}
              aiConfigured={aiConfigured}
              user={user}
              onOpenAuth={() => setAuthModalOpen(true)}
              seoProjects={dbSeoProjects}
              thumbnailProjects={dbThumbnails}
              keywordProjects={dbKeywords}
              onSaveSeoResult={handleSaveSeoResult}
              onUpdateChecklist={handleUpdateSeoChecklist}
              onCreateSeoProject={handleCreateSeoProject}
              onUpdateSeoProjectStatus={handleUpdateSeoProjectStatus}
              onDeleteSeoProject={handleDeleteSeoProject}
              onCreateThumbnailProject={handleCreateThumbnailProject}
              onUpdateThumbnailStatus={handleUpdateThumbnailStatus}
              onDeleteThumbnailProject={handleDeleteThumbnailProject}
              onCreateKeywordProject={handleCreateKeywordProject}
              onUpdateKeywordProject={handleUpdateKeywordProject}
              onDeleteKeywordProject={handleDeleteKeywordProject}
            />
          )}

          {activeNav === 'planner' && (
            <ContentPlannerView
              lang={lang}
              channel={activeChannel}
              calendarItems={channelCalendar}
              savedScripts={channelSavedScripts}
              aiConfigured={aiConfigured}
              user={user}
              onOpenAuth={() => setAuthModalOpen(true)}
              seoProjects={dbSeoProjects}
              thumbnailProjects={dbThumbnails}
              keywordProjects={dbKeywords}
              videoIdeas={dbVideoIdeas}
              onReplaceCalendar={handleReplaceCalendar}
              onCreateCalendarEntry={handleCreateCalendarEntry}
              onUpdateCalendarStatus={handleUpdateCalendarStatus}
              onDeleteCalendarItem={handleDeleteCalendarItem}
              onSaveItemScript={handleSaveItemScript}
              onSaveStandaloneScript={handleSaveStandaloneScript}
              onDeleteSavedScript={handleDeleteSavedScript}
              onCreateKeywordProject={handleCreateKeywordProject}
              onDeleteKeywordProject={handleDeleteKeywordProject}
              onAddTask={handleAddTask}
              onCreateVideoIdea={handleCreateVideoIdea}
              onUpdateVideoIdeaStatus={handleUpdateVideoIdeaStatus}
              onDeleteVideoIdea={handleDeleteVideoIdea}
            />
          )}

          {activeNav === 'tasks' && (
            <TaskManagerView
              lang={lang}
              channel={activeChannel}
              tasks={channelTasks}
              calendarItems={channelCalendar}
              dbContentCalendar={dbCalendar}
              videoIdeas={dbVideoIdeas}
              onAddTask={handleAddTask}
              onAddTasksBatch={handleAddTasksBatch}
              onAddRemindersBatch={handleAddRemindersBatch}
              onUpdateTask={handleUpdateTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
            />
          )}

          {activeNav === 'reminders' && (
            <RemindersView
              lang={lang}
              channel={activeChannel}
              reminders={channelReminders}
              tasks={channelTasks}
              onAddReminder={handleAddReminder}
              onToggleReminder={handleToggleReminder}
              onSnoozeReminder={handleSnoozeReminder}
              onDeleteReminder={handleDeleteReminder}
              onToggleTask={handleToggleTask}
              onTriggerAlert={triggerReminderAlert}
            />
          )}

          {activeNav === 'monetization' && (
            <MonetizationView
              lang={lang}
              channel={activeChannel}
              strategy={channelStrategy}
              onSaveStrategy={handleSaveStrategy}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'coach' && (
            <GrowthCoachView
              lang={lang}
              channel={activeChannel}
              report={channelCoachReport}
              chatMessages={channelCoachChat}
              user={user}
              onOpenAuth={() => setAuthModalOpen(true)}
              seoProjects={dbSeoProjects}
              competitorAnalyses={dbCompetitors}
              onCreateCompetitor={handleCreateCompetitor}
              onDeleteCompetitor={handleDeleteCompetitor}
              onSaveReport={handleSaveCoachReport}
              onUpdateChatMessages={(msgs) => handleUpdateCoachChat(activeChannel.id, msgs)}
              onAddTask={handleAddTask}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'channels' && (
            <ChannelsView
              lang={lang}
              channels={workspace.channels}
              activeChannelId={workspace.activeChannelId}
              tasks={workspace.tasks}
              reminders={workspace.reminders}
              calendarItems={workspace.calendarItems}
              seoHistory={workspace.seoHistory}
              onSwitchChannel={handleSwitchChannel}
              onAddChannel={handleAddChannel}
              onUpdateChannel={handleUpdateChannel}
              onDeleteChannel={handleDeleteChannel}
            />
          )}
        </main>
      </div>

      {/* In-App Reminder Notification Toast */}
      {activeToast && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 w-full max-w-sm rounded-xl border border-rose-500/40 bg-[#111827] p-4 shadow-2xl flex items-start gap-3"
        >
          <Bell className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">{activeToast.title}</p>
            <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">{activeToast.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveToast(null)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Offline PWA Banner */}
      <OfflineIndicator lang={lang} />

      {/* Supabase Creator Account & Profile Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        lang={lang}
        user={user}
        profile={dbProfile}
        onProfileUpdated={handleProfileUpdated}
        onLogout={handleLogout}
      />
    </div>
  );
}
