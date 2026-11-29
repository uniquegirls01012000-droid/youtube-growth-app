import {isSupabaseConfigured, isValidUuid, sanitizeExternalUrl, supabase} from './supabase';
import type {
  Channel,
  CoachChatMessage,
  GrowthCoachReport,
  MonetizationStrategy,
  ReminderItem,
  SavedScript,
  TaskItem,
} from '../types';

export interface DbProfile {
  id: string;
  full_name: string | null;
  channel_name: string | null;
  avatar_url: string | null;
}

export type SeoProjectStatus = 'Draft' | 'In Progress' | 'Published' | 'Archived';

export function normalizeSeoProjectStatus(status?: string | null): SeoProjectStatus {
  const raw = (status ?? '').trim().toLowerCase();
  if (raw === 'published' || raw === 'publish') return 'Published';
  if (raw === 'archived' || raw === 'archive') return 'Archived';
  if (raw === 'in progress' || raw === 'in_progress' || raw === 'in-progress' || raw === 'optimized' || raw === 'ready') {
    return 'In Progress';
  }
  return 'Draft';
}

export type ThumbnailProjectStatus = 'Draft' | 'Generated' | 'Final';

export function normalizeThumbnailProjectStatus(status?: string | null): ThumbnailProjectStatus {
  const raw = (status ?? '').trim().toLowerCase();
  if (raw === 'final' || raw === 'published' || raw === 'approved' || raw === 'ready') return 'Final';
  if (raw === 'generated' || raw === 'in progress' || raw === 'in_progress') return 'Generated';
  return 'Draft';
}

export interface DbSeoProject {
  id: string;
  user_id: string;
  title: string;
  target_keyword: string | null;
  secondary_keywords: string[] | null;
  target_language: string | null;
  status: SeoProjectStatus | string | null;
  seo_score: number | null;
  notes: string | null;
  created_at?: string;
}

export interface DbThumbnailProject {
  id: string;
  user_id: string;
  seo_project_id: string | null;
  title: string;
  thumbnail_text: string | null;
  prompt: string | null;
  image_url: string | null;
  aspect_ratio: string | null;
  ctr_score: number | null;
  status: string | null;
  created_at?: string;
}

export interface DbKeywordResearchProject {
  id: string;
  user_id: string;
  seo_project_id: string | null;
  project_name: string | null;
  keyword: string;
  search_volume: number | null;
  competition: string | null;
  keyword_difficulty: number | null;
  search_intent: string | null;
  related_keywords: string[] | null;
  notes: string | null;
  created_at?: string;
}

export interface DbVideoIdea {
  id: string;
  user_id: string;
  keyword_id: string | null;
  seo_project_id: string | null;
  title: string;
  hook: string | null;
  description_outline: string | null;
  video_format: string | null;
  target_audience: string | null;
  priority: string | null;
  status: string | null;
  created_at?: string;
}

export interface DbCompetitorAnalysis {
  id: string;
  user_id: string;
  seo_project_id: string | null;
  competitor_channel: string;
  video_url: string | null;
  video_title: string | null;
  views: number | null;
  subscribers: number | null;
  top_tags: string[] | null;
  content_gap: string | null;
  notes: string | null;
  created_at?: string;
}

export interface DbContentCalendarItem {
  id: string;
  user_id: string;
  seo_project_id: string | null;
  thumbnail_project_id: string | null;
  title: string;
  scheduled_at: string | null;
  content_type: string | null;
  status: string | null;
  platform: string | null;
  notes: string | null;
  created_at?: string;
}

export interface DbUserActivity {
  id: string;
  user_id: string;
  activity_type: string;
  description: string | null;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at?: string;
}

export type WorkspaceSyncSection =
  | 'channels'
  | 'tasks'
  | 'reminders'
  | 'monetization'
  | 'coach'
  | 'scripts';

export interface WorkspaceCloudSections {
  channels?: {
    channels: Channel[];
    activeChannelId?: string;
    updatedAt?: string;
  };
  tasks?: {
    tasks: TaskItem[];
    updatedAt?: string;
  };
  reminders?: {
    reminders: ReminderItem[];
    updatedAt?: string;
  };
  monetization?: {
    monetizationStrategies: Record<string, MonetizationStrategy>;
    updatedAt?: string;
  };
  coach?: {
    coachReports: Record<string, GrowthCoachReport>;
    coachChats: Record<string, CoachChatMessage[]>;
    updatedAt?: string;
  };
  scripts?: {
    savedScripts: SavedScript[];
    updatedAt?: string;
  };
}

export interface SupabaseWorkspaceBundle {
  profile: DbProfile | null;
  seoProjects: DbSeoProject[];
  thumbnailProjects: DbThumbnailProject[];
  keywordProjects: DbKeywordResearchProject[];
  videoIdeas: DbVideoIdea[];
  competitorAnalyses: DbCompetitorAnalysis[];
  contentCalendar: DbContentCalendarItem[];
  activities: DbUserActivity[];
  workspaceSections: WorkspaceCloudSections;
  loadErrors: string[];
}

function toNullableInt(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? Math.round(num) : null;
}

function formatSupabaseError(error: {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}): string {
  const parts: string[] = [];
  const msg = error.message?.trim() || 'Supabase database operation failed.';
  parts.push(error.code ? `[${error.code}] ${msg}` : msg);
  if (error.details && error.details.trim()) {
    parts.push(`Details: ${error.details.trim()}`);
  }
  if (error.hint && error.hint.trim()) {
    parts.push(`Hint: ${error.hint.trim()}`);
  }
  return parts.join(' — ');
}

async function resolveAuthenticatedUserId(fallbackUserId: string): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase is not configured. Please set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in your environment variables.',
    );
  }
  const {data, error} = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error(
      'Not signed in or Supabase session expired (RLS requires an active auth session). Please sign in again and retry.',
    );
  }
  return data.user.id || fallbackUserId;
}

export async function logUserActivity(
  userId: string,
  input: {
    activity_type: string;
    description: string;
    entity_type?: string | null;
    entity_id?: string | null;
    metadata?: Record<string, unknown> | null;
  },
): Promise<DbUserActivity | null> {
  if (!userId) return null;
  const {data, error} = await supabase
    .from('user_activity')
    .insert({
      user_id: userId,
      activity_type: input.activity_type,
      description: input.description,
      entity_type: input.entity_type ?? null,
      entity_id: isValidUuid(input.entity_id) ? input.entity_id : null,
      metadata: input.metadata ?? {},
    })
    .select()
    .maybeSingle();

  if (error) {
    return null;
  }
  return (data as DbUserActivity | null) ?? null;
}

const WORKSPACE_STATE_ENTITY_TYPE = 'workspace_state';
const STATE_SYNC_PREFIX = 'state_sync:';

// Track optional dedicated normalized tables (created if user runs supabase/migrations/20261128_workspace_persistence.sql)
const dedicatedTableStatus: Partial<Record<WorkspaceSyncSection, 'available' | 'missing'>> = {};
const sectionSyncQueue = new Map<string, Promise<void>>();

function isMissingRelationError(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

function sanitizeChannelUrls(ch: Channel): Channel {
  const safeAvatar = ch.avatarUrl ? sanitizeExternalUrl(ch.avatarUrl) ?? undefined : undefined;
  const safeIcon = ch.channelIconUrl ? sanitizeExternalUrl(ch.channelIconUrl) ?? undefined : undefined;
  return {
    ...ch,
    avatarUrl: safeAvatar,
    channelIconUrl: safeIcon ?? safeAvatar,
    recentVideos: Array.isArray(ch.recentVideos)
      ? ch.recentVideos.map((v) => ({
          ...v,
          thumbnailUrl: v.thumbnailUrl ? sanitizeExternalUrl(v.thumbnailUrl) ?? undefined : undefined,
        }))
      : [],
  };
}

function parseWorkspaceSectionsFromRows(rows: DbUserActivity[]): WorkspaceCloudSections {
  const sections: WorkspaceCloudSections = {};
  const seen = new Set<string>();

  for (const row of rows) {
    if (!row.activity_type || !row.activity_type.startsWith(STATE_SYNC_PREFIX)) continue;
    const sectionKey = row.activity_type.slice(STATE_SYNC_PREFIX.length) as WorkspaceSyncSection;
    if (seen.has(sectionKey)) continue;
    seen.add(sectionKey);

    const meta = (row.metadata && typeof row.metadata === 'object' ? row.metadata : null) as Record<
      string,
      unknown
    > | null;
    if (!meta) continue;

    const updatedAt = typeof meta.updatedAt === 'string' ? meta.updatedAt : row.created_at;

    if (sectionKey === 'channels' && Array.isArray(meta.channels)) {
      sections.channels = {
        channels: (meta.channels as Channel[]).map(sanitizeChannelUrls),
        activeChannelId:
          typeof meta.activeChannelId === 'string' ? meta.activeChannelId : undefined,
        updatedAt,
      };
    } else if (sectionKey === 'tasks' && Array.isArray(meta.tasks)) {
      sections.tasks = {
        tasks: meta.tasks as TaskItem[],
        updatedAt,
      };
    } else if (sectionKey === 'reminders' && Array.isArray(meta.reminders)) {
      sections.reminders = {
        reminders: meta.reminders as ReminderItem[],
        updatedAt,
      };
    } else if (
      sectionKey === 'monetization' &&
      meta.monetizationStrategies &&
      typeof meta.monetizationStrategies === 'object'
    ) {
      sections.monetization = {
        monetizationStrategies: meta.monetizationStrategies as Record<string, MonetizationStrategy>,
        updatedAt,
      };
    } else if (sectionKey === 'coach') {
      sections.coach = {
        coachReports:
          meta.coachReports && typeof meta.coachReports === 'object'
            ? (meta.coachReports as Record<string, GrowthCoachReport>)
            : {},
        coachChats:
          meta.coachChats && typeof meta.coachChats === 'object'
            ? (meta.coachChats as Record<string, CoachChatMessage[]>)
            : {},
        updatedAt,
      };
    } else if (sectionKey === 'scripts' && Array.isArray(meta.savedScripts)) {
      sections.scripts = {
        savedScripts: meta.savedScripts as SavedScript[],
        updatedAt,
      };
    }
  }

  return sections;
}

export async function saveWorkspaceSection<K extends WorkspaceSyncSection>(
  userId: string,
  section: K,
  payload: NonNullable<WorkspaceCloudSections[K]>,
): Promise<void> {
  const queueKey = `${userId}:${section}`;
  const prev = sectionSyncQueue.get(queueKey) ?? Promise.resolve();

  const task = prev
    .catch(() => undefined)
    .then(async () => {
      const authUserId = await resolveAuthenticatedUserId(userId);
      const activityType = `${STATE_SYNC_PREFIX}${section}`;
      const metadata = {
        ...payload,
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      } as Record<string, unknown>;
      const description = `Synced ${section} workspace state`;

      // Check for latest existing snapshot row for this user & section
      const existingRes = await supabase
        .from('user_activity')
        .select('id')
        .eq('user_id', authUserId)
        .eq('activity_type', activityType)
        .order('created_at', {ascending: false})
        .limit(5);

      if (existingRes.error) {
        throw new Error(formatSupabaseError(existingRes.error));
      }

      const existingRows = (existingRes.data as {id: string}[] | null) ?? [];

      // Try in-place UPDATE on the newest snapshot row first (keeps 1 row per section)
      if (existingRows.length > 0) {
        const latestId = existingRows[0].id;
        const updateRes = await supabase
          .from('user_activity')
          .update({
            description,
            entity_type: WORKSPACE_STATE_ENTITY_TYPE,
            metadata,
          })
          .eq('id', latestId)
          .eq('user_id', authUserId)
          .select('id')
          .maybeSingle();

        if (!updateRes.error && updateRes.data) {
          // Best-effort cleanup of older duplicate snapshots if any exist
          if (existingRows.length > 1) {
            const staleIds = existingRows.slice(1).map((r) => r.id);
            await supabase
              .from('user_activity')
              .delete()
              .in('id', staleIds)
              .eq('user_id', authUserId);
          }
          await mirrorToDedicatedTableIfAvailable(authUserId, section, payload);
          return;
        }
      }

      // Fallback to INSERT (supports first-time save or append-only user_activity RLS policies)
      const insertRes = await supabase
        .from('user_activity')
        .insert({
          user_id: authUserId,
          activity_type: activityType,
          description,
          entity_type: WORKSPACE_STATE_ENTITY_TYPE,
          entity_id: null,
          metadata,
        })
        .select('id')
        .single();

      if (insertRes.error) {
        throw new Error(formatSupabaseError(insertRes.error));
      }

      // Best-effort cleanup of older snapshots if DELETE RLS is allowed
      if (existingRows.length > 0) {
        const staleIds = existingRows.map((r) => r.id);
        await supabase
          .from('user_activity')
          .delete()
          .in('id', staleIds)
          .eq('user_id', authUserId);
      }

      await mirrorToDedicatedTableIfAvailable(authUserId, section, payload);
    });

  sectionSyncQueue.set(queueKey, task);
  return task;
}

async function mirrorToDedicatedTableIfAvailable<K extends WorkspaceSyncSection>(
  authUserId: string,
  section: K,
  payload: NonNullable<WorkspaceCloudSections[K]>,
): Promise<void> {
  if (dedicatedTableStatus[section] === 'missing') return;

  try {
    if (section === 'channels') {
      const data = payload as NonNullable<WorkspaceCloudSections['channels']>;
      const rows = data.channels.map((ch) => ({
        id: ch.id,
        user_id: authUserId,
        is_active: ch.id === data.activeChannelId,
        youtube_channel_id: ch.youtubeChannelId ?? null,
        name: ch.name,
        handle: ch.handle,
        niche: ch.niche,
        language: ch.language,
        description: ch.description,
        avatar_url: ch.avatarUrl ?? null,
        channel_icon_url: ch.channelIconUrl ?? null,
        total_views: ch.totalViews ?? null,
        video_count: ch.videoCount ?? null,
        last_synced_at: ch.lastSyncedAt ?? null,
        data_source: ch.dataSource,
        stats: ch.stats,
        performance_series: ch.performanceSeries,
        recent_videos: ch.recentVideos,
        updated_at: new Date().toISOString(),
      }));
      const res = await supabase.from('channels').upsert(rows, {onConflict: 'user_id,id'});
      if (res.error) {
        if (isMissingRelationError(res.error)) dedicatedTableStatus[section] = 'missing';
        return;
      }
      dedicatedTableStatus[section] = 'available';
      const keepIds = new Set(data.channels.map((c) => c.id));
      const existing = await supabase.from('channels').select('id').eq('user_id', authUserId);
      const stale = ((existing.data as {id: string}[] | null) ?? [])
        .map((r) => r.id)
        .filter((id) => !keepIds.has(id));
      if (stale.length > 0) {
        await supabase.from('channels').delete().eq('user_id', authUserId).in('id', stale);
      }
    } else if (section === 'tasks') {
      const data = payload as NonNullable<WorkspaceCloudSections['tasks']>;
      if (data.tasks.length > 0) {
        const rows = data.tasks.map((tk) => ({
          id: tk.id,
          user_id: authUserId,
          channel_id: tk.channelId,
          title: tk.title,
          notes: tk.notes ?? null,
          cadence: tk.cadence,
          category: tk.category,
          due_date: tk.dueDate,
          due_time: tk.dueTime ?? null,
          reminder_time: tk.reminderTime ?? null,
          priority: tk.priority,
          completed: tk.completed,
          source: tk.source ?? 'manual',
          source_tag: tk.sourceTag ?? null,
          ai_reason: tk.aiReason ?? null,
          updated_at: new Date().toISOString(),
        }));
        const res = await supabase.from('tasks').upsert(rows, {onConflict: 'user_id,id'});
        if (res.error) {
          if (isMissingRelationError(res.error)) dedicatedTableStatus[section] = 'missing';
          return;
        }
        dedicatedTableStatus[section] = 'available';
      }
      if (dedicatedTableStatus[section] === 'available' || data.tasks.length === 0) {
        const existing = await supabase.from('tasks').select('id').eq('user_id', authUserId);
        if (existing.error) {
          if (isMissingRelationError(existing.error)) dedicatedTableStatus[section] = 'missing';
          return;
        }
        dedicatedTableStatus[section] = 'available';
        const keepIds = new Set(data.tasks.map((t) => t.id));
        const stale = ((existing.data as {id: string}[] | null) ?? [])
          .map((r) => r.id)
          .filter((id) => !keepIds.has(id));
        if (stale.length > 0) {
          await supabase.from('tasks').delete().eq('user_id', authUserId).in('id', stale);
        }
      }
    } else if (section === 'reminders') {
      const data = payload as NonNullable<WorkspaceCloudSections['reminders']>;
      if (data.reminders.length > 0) {
        const rows = data.reminders.map((r) => ({
          id: r.id,
          user_id: authUserId,
          channel_id: r.channelId,
          title: r.title,
          note: r.note,
          scheduled_at: r.scheduledAt,
          category: r.category,
          repeat: r.repeat,
          completed: r.completed,
          notified: Boolean(r.notified),
          updated_at: new Date().toISOString(),
        }));
        const res = await supabase.from('reminders').upsert(rows, {onConflict: 'user_id,id'});
        if (res.error) {
          if (isMissingRelationError(res.error)) dedicatedTableStatus[section] = 'missing';
          return;
        }
        dedicatedTableStatus[section] = 'available';
      }
      if (dedicatedTableStatus[section] === 'available' || data.reminders.length === 0) {
        const existing = await supabase.from('reminders').select('id').eq('user_id', authUserId);
        if (existing.error) {
          if (isMissingRelationError(existing.error)) dedicatedTableStatus[section] = 'missing';
          return;
        }
        dedicatedTableStatus[section] = 'available';
        const keepIds = new Set(data.reminders.map((r) => r.id));
        const stale = ((existing.data as {id: string}[] | null) ?? [])
          .map((r) => r.id)
          .filter((id) => !keepIds.has(id));
        if (stale.length > 0) {
          await supabase.from('reminders').delete().eq('user_id', authUserId).in('id', stale);
        }
      }
    } else if (section === 'monetization') {
      const data = payload as NonNullable<WorkspaceCloudSections['monetization']>;
      const entries = Object.entries(data.monetizationStrategies);
      if (entries.length === 0) return;
      const rows = entries.map(([channelId, strategy]) => ({
        user_id: authUserId,
        channel_id: channelId,
        strategy,
        generated_at: strategy.generatedAt || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }));
      const res = await supabase
        .from('monetization_strategies')
        .upsert(rows, {onConflict: 'user_id,channel_id'});
      if (res.error && isMissingRelationError(res.error)) {
        dedicatedTableStatus[section] = 'missing';
      } else if (!res.error) {
        dedicatedTableStatus[section] = 'available';
      }
    } else if (section === 'coach') {
      const data = payload as NonNullable<WorkspaceCloudSections['coach']>;
      const reportEntries = Object.entries(data.coachReports);
      if (reportEntries.length > 0) {
        const rows = reportEntries.map(([channelId, report]) => ({
          user_id: authUserId,
          channel_id: channelId,
          report,
          generated_at: report.generatedAt || new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }));
        const res = await supabase
          .from('growth_coach_reports')
          .upsert(rows, {onConflict: 'user_id,channel_id'});
        if (res.error && isMissingRelationError(res.error)) {
          dedicatedTableStatus[section] = 'missing';
          return;
        }
        if (!res.error) dedicatedTableStatus[section] = 'available';
      }
      const msgRows: Record<string, unknown>[] = [];
      for (const [channelId, msgs] of Object.entries(data.coachChats)) {
        for (const m of msgs) {
          msgRows.push({
            id: m.id,
            user_id: authUserId,
            channel_id: channelId,
            role: m.role,
            text: m.text,
            created_at: m.createdAt,
          });
        }
      }
      if (msgRows.length > 0) {
        const msgRes = await supabase
          .from('growth_coach_messages')
          .upsert(msgRows, {onConflict: 'user_id,id'});
        if (msgRes.error && isMissingRelationError(msgRes.error)) {
          dedicatedTableStatus[section] = 'missing';
        }
      }
    } else if (section === 'scripts') {
      const data = payload as NonNullable<WorkspaceCloudSections['scripts']>;
      if (data.savedScripts.length > 0) {
        const rows = data.savedScripts.map((sc) => ({
          id: sc.id,
          user_id: authUserId,
          channel_id: sc.channelId,
          calendar_item_id: sc.calendarItemId ?? null,
          title: sc.title,
          format: sc.format,
          estimated_duration: sc.estimatedDuration,
          hooks: sc.hooks,
          sections: sc.sections,
          ctas: sc.ctas,
          created_at: sc.createdAt,
          updated_at: new Date().toISOString(),
        }));
        const res = await supabase.from('saved_scripts').upsert(rows, {onConflict: 'user_id,id'});
        if (res.error && isMissingRelationError(res.error)) {
          dedicatedTableStatus[section] = 'missing';
        } else if (!res.error) {
          dedicatedTableStatus[section] = 'available';
        }
      }
    }
  } catch {
    // Primary persistence already succeeded in user_activity; dedicated mirror is optional
  }
}

export async function fetchAllSupabaseData(userId: string): Promise<SupabaseWorkspaceBundle> {
  const [
    profileRes,
    seoRes,
    thumbRes,
    kwRes,
    ideasRes,
    compRes,
    calRes,
    actRes,
    stateRes,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, channel_name, avatar_url')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('seo_projects')
      .select(
        'id, user_id, title, target_keyword, secondary_keywords, target_language, status, seo_score, notes, created_at',
      )
      .eq('user_id', userId)
      .order('created_at', {ascending: false}),
    supabase
      .from('thumbnail_projects')
      .select(
        'id, user_id, seo_project_id, title, thumbnail_text, prompt, image_url, aspect_ratio, ctr_score, status, created_at',
      )
      .eq('user_id', userId)
      .order('created_at', {ascending: false}),
    supabase
      .from('keyword_research_project')
      .select(
        'id, user_id, seo_project_id, project_name, keyword, search_volume, competition, keyword_difficulty, search_intent, related_keywords, notes, created_at',
      )
      .eq('user_id', userId)
      .order('created_at', {ascending: false}),
    supabase
      .from('video_ideas')
      .select(
        'id, user_id, keyword_id, seo_project_id, title, hook, description_outline, video_format, target_audience, priority, status, created_at',
      )
      .eq('user_id', userId)
      .order('created_at', {ascending: false}),
    supabase
      .from('competitor_analysis')
      .select(
        'id, user_id, seo_project_id, competitor_channel, video_url, video_title, views, subscribers, top_tags, content_gap, notes, created_at',
      )
      .eq('user_id', userId)
      .order('created_at', {ascending: false}),
    supabase
      .from('content_calendar')
      .select(
        'id, user_id, seo_project_id, thumbnail_project_id, title, scheduled_at, content_type, status, platform, notes, created_at',
      )
      .eq('user_id', userId)
      .order('scheduled_at', {ascending: true}),
    supabase
      .from('user_activity')
      .select('id, user_id, activity_type, description, entity_type, entity_id, metadata, created_at')
      .eq('user_id', userId)
      .not('activity_type', 'like', `${STATE_SYNC_PREFIX}%`)
      .order('created_at', {ascending: false})
      .limit(20),
    supabase
      .from('user_activity')
      .select('id, user_id, activity_type, description, entity_type, entity_id, metadata, created_at')
      .eq('user_id', userId)
      .like('activity_type', `${STATE_SYNC_PREFIX}%`)
      .order('created_at', {ascending: false})
      .limit(60),
  ]);

  const loadErrors: string[] = [];
  const checkErr = (label: string, err: {message?: string; code?: string} | null) => {
    if (err) loadErrors.push(`${label}: ${formatSupabaseError(err)}`);
  };
  checkErr('profiles', profileRes.error);
  checkErr('seo_projects', seoRes.error);
  checkErr('thumbnail_projects', thumbRes.error);
  checkErr('keyword_research_project', kwRes.error);
  checkErr('video_ideas', ideasRes.error);
  checkErr('competitor_analysis', compRes.error);
  checkErr('content_calendar', calRes.error);
  checkErr('workspace_state', stateRes.error);

  const stateRows = (stateRes.data as DbUserActivity[] | null) ?? [];
  const workspaceSections = parseWorkspaceSectionsFromRows(stateRows);

  return {
    profile: (profileRes.data as DbProfile | null) ?? null,
    seoProjects: (seoRes.data as DbSeoProject[] | null) ?? [],
    thumbnailProjects: (thumbRes.data as DbThumbnailProject[] | null) ?? [],
    keywordProjects: (kwRes.data as DbKeywordResearchProject[] | null) ?? [],
    videoIdeas: (ideasRes.data as DbVideoIdea[] | null) ?? [],
    competitorAnalyses: (compRes.data as DbCompetitorAnalysis[] | null) ?? [],
    contentCalendar: (calRes.data as DbContentCalendarItem[] | null) ?? [],
    activities: (actRes.data as DbUserActivity[] | null) ?? [],
    workspaceSections,
    loadErrors,
  };
}

export async function upsertProfile(
  userId: string,
  payload: {full_name?: string | null; channel_name?: string | null; avatar_url?: string | null},
): Promise<DbProfile> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const row: Record<string, unknown> = {
    id: authUserId,
  };
  if (payload.full_name !== undefined) {
    row.full_name = payload.full_name?.trim() || null;
  }
  if (payload.channel_name !== undefined) {
    row.channel_name = payload.channel_name?.trim() || null;
  }
  if (payload.avatar_url !== undefined) {
    row.avatar_url = payload.avatar_url ? sanitizeExternalUrl(payload.avatar_url) : null;
  }
  const {data, error} = await supabase
    .from('profiles')
    .upsert(row, {onConflict: 'id'})
    .select('id, full_name, channel_name, avatar_url')
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  await logUserActivity(authUserId, {
    activity_type: 'profile_updated',
    description: `Updated profile${payload.channel_name ? ` (${payload.channel_name.trim()})` : ''}`,
    entity_type: 'profiles',
    entity_id: authUserId,
    metadata: {channel_name: payload.channel_name?.trim() || null},
  });
  return data as DbProfile;
}

export async function createSeoProject(
  userId: string,
  payload: {
    title: string;
    target_keyword?: string | null;
    secondary_keywords?: string[];
    target_language?: string | null;
    status?: string;
    seo_score?: number | null;
    notes?: string | null;
  },
): Promise<DbSeoProject> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const safeStatus = normalizeSeoProjectStatus(payload.status);
  const {data, error} = await supabase
    .from('seo_projects')
    .insert({
      user_id: authUserId,
      title: payload.title.trim(),
      target_keyword: payload.target_keyword?.trim() || null,
      secondary_keywords: payload.secondary_keywords ?? [],
      target_language: payload.target_language || 'bn',
      status: safeStatus,
      seo_score: toNullableInt(payload.seo_score),
      notes: payload.notes ?? null,
    })
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const row = data as DbSeoProject;
  await logUserActivity(authUserId, {
    activity_type: 'seo_project_created',
    description: `Created SEO project: ${row.title}`,
    entity_type: 'seo_projects',
    entity_id: row.id,
    metadata: {seo_score: row.seo_score, target_keyword: row.target_keyword, status: safeStatus},
  });
  return row;
}

export async function updateSeoProject(
  userId: string,
  id: string,
  patch: Partial<Pick<DbSeoProject, 'title' | 'status' | 'seo_score' | 'notes'>>,
): Promise<DbSeoProject> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {data, error} = await supabase
    .from('seo_projects')
    .update({
      ...(patch.title !== undefined ? {title: patch.title} : {}),
      ...(patch.status !== undefined ? {status: normalizeSeoProjectStatus(patch.status)} : {}),
      ...(patch.seo_score !== undefined ? {seo_score: toNullableInt(patch.seo_score)} : {}),
      ...(patch.notes !== undefined ? {notes: patch.notes} : {}),
    })
    .eq('id', id)
    .eq('user_id', authUserId)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data as DbSeoProject;
}

export async function deleteSeoProject(userId: string, id: string): Promise<void> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('seo_projects')
    .delete()
    .eq('id', id)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
  await logUserActivity(authUserId, {
    activity_type: 'seo_project_deleted',
    description: 'Deleted SEO project',
    entity_type: 'seo_projects',
    entity_id: id,
  });
}

export async function createThumbnailProject(
  userId: string,
  payload: {
    seo_project_id?: string | null;
    title: string;
    thumbnail_text?: string | null;
    prompt?: string | null;
    image_url?: string | null;
    aspect_ratio?: string | null;
    ctr_score?: number | null;
    status?: string | null;
  },
): Promise<DbThumbnailProject> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const safeImageUrl = payload.image_url ? sanitizeExternalUrl(payload.image_url) : null;
  const safeStatus = normalizeThumbnailProjectStatus(payload.status);

  const {data, error} = await supabase
    .from('thumbnail_projects')
    .insert({
      user_id: authUserId,
      seo_project_id: isValidUuid(payload.seo_project_id) ? payload.seo_project_id : null,
      title: payload.title.trim(),
      thumbnail_text: payload.thumbnail_text?.trim() || null,
      prompt: payload.prompt?.trim() || null,
      image_url: safeImageUrl,
      aspect_ratio: payload.aspect_ratio || '16:9',
      // thumbnail_projects.ctr_score is an integer column in PostgreSQL
      ctr_score: toNullableInt(payload.ctr_score),
      status: safeStatus,
    })
    .select()
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  const row = data as DbThumbnailProject;
  await logUserActivity(authUserId, {
    activity_type: 'thumbnail_project_created',
    description: `Saved thumbnail concept: ${row.thumbnail_text || row.title}`,
    entity_type: 'thumbnail_projects',
    entity_id: row.id,
    metadata: {aspect_ratio: row.aspect_ratio, status: row.status},
  });
  return row;
}

export async function updateThumbnailProjectStatus(
  userId: string,
  id: string,
  status: string,
): Promise<DbThumbnailProject> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const safeStatus = normalizeThumbnailProjectStatus(status);
  const {data, error} = await supabase
    .from('thumbnail_projects')
    .update({status: safeStatus})
    .eq('id', id)
    .eq('user_id', authUserId)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const row = data as DbThumbnailProject;
  await logUserActivity(authUserId, {
    activity_type: 'thumbnail_project_updated',
    description: `Updated thumbnail status to ${row.status ?? safeStatus}: ${row.title}`,
    entity_type: 'thumbnail_projects',
    entity_id: row.id,
    metadata: {status: row.status ?? safeStatus},
  });
  return row;
}

export async function deleteThumbnailProject(userId: string, id: string): Promise<void> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('thumbnail_projects')
    .delete()
    .eq('id', id)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
  await logUserActivity(authUserId, {
    activity_type: 'thumbnail_project_deleted',
    description: 'Deleted thumbnail project',
    entity_type: 'thumbnail_projects',
    entity_id: id,
  });
}

export async function createKeywordResearchProject(
  userId: string,
  payload: {
    seo_project_id?: string | null;
    project_name?: string | null;
    keyword: string;
    search_volume?: number | null;
    competition?: string | null;
    keyword_difficulty?: number | null;
    search_intent?: string | null;
    related_keywords?: string[];
    notes?: string | null;
  },
): Promise<DbKeywordResearchProject> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {data, error} = await supabase
    .from('keyword_research_project')
    .insert({
      user_id: authUserId,
      seo_project_id: isValidUuid(payload.seo_project_id) ? payload.seo_project_id : null,
      project_name: payload.project_name?.trim() || null,
      keyword: payload.keyword.trim(),
      search_volume: toNullableInt(payload.search_volume),
      competition: payload.competition?.trim() || 'Medium',
      keyword_difficulty: toNullableInt(payload.keyword_difficulty),
      search_intent: payload.search_intent?.trim() || null,
      related_keywords: payload.related_keywords ?? [],
      notes: payload.notes?.trim() || null,
    })
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const row = data as DbKeywordResearchProject;
  await logUserActivity(authUserId, {
    activity_type: 'keyword_research_created',
    description: `Saved keyword research: ${row.keyword}`,
    entity_type: 'keyword_research_project',
    entity_id: row.id,
    metadata: {competition: row.competition, search_intent: row.search_intent},
  });
  return row;
}

export async function updateKeywordResearchProject(
  userId: string,
  id: string,
  patch: Partial<
    Pick<
      DbKeywordResearchProject,
      'project_name' | 'keyword' | 'search_volume' | 'competition' | 'keyword_difficulty' | 'search_intent' | 'notes'
    >
  >,
): Promise<DbKeywordResearchProject> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {data, error} = await supabase
    .from('keyword_research_project')
    .update({
      ...(patch.project_name !== undefined ? {project_name: patch.project_name?.trim() || null} : {}),
      ...(patch.keyword !== undefined ? {keyword: patch.keyword.trim()} : {}),
      ...(patch.search_volume !== undefined ? {search_volume: toNullableInt(patch.search_volume)} : {}),
      ...(patch.competition !== undefined ? {competition: patch.competition?.trim() || 'Medium'} : {}),
      ...(patch.keyword_difficulty !== undefined
        ? {keyword_difficulty: toNullableInt(patch.keyword_difficulty)}
        : {}),
      ...(patch.search_intent !== undefined ? {search_intent: patch.search_intent?.trim() || null} : {}),
      ...(patch.notes !== undefined ? {notes: patch.notes?.trim() || null} : {}),
    })
    .eq('id', id)
    .eq('user_id', authUserId)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const row = data as DbKeywordResearchProject;
  await logUserActivity(authUserId, {
    activity_type: 'keyword_research_updated',
    description: `Updated keyword research: ${row.keyword}`,
    entity_type: 'keyword_research_project',
    entity_id: row.id,
    metadata: {competition: row.competition, search_intent: row.search_intent},
  });
  return row;
}

export async function deleteKeywordResearchProject(userId: string, id: string): Promise<void> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('keyword_research_project')
    .delete()
    .eq('id', id)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
  await logUserActivity(authUserId, {
    activity_type: 'keyword_research_deleted',
    description: 'Deleted keyword research entry',
    entity_type: 'keyword_research_project',
    entity_id: id,
  });
}

export type VideoIdeaPriority = 'Low' | 'Medium' | 'High';
export type VideoIdeaFormat = 'Long Video' | 'Shorts';
export type VideoIdeaStatus = 'New' | 'Approved' | 'Scripted' | 'Rejected';

export function normalizeVideoIdeaPriority(priority?: string | null): VideoIdeaPriority {
  const raw = (priority ?? '').trim().toLowerCase();
  if (raw === 'high' || raw === 'urgent' || raw === '3' || raw === 'উচ্চ') return 'High';
  if (raw === 'low' || raw === '1' || raw === 'কম') return 'Low';
  return 'Medium';
}

export function normalizeVideoIdeaFormat(format?: string | null): VideoIdeaFormat {
  const raw = (format ?? '').trim().toLowerCase();
  if (raw.includes('short') || raw === 'reel' || raw === 'reels') return 'Shorts';
  return 'Long Video';
}

export function normalizeVideoIdeaStatus(status?: string | null): VideoIdeaStatus {
  const raw = (status ?? '').trim().toLowerCase();
  if (raw === 'rejected' || raw === 'archived' || raw === 'cancelled') return 'Rejected';
  if (raw === 'scripted' || raw === 'scripting' || raw === 'published' || raw === 'done' || raw === 'completed') {
    return 'Scripted';
  }
  if (raw === 'approved' || raw === 'in_progress' || raw === 'in progress' || raw === 'in-progress' || raw === 'filming' || raw === 'editing') {
    return 'Approved';
  }
  return 'New';
}

function canonicalStatusBucket(status?: string | null): 'planned' | 'in_progress' | 'published' {
  const raw = (status ?? '').trim().toLowerCase();
  if (raw === 'published' || raw === 'publish' || raw === 'done' || raw === 'completed') {
    return 'published';
  }
  if (
    raw === 'in_progress' ||
    raw === 'in progress' ||
    raw === 'in-progress' ||
    raw === 'scripting' ||
    raw === 'scripted' ||
    raw === 'filming' ||
    raw === 'editing' ||
    raw === 'approved'
  ) {
    return 'in_progress';
  }
  return 'planned';
}

export async function fetchVideoIdeas(userId: string): Promise<DbVideoIdea[]> {
  const {data, error} = await supabase
    .from('video_ideas')
    .select(
      'id, user_id, keyword_id, seo_project_id, title, hook, description_outline, video_format, target_audience, priority, status, created_at',
    )
    .eq('user_id', userId)
    .order('created_at', {ascending: false});

  if (error) {
    throw new Error(formatSupabaseError(error));
  }
  return (data as DbVideoIdea[] | null) ?? [];
}

export async function createVideoIdea(
  userId: string,
  payload: {
    keyword_id?: string | null;
    seo_project_id?: string | null;
    title: string;
    hook?: string | null;
    description_outline?: string | null;
    video_format?: string | null;
    target_audience?: string | null;
    priority?: string | null;
    status?: string | null;
  },
): Promise<DbVideoIdea> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const safePriority = normalizeVideoIdeaPriority(payload.priority);
  const safeFormat = normalizeVideoIdeaFormat(payload.video_format);
  const safeStatus = normalizeVideoIdeaStatus(payload.status);

  const {data, error} = await supabase
    .from('video_ideas')
    .insert({
      user_id: authUserId,
      keyword_id: isValidUuid(payload.keyword_id) ? payload.keyword_id : null,
      seo_project_id: isValidUuid(payload.seo_project_id) ? payload.seo_project_id : null,
      title: payload.title.trim(),
      hook: payload.hook?.trim() || null,
      description_outline: payload.description_outline?.trim() || null,
      video_format: safeFormat,
      target_audience: payload.target_audience?.trim() || null,
      priority: safePriority,
      status: safeStatus,
    })
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));

  const row = data as DbVideoIdea;
  await logUserActivity(authUserId, {
    activity_type: 'video_idea_created',
    description: `Added video idea: ${row.title}`,
    entity_type: 'video_ideas',
    entity_id: row.id,
    metadata: {video_format: row.video_format, priority: row.priority, status: row.status},
  });
  return row;
}

export async function updateVideoIdeaStatus(
  userId: string,
  id: string,
  status: string,
): Promise<DbVideoIdea> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const safeStatus = normalizeVideoIdeaStatus(status);

  const {data, error} = await supabase
    .from('video_ideas')
    .update({status: safeStatus})
    .eq('id', id)
    .eq('user_id', authUserId)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const row = data as DbVideoIdea;
  await logUserActivity(authUserId, {
    activity_type: 'video_idea_updated',
    description: `Updated video idea status to ${row.status ?? safeStatus}: ${row.title}`,
    entity_type: 'video_ideas',
    entity_id: row.id,
    metadata: {status: row.status ?? safeStatus},
  });
  return row;
}

export async function deleteVideoIdea(userId: string, id: string): Promise<void> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('video_ideas')
    .delete()
    .eq('id', id)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
  await logUserActivity(authUserId, {
    activity_type: 'video_idea_deleted',
    description: 'Deleted video idea',
    entity_type: 'video_ideas',
    entity_id: id,
  });
}

export async function createCompetitorAnalysis(
  userId: string,
  payload: {
    seo_project_id?: string | null;
    competitor_channel: string;
    video_url?: string | null;
    video_title?: string | null;
    views?: number | null;
    subscribers?: number | null;
    top_tags?: string[];
    content_gap?: string | null;
    notes?: string | null;
  },
): Promise<DbCompetitorAnalysis> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const safeVideoUrl = payload.video_url ? sanitizeExternalUrl(payload.video_url) : null;
  const {data, error} = await supabase
    .from('competitor_analysis')
    .insert({
      user_id: authUserId,
      seo_project_id: isValidUuid(payload.seo_project_id) ? payload.seo_project_id : null,
      competitor_channel: payload.competitor_channel.trim(),
      video_url: safeVideoUrl,
      video_title: payload.video_title?.trim() || null,
      views: toNullableInt(payload.views),
      subscribers: toNullableInt(payload.subscribers),
      top_tags: payload.top_tags ?? [],
      content_gap: payload.content_gap?.trim() || null,
      notes: payload.notes?.trim() || null,
    })
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const row = data as DbCompetitorAnalysis;
  await logUserActivity(authUserId, {
    activity_type: 'competitor_analysis_created',
    description: `Logged competitor insight: ${row.competitor_channel}`,
    entity_type: 'competitor_analysis',
    entity_id: row.id,
    metadata: {video_title: row.video_title, views: row.views},
  });
  return row;
}

export async function updateCompetitorAnalysis(
  userId: string,
  id: string,
  patch: Partial<
    Pick<
      DbCompetitorAnalysis,
      'competitor_channel' | 'video_url' | 'video_title' | 'views' | 'subscribers' | 'content_gap' | 'notes'
    >
  >,
): Promise<DbCompetitorAnalysis> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {data, error} = await supabase
    .from('competitor_analysis')
    .update({
      ...(patch.competitor_channel !== undefined
        ? {competitor_channel: patch.competitor_channel.trim()}
        : {}),
      ...(patch.video_url !== undefined
        ? {video_url: patch.video_url ? sanitizeExternalUrl(patch.video_url) : null}
        : {}),
      ...(patch.video_title !== undefined ? {video_title: patch.video_title?.trim() || null} : {}),
      ...(patch.views !== undefined ? {views: toNullableInt(patch.views)} : {}),
      ...(patch.subscribers !== undefined ? {subscribers: toNullableInt(patch.subscribers)} : {}),
      ...(patch.content_gap !== undefined ? {content_gap: patch.content_gap?.trim() || null} : {}),
      ...(patch.notes !== undefined ? {notes: patch.notes?.trim() || null} : {}),
    })
    .eq('id', id)
    .eq('user_id', authUserId)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data as DbCompetitorAnalysis;
}

export async function deleteCompetitorAnalysis(userId: string, id: string): Promise<void> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('competitor_analysis')
    .delete()
    .eq('id', id)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
  await logUserActivity(authUserId, {
    activity_type: 'competitor_analysis_deleted',
    description: 'Deleted competitor analysis record',
    entity_type: 'competitor_analysis',
    entity_id: id,
  });
}

// Cache accepted content_calendar enum/check values once discovered
const resolvedCalendarCache: {
  contentType: Partial<Record<'short' | 'long', string | undefined>>;
  status: Partial<Record<'planned' | 'in_progress' | 'published', string | undefined>>;
} = {
  contentType: {},
  status: {},
};

function getCalendarTypeCandidates(contentType?: string | null): Array<string | undefined> {
  const raw = (contentType ?? '').trim().toLowerCase();
  if (raw.includes('community')) {
    return ['Community Post', 'Video', undefined];
  }
  const bucket: 'short' | 'long' = raw.includes('short') ? 'short' : 'long';
  const cached = resolvedCalendarCache.contentType[bucket];
  // Put live DB-verified values ("Video", "Shorts") first so every insert succeeds on attempt #1
  const list: Array<string | undefined> =
    bucket === 'long'
      ? ['Video', 'Long-Form', 'Long', 'long', undefined]
      : ['Shorts', 'Short', 'short', 'Video', undefined];
  return cached !== undefined ? [cached, ...list.filter((v) => v !== cached)] : list;
}

function getCalendarStatusCandidates(status?: string | null): Array<string | undefined> {
  const raw = (status ?? '').trim().toLowerCase();
  if (raw === 'scheduled') return ['Scheduled', 'Planned', undefined];
  if (raw === 'editing') return ['Editing', 'Scripting', 'Planned', undefined];
  const bucket = canonicalStatusBucket(status);
  const cached = resolvedCalendarCache.status[bucket];
  // Put live DB-verified values ("Planned", "Scripting", "Published") first
  const list: Array<string | undefined> =
    bucket === 'published'
      ? ['Published', 'published', undefined]
      : bucket === 'in_progress'
        ? ['Scripting', 'Editing', 'Scheduled', 'Planned', undefined]
        : ['Planned', 'Scheduled', 'planned', undefined];
  return cached !== undefined ? [cached, ...list.filter((v) => v !== cached)] : list;
}

export async function createContentCalendarEntry(
  userId: string,
  payload: {
    seo_project_id?: string | null;
    thumbnail_project_id?: string | null;
    title: string;
    scheduled_at?: string | null;
    content_type?: string | null;
    status?: string | null;
    platform?: string | null;
    notes?: string | null;
  },
): Promise<DbContentCalendarItem> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const typeBucket: 'short' | 'long' =
    (payload.content_type ?? '').trim().toLowerCase().includes('long') ? 'long' : 'short';
  const statusBucket = canonicalStatusBucket(payload.status);
  const typeCandidates = getCalendarTypeCandidates(payload.content_type);
  const statusCandidates = getCalendarStatusCandidates(payload.status);

  let typeIdx = 0;
  let statusIdx = 0;

  const attemptInsert = async () => {
    const row: Record<string, unknown> = {
      user_id: authUserId,
      seo_project_id: isValidUuid(payload.seo_project_id) ? payload.seo_project_id : null,
      thumbnail_project_id: isValidUuid(payload.thumbnail_project_id)
        ? payload.thumbnail_project_id
        : null,
      title: payload.title.trim(),
      scheduled_at: payload.scheduled_at || new Date().toISOString(),
      platform: payload.platform || 'youtube',
      notes: payload.notes ?? null,
    };
    if (typeCandidates[typeIdx] !== undefined) row.content_type = typeCandidates[typeIdx];
    if (statusCandidates[statusIdx] !== undefined) row.status = statusCandidates[statusIdx];
    return supabase.from('content_calendar').insert(row).select().single();
  };

  let {data, error} = await attemptInsert();
  const maxAttempts = typeCandidates.length + statusCandidates.length;
  for (let i = 0; i < maxAttempts && error && error.code === '23514'; i += 1) {
    const msg = (error.message || '').toLowerCase();
    if ((msg.includes('content_type') || msg.includes('type')) && typeIdx + 1 < typeCandidates.length) {
      typeIdx += 1;
    } else if (msg.includes('status') && statusIdx + 1 < statusCandidates.length) {
      statusIdx += 1;
    } else {
      break;
    }
    const retry = await attemptInsert();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw new Error(formatSupabaseError(error));
  if (typeCandidates[typeIdx] !== undefined) {
    resolvedCalendarCache.contentType[typeBucket] = typeCandidates[typeIdx];
  }
  if (statusCandidates[statusIdx] !== undefined) {
    resolvedCalendarCache.status[statusBucket] = statusCandidates[statusIdx];
  }

  const row = data as DbContentCalendarItem;
  await logUserActivity(authUserId, {
    activity_type: 'content_calendar_created',
    description: `Scheduled content: ${row.title}`,
    entity_type: 'content_calendar',
    entity_id: row.id,
    metadata: {content_type: row.content_type, status: row.status},
  });
  return row;
}

export async function bulkInsertContentCalendar(
  userId: string,
  entries: {
    seo_project_id?: string | null;
    thumbnail_project_id?: string | null;
    title: string;
    scheduled_at: string;
    content_type: string;
    status: string;
    platform?: string;
    notes?: string | null;
  }[],
): Promise<DbContentCalendarItem[]> {
  if (entries.length === 0) return [];
  const authUserId = await resolveAuthenticatedUserId(userId);

  const shortTypeCandidates = getCalendarTypeCandidates('short');
  const longTypeCandidates = getCalendarTypeCandidates('long');
  const plannedStatusCandidates = getCalendarStatusCandidates('planned');
  const inProgressStatusCandidates = getCalendarStatusCandidates('in_progress');
  const publishedStatusCandidates = getCalendarStatusCandidates('published');

  let typeIdx = 0;
  let statusIdx = 0;

  const buildRows = () =>
    entries.map((e) => {
      const isLong = (e.content_type || '').toLowerCase().includes('long');
      const statusBucket = canonicalStatusBucket(e.status);
      const resolvedType = isLong
        ? longTypeCandidates[Math.min(typeIdx, longTypeCandidates.length - 1)]
        : shortTypeCandidates[Math.min(typeIdx, shortTypeCandidates.length - 1)];
      const statusPool =
        statusBucket === 'published'
          ? publishedStatusCandidates
          : statusBucket === 'in_progress'
            ? inProgressStatusCandidates
            : plannedStatusCandidates;
      const resolvedStatus = statusPool[Math.min(statusIdx, statusPool.length - 1)];

      const row: Record<string, unknown> = {
        user_id: authUserId,
        seo_project_id: isValidUuid(e.seo_project_id) ? e.seo_project_id : null,
        thumbnail_project_id: isValidUuid(e.thumbnail_project_id) ? e.thumbnail_project_id : null,
        title: e.title.trim(),
        scheduled_at: e.scheduled_at,
        platform: e.platform || 'youtube',
        notes: e.notes ?? null,
      };
      if (resolvedType !== undefined) row.content_type = resolvedType;
      if (resolvedStatus !== undefined) row.status = resolvedStatus;
      return row;
    });

  let {data, error} = await supabase.from('content_calendar').insert(buildRows()).select();
  const maxAttempts =
    Math.max(shortTypeCandidates.length, longTypeCandidates.length) +
    Math.max(plannedStatusCandidates.length, inProgressStatusCandidates.length);

  for (let i = 0; i < maxAttempts && error && error.code === '23514'; i += 1) {
    const msg = (error.message || '').toLowerCase();
    if (
      (msg.includes('content_type') || msg.includes('type')) &&
      typeIdx + 1 < Math.max(shortTypeCandidates.length, longTypeCandidates.length)
    ) {
      typeIdx += 1;
    } else if (
      msg.includes('status') &&
      statusIdx + 1 < Math.max(plannedStatusCandidates.length, inProgressStatusCandidates.length)
    ) {
      statusIdx += 1;
    } else {
      break;
    }
    const retry = await supabase.from('content_calendar').insert(buildRows()).select();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw new Error(formatSupabaseError(error));
  const inserted = (data as DbContentCalendarItem[] | null) ?? [];
  await logUserActivity(authUserId, {
    activity_type: 'content_calendar_generated',
    description: `Saved ${inserted.length}-day content calendar to Supabase`,
    entity_type: 'content_calendar',
    metadata: {count: inserted.length},
  });
  return inserted;
}

export async function updateContentCalendarStatus(
  userId: string,
  id: string,
  status: string,
): Promise<DbContentCalendarItem> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const bucket = canonicalStatusBucket(status);
  const candidates = getCalendarStatusCandidates(status).filter(
    (v): v is string => typeof v === 'string',
  );

  let data: unknown = null;
  let error: {message?: string; code?: string; details?: string | null; hint?: string | null} | null =
    null;
  let matchedStatus: string | undefined;

  for (let i = 0; i < candidates.length; i += 1) {
    const res = await supabase
      .from('content_calendar')
      .update({status: candidates[i]})
      .eq('id', id)
      .eq('user_id', authUserId)
      .select()
      .single();
    data = res.data;
    error = res.error;
    if (!error) {
      matchedStatus = candidates[i];
      break;
    }
    if (error.code !== '23514' || !/status/i.test(error.message || '')) {
      break;
    }
  }

  if (error) throw new Error(formatSupabaseError(error));
  if (matchedStatus) {
    resolvedCalendarCache.status[bucket] = matchedStatus;
  }
  const row = data as DbContentCalendarItem;
  await logUserActivity(authUserId, {
    activity_type: 'content_calendar_status_updated',
    description: `Marked "${row.title}" as ${row.status ?? status}`,
    entity_type: 'content_calendar',
    entity_id: row.id,
    metadata: {status: row.status ?? status},
  });
  return row;
}

export async function updateContentCalendarItem(
  userId: string,
  id: string,
  patch: {
    notes?: string | null;
    status?: string | null;
    title?: string;
  },
): Promise<DbContentCalendarItem> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const statusCandidates = patch.status
    ? getCalendarStatusCandidates(patch.status).filter((v): v is string => typeof v === 'string')
    : [undefined];

  let data: unknown = null;
  let error: {message?: string; code?: string; details?: string | null; hint?: string | null} | null =
    null;

  for (let i = 0; i < statusCandidates.length; i += 1) {
    const updatePayload: Record<string, unknown> = {};
    if (patch.notes !== undefined) updatePayload.notes = patch.notes;
    if (patch.title !== undefined) updatePayload.title = patch.title.trim();
    if (statusCandidates[i] !== undefined) updatePayload.status = statusCandidates[i];

    const res = await supabase
      .from('content_calendar')
      .update(updatePayload)
      .eq('id', id)
      .eq('user_id', authUserId)
      .select()
      .single();
    data = res.data;
    error = res.error;
    if (!error) break;
    if (error.code !== '23514' || !/status/i.test(error.message || '')) break;
  }

  if (error) throw new Error(formatSupabaseError(error));
  return data as DbContentCalendarItem;
}

export async function deleteContentCalendarEntry(userId: string, id: string): Promise<void> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('content_calendar')
    .delete()
    .eq('id', id)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
  await logUserActivity(authUserId, {
    activity_type: 'content_calendar_deleted',
    description: 'Deleted content calendar item',
    entity_type: 'content_calendar',
    entity_id: id,
  });
}

export async function deleteContentCalendarEntriesByIds(
  userId: string,
  ids: string[],
): Promise<void> {
  const validIds = ids.filter((id) => isValidUuid(id));
  if (validIds.length === 0) return;
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('content_calendar')
    .delete()
    .in('id', validIds)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
}

export async function fetchRecentActivities(userId: string): Promise<DbUserActivity[]> {
  if (!isSupabaseConfigured) return [];
  const {data, error} = await supabase
    .from('user_activity')
    .select('id, user_id, activity_type, description, entity_type, entity_id, metadata, created_at')
    .eq('user_id', userId)
    .not('activity_type', 'like', `${STATE_SYNC_PREFIX}%`)
    .order('created_at', {ascending: false})
    .limit(20);

  if (error) return [];
  return (data as DbUserActivity[] | null) ?? [];
}

export async function deleteUserActivity(userId: string, id: string): Promise<void> {
  const authUserId = await resolveAuthenticatedUserId(userId);
  const {error} = await supabase
    .from('user_activity')
    .delete()
    .eq('id', id)
    .eq('user_id', authUserId);
  if (error) throw new Error(formatSupabaseError(error));
}
