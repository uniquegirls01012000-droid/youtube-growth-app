export type Language = 'bn' | 'en';

export type NavSection =
  | 'dashboard'
  | 'seo'
  | 'planner'
  | 'tasks'
  | 'reminders'
  | 'monetization'
  | 'coach'
  | 'channels';

export type ChannelDataSource = 'demo' | 'manual' | 'connected';

export interface VideoMetric {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
  thumbnailUrl?: string;
  type: 'long' | 'short';
  publishedAt: string;
  publishedAtIso?: string;
  views: number;
  ctr: number;
  avgViewDuration: string;
  watchHours: number;
  likes: number;
  trend: 'up' | 'steady' | 'down';
}

export interface PerformancePoint {
  label: string;
  views: number;
  watchHours: number;
  subscribers: number;
}

export interface Channel {
  id: string;
  youtubeChannelId?: string;
  name: string;
  handle: string;
  niche: string;
  language: string;
  description: string;
  avatarUrl?: string;
  channelIconUrl?: string;
  totalViews?: number;
  videoCount?: number;
  lastSyncedAt?: string;
  dataSource: ChannelDataSource;
  stats: {
    subscribers: number;
    subscribersDelta28d: number;
    watchHours365d: number;
    watchHoursDelta28d: number;
    shortsViews90d: number;
    shortsViewsDelta28d: number;
    uploads90d: number;
    avgCtr: number;
    avgViewDuration: string;
    monthlyViews: number;
    monthlySubVelocity: number;
    monthlyWatchHourVelocity: number;
  };
  performanceSeries: {
    '7d': PerformancePoint[];
    '28d': PerformancePoint[];
    '90d': PerformancePoint[];
  };
  recentVideos: VideoMetric[];
  createdAt: string;
}

export type TaskCadence = 'daily' | 'weekly' | 'monthly';
export type TaskCategory =
  | 'long_upload'
  | 'shorts_upload'
  | 'thumbnail'
  | 'seo'
  | 'scripting'
  | 'general';

export type TaskSource = 'manual' | 'ai_auto_schedule';
export type TaskSourceTag = 'recent_posts' | 'content_calendar' | 'hybrid';

export interface TaskItem {
  id: string;
  channelId: string;
  title: string;
  notes?: string;
  cadence: TaskCadence;
  category: TaskCategory;
  dueDate: string;
  dueTime?: string;
  reminderTime?: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
  createdAt: string;
  source?: TaskSource;
  sourceTag?: TaskSourceTag;
  aiReason?: string;
}

export type PreferredTimeWindow = 'morning' | 'afternoon' | 'evening' | 'night' | 'flexible';

export interface AutoSchedulePreferences {
  timeWindow: PreferredTimeWindow;
  activeDays: number[]; // 0 (Sun) to 6 (Sat)
  maxTasksPerDay: number;
  horizonDays: number;
  lookbackMonths: 1 | 2 | 3;
  createReminders: boolean;
}

export interface AiScheduledTaskSuggestion {
  title: string;
  notes: string;
  cadence: TaskCadence;
  category: TaskCategory;
  dueDate: string;
  dueTime: string;
  reminderTime: string;
  priority: 'high' | 'medium' | 'low';
  sourceTag: TaskSourceTag;
  aiReason: string;
}

export interface AiAutoScheduleResponse {
  analysisSummary: string;
  bestPublishDays: string[];
  bestTimeWindow: string;
  analyzedVideoCount: number;
  calendarItemsUsed: number;
  tasks: AiScheduledTaskSuggestion[];
}

export type ReminderRepeat = 'none' | 'daily' | 'weekly';

export interface ReminderItem {
  id: string;
  channelId: string;
  title: string;
  note: string;
  scheduledAt: string; // ISO string
  category: 'upload' | 'thumbnail' | 'seo' | 'analytics' | 'general';
  repeat: ReminderRepeat;
  completed: boolean;
  notified?: boolean;
}

export type ContentStatus = 'planned' | 'in_progress' | 'published';

export function normalizeContentStatus(status: string | undefined): ContentStatus {
  if (status === 'published') return 'published';
  if (status === 'in_progress' || status === 'scripting' || status === 'filming') {
    return 'in_progress';
  }
  return 'planned';
}

export interface CalendarItem {
  id: string;
  channelId: string;
  day: number;
  dateLabel: string;
  format: 'short' | 'long';
  title: string;
  topic: string;
  hook: string;
  cta: string;
  targetKeyword: string;
  status: ContentStatus;
  script?: GeneratedScript;
}

export interface GeneratedScript {
  title: string;
  format: 'short' | 'long';
  estimatedDuration: string;
  hooks: string[];
  sections: {
    heading: string;
    timestamp: string;
    spokenText: string;
    visualCue: string;
  }[];
  ctas: string[];
}

export interface SeoKeywordRow {
  keyword: string;
  intent: string;
  competition: 'Low' | 'Medium' | 'High';
  tip: string;
}

export interface SeoChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  tip: string;
}

export interface SeoResult {
  id: string;
  channelId: string;
  topic: string;
  channelNiche?: string;
  audience?: string;
  format: 'long' | 'short';
  outputLanguage: string;
  seoScore: number;
  titles: {
    text: string;
    reason: string;
  }[];
  description: string;
  tags: string[];
  hashtags: string[];
  keywords: SeoKeywordRow[];
  thumbnailTexts: {
    overlay: string;
    visualIdea: string;
  }[];
  checklist: SeoChecklistItem[];
  createdAt: string;
  isSample?: boolean;
}

export interface MonetizationStrategy {
  channelId: string;
  summary: string;
  recommendedPath: 'watch_hours' | 'shorts_views' | 'hybrid';
  estimatedMonthsToYpp: number;
  weeklyPlan: {
    step: string;
    target: string;
    whyItWorks: string;
  }[];
  quickWins: string[];
  generatedAt: string;
  isSample?: boolean;
}

export interface GrowthCoachReport {
  channelId: string;
  headline: string;
  dataContextNote: string;
  nextBestActions: {
    title: string;
    impact: 'High' | 'Medium';
    effort: 'Quick' | 'Moderate';
    steps: string[];
  }[];
  contentGaps: {
    topic: string;
    format: 'short' | 'long';
    opportunityReason: string;
  }[];
  improvements: {
    area: string;
    currentIssue: string;
    fix: string;
  }[];
  beginnerRoadmap: string[];
  generatedAt: string;
  isSample?: boolean;
}

export interface CoachChatMessage {
  id: string;
  role: 'user' | 'coach';
  text: string;
  createdAt: string;
}

export interface SavedScript {
  id: string;
  channelId: string;
  calendarItemId?: string | null;
  title: string;
  format: 'short' | 'long';
  estimatedDuration: string;
  hooks: string[];
  sections: GeneratedScript['sections'];
  ctas: string[];
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface WorkspaceState {
  channels: Channel[];
  activeChannelId: string;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  calendarItems: CalendarItem[];
  seoHistory: SeoResult[];
  monetizationStrategies: Record<string, MonetizationStrategy>;
  coachReports: Record<string, GrowthCoachReport>;
  coachChats: Record<string, CoachChatMessage[]>;
  savedScripts: SavedScript[];
}
