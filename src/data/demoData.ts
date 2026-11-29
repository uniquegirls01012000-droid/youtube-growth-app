import type {
  CalendarItem,
  Channel,
  CoachChatMessage,
  GrowthCoachReport,
  Language,
  MonetizationStrategy,
  ReminderItem,
  SavedScript,
  SeoResult,
  TaskItem,
  WorkspaceState,
} from '../types';

const LEGACY_DEMO_CHANNEL_IDS = new Set(['ch_tech_bangla', 'ch_kitchen_bd']);
const LEGACY_DEMO_TASK_IDS = new Set([
  'tsk_1',
  'tsk_2',
  'tsk_3',
  'tsk_4',
  'tsk_5',
  'tsk_k1',
  'tsk_k2',
  'tsk_k3',
]);
const LEGACY_DEMO_REMINDER_IDS = new Set(['rem_1', 'rem_2', 'rem_3', 'rem_k1']);
const LEGACY_DEMO_SEO_IDS = new Set(['seo_sample_tech']);

const LEGACY_DEMO_VIDEO_IDS = new Set([
  'v_tech_1',
  'v_tech_2',
  'v_tech_3',
  'v_tech_4',
  'v_kit_1',
  'v_kit_2',
  'v_kit_3',
]);

const LEGACY_SAMPLE_SNIPPETS = [
  '২০,০০০ টাকার নিচে সেরা স্মার্টফোন',
  'বাজেট স্মার্টফোন রিভিউ',
  'টেক বাংলা স্টুডিও',
  'সহজ রান্নাঘর বিডি',
  'Best Budget Smartphones Under $200',
  'Tech Bangla Studio',
  'Easy Kitchen BD',
  '১৫,০০০ টাকায় সেরা ৫জি ফোন',
  '১৫,০০০ টাকায় সেরা ৫জি ফোন',
  'ফোনের চার্জ দ্রুত শেষ হয়',
  'ফোনের চার্জ দ্রুত শেষ হয়',
  'মোবাইল দিয়ে প্রফেশনাল ইউটিউব ভিডিও এডিটিং',
  'মোবাইল দিয়ে প্রফেশনাল ইউটিউব ভিডিও এডিটিং',
  'ফ্রি AI অ্যাপ দিয়ে থাম্বনেইল',
  'ফ্রি AI অ্যাপ দিয়ে থাম্বনেইল',
  'বিয়েবাড়ির স্বাদে ঘরোয়া মোরগ পোলাও',
  'বিয়েবাড়ির স্বাদে ঘরোয়া মোরগ পোলাও',
  '১০ মিনিটে মুচমুচে বিকেলের নাস্তা',
  'কম তেলে ঝরঝরে ভুনা খিচুড়ি',
  'কম তেলে ঝরঝরে ভুনা খিচুড়ি',
];

const LEGACY_AVATAR_MARKERS = ['channel_avatar_tech_bangla_', 'channel_avatar_kitchen_bd_'];

function containsLegacySampleText(value?: string | null): boolean {
  if (!value) return false;
  const normalized = value.normalize('NFC');
  return LEGACY_SAMPLE_SNIPPETS.some((snippet) => normalized.includes(snippet.normalize('NFC')));
}

function isLegacyDemoAvatar(avatarUrl?: string | null): boolean {
  if (!avatarUrl) return false;
  return LEGACY_AVATAR_MARKERS.some((marker) => avatarUrl.includes(marker));
}

function sanitizeChannel(ch: Channel): Channel {
  const isConnected = ch.dataSource === 'connected';
  const cleanedRecentVideos = (Array.isArray(ch.recentVideos) ? ch.recentVideos : []).filter(
    (v) => !LEGACY_DEMO_VIDEO_IDS.has(v.id) && !containsLegacySampleText(v.title),
  );

  const cleanedStats = {
    ...ch.stats,
    subscribersDelta28d: isConnected ? ch.stats.subscribersDelta28d : 0,
    watchHoursDelta28d: isConnected ? ch.stats.watchHoursDelta28d : 0,
    shortsViewsDelta28d: isConnected ? ch.stats.shortsViewsDelta28d : 0,
    monthlyViews: isConnected ? ch.stats.monthlyViews : 0,
    monthlySubVelocity: isConnected ? ch.stats.monthlySubVelocity : 0,
    monthlyWatchHourVelocity: isConnected ? ch.stats.monthlyWatchHourVelocity : 0,
  };

  return {
    ...ch,
    avatarUrl: isLegacyDemoAvatar(ch.avatarUrl) ? undefined : ch.avatarUrl,
    dataSource: isConnected ? 'connected' : 'manual',
    stats: cleanedStats,
    performanceSeries: isConnected
      ? ch.performanceSeries
      : {
          '7d': [],
          '28d': [],
          '90d': [],
        },
    recentVideos: cleanedRecentVideos,
  };
}

export function isLegacyDemoTask(task: TaskItem): boolean {
  return (
    LEGACY_DEMO_TASK_IDS.has(task.id) ||
    LEGACY_DEMO_CHANNEL_IDS.has(task.channelId) ||
    containsLegacySampleText(task.title)
  );
}

export function createDefaultChannel(lang: Language = 'bn', channelName = ''): Channel {
  return {
    id: 'ch_primary',
    name: channelName.trim(),
    handle: '',
    niche: '',
    language: lang === 'bn' ? 'Bengali' : 'English',
    description: '',
    dataSource: 'manual',
    stats: {
      subscribers: 0,
      subscribersDelta28d: 0,
      watchHours365d: 0,
      watchHoursDelta28d: 0,
      shortsViews90d: 0,
      shortsViewsDelta28d: 0,
      uploads90d: 0,
      avgCtr: 0,
      avgViewDuration: '0:00',
      monthlyViews: 0,
      monthlySubVelocity: 0,
      monthlyWatchHourVelocity: 0,
    },
    performanceSeries: {
      '7d': [],
      '28d': [],
      '90d': [],
    },
    recentVideos: [],
    createdAt: new Date().toISOString(),
  };
}

export function createInitialWorkspace(lang: Language = 'bn'): WorkspaceState {
  const primary = createDefaultChannel(lang);
  return {
    channels: [primary],
    activeChannelId: primary.id,
    tasks: [],
    reminders: [],
    calendarItems: [],
    seoHistory: [],
    monetizationStrategies: {},
    coachReports: {},
    coachChats: {},
    savedScripts: [],
  };
}

/**
 * Strips any legacy hardcoded demo channels, sample videos, synthetic deltas,
 * sample SEO packs, sample calendars, and demo tasks/reminders from previously
 * cached localStorage workspaces while preserving all real user-created records.
 */
export function sanitizeLegacyDemoWorkspace(
  ws: WorkspaceState,
  lang: Language = 'bn',
): WorkspaceState {
  const rawChannels = Array.isArray(ws.channels) ? ws.channels : [];
  const keptChannels = rawChannels
    .filter((ch) => {
      const isUntouchedLegacyDemo =
        LEGACY_DEMO_CHANNEL_IDS.has(ch.id) &&
        (ch.dataSource === 'demo' ||
          containsLegacySampleText(ch.name) ||
          containsLegacySampleText(ch.description));
      return !isUntouchedLegacyDemo;
    })
    .map(sanitizeChannel);

  const finalChannels = keptChannels.length > 0 ? keptChannels : [createDefaultChannel(lang)];
  const validChannelIds = new Set(finalChannels.map((c) => c.id));
  const activeChannelId = validChannelIds.has(ws.activeChannelId)
    ? ws.activeChannelId
    : finalChannels[0].id;

  const cleanedTasks = (Array.isArray(ws.tasks) ? ws.tasks : []).filter(
    (tk) => !isLegacyDemoTask(tk) && validChannelIds.has(tk.channelId),
  );

  const cleanedReminders = (Array.isArray(ws.reminders) ? ws.reminders : []).filter(
    (rem) =>
      !LEGACY_DEMO_REMINDER_IDS.has(rem.id) &&
      !LEGACY_DEMO_CHANNEL_IDS.has(rem.channelId) &&
      validChannelIds.has(rem.channelId),
  );

  const cleanedCalendar = (Array.isArray(ws.calendarItems) ? ws.calendarItems : []).filter(
    (ci) =>
      !ci.id.startsWith('ch_tech_bangla_cal_') &&
      !ci.id.startsWith('ch_kitchen_bd_cal_') &&
      !LEGACY_DEMO_CHANNEL_IDS.has(ci.channelId) &&
      validChannelIds.has(ci.channelId),
  );

  const cleanedSeoHistory = (Array.isArray(ws.seoHistory) ? ws.seoHistory : []).filter(
    (item: SeoResult) =>
      !item.isSample &&
      !LEGACY_DEMO_SEO_IDS.has(item.id) &&
      !containsLegacySampleText(item.topic) &&
      validChannelIds.has(item.channelId),
  );

  const cleanedStrategies: Record<string, MonetizationStrategy> = {};
  for (const [chId, strat] of Object.entries(ws.monetizationStrategies ?? {})) {
    if (validChannelIds.has(chId) && strat && !strat.isSample) {
      cleanedStrategies[chId] = strat;
    }
  }

  const cleanedReports: Record<string, GrowthCoachReport> = {};
  for (const [chId, report] of Object.entries(ws.coachReports ?? {})) {
    if (validChannelIds.has(chId) && report && !report.isSample) {
      cleanedReports[chId] = report;
    }
  }

  const cleanedChats: Record<string, CoachChatMessage[]> = {};
  for (const [chId, msgs] of Object.entries(ws.coachChats ?? {})) {
    if (validChannelIds.has(chId) && Array.isArray(msgs)) {
      cleanedChats[chId] = msgs.filter(
        (m): m is CoachChatMessage =>
          Boolean(m) &&
          typeof m.id === 'string' &&
          (m.role === 'user' || m.role === 'coach') &&
          typeof m.text === 'string',
      );
    }
  }

  const cleanedScripts: SavedScript[] = (Array.isArray(ws.savedScripts) ? ws.savedScripts : []).filter(
    (sc) => Boolean(sc) && typeof sc.id === 'string' && validChannelIds.has(sc.channelId),
  );

  return {
    channels: finalChannels,
    activeChannelId,
    tasks: cleanedTasks,
    reminders: cleanedReminders,
    calendarItems: cleanedCalendar,
    seoHistory: cleanedSeoHistory,
    monetizationStrategies: cleanedStrategies,
    coachReports: cleanedReports,
    coachChats: cleanedChats,
    savedScripts: cleanedScripts,
  };
}

export function buildBlankChannelData(_channel: Channel, _lang: Language): {
  tasks: TaskItem[];
  reminders: ReminderItem[];
  calendarItems: CalendarItem[];
} {
  return {
    tasks: [],
    reminders: [],
    calendarItems: [],
  };
}
