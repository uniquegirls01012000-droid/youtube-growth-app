import React, {useMemo, useState} from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Database,
  PlaySquare,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  CalendarItem,
  Channel,
  Language,
  NavSection,
  ReminderItem,
  TaskItem,
  UserProfile,
} from '../types';
import {normalizeContentStatus} from '../types';
import type {DbSeoProject, DbUserActivity, DbVideoIdea} from '../lib/supabaseDb';
import {sanitizeExternalUrl} from '../lib/supabase';
import {translations} from '../i18n';

interface DashboardViewProps {
  lang: Language;
  channel: Channel;
  profileChannelName?: string | null;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  calendarItems: CalendarItem[];
  seoProjects: DbSeoProject[];
  videoIdeas: DbVideoIdea[];
  user: UserProfile | null;
  activities: DbUserActivity[];
  onRefreshActivities: () => void;
  onOpenAuth: () => void;
  onToggleTask: (taskId: string) => void;
  onNavigate: (section: NavSection) => void;
}

interface WorkspaceVideoRow {
  id: string;
  title: string;
  dateLabel: string;
  formatLabel: string;
  sourceLabel: string;
  statusLabel: string;
  statusTone: 'emerald' | 'amber' | 'slate';
  seoScore: number | null;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('en-US');
}

function formatShortDate(iso: string | null | undefined, lang: Language): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  channel,
  profileChannelName,
  tasks,
  reminders,
  calendarItems,
  seoProjects,
  videoIdeas,
  user,
  activities,
  onRefreshActivities,
  onOpenAuth,
  onToggleTask,
  onNavigate,
}) => {
  const t = translations[lang];
  const [range, setRange] = useState<'7d' | '28d' | '90d'>('7d');
  const [chartMetric, setChartMetric] = useState<'views' | 'watchHours' | 'subscribers'>('views');

  const {stats} = channel;
  const isConnected = channel.dataSource === 'connected';
  const displayChannelName =
    channel.name.trim() ||
    profileChannelName?.trim() ||
    (lang === 'bn' ? 'আমার চ্যানেল' : 'My Channel');

  const subPct = Math.min(100, Math.round((stats.subscribers / 1000) * 100));
  const whPct = Math.min(100, Math.round((stats.watchHours365d / 4000) * 100));
  const shortsPct = Math.min(100, Math.round((stats.shortsViews90d / 10_000_000) * 100));

  const todayTasks = tasks.filter((item) => item.cadence === 'daily' || !item.completed).slice(0, 5);
  const upcomingReminders = reminders
    .filter((r) => !r.completed)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    .slice(0, 4);

  const chartData = isConnected ? channel.performanceSeries[range] ?? [] : [];

  const hasSubDelta = isConnected && stats.subscribersDelta28d > 0;
  const hasWatchDelta = isConnected && stats.watchHoursDelta28d > 0;
  const hasShortsDelta = isConnected && stats.shortsViewsDelta28d > 0;
  const hasManualMetrics =
    stats.subscribers > 0 ||
    stats.watchHours365d > 0 ||
    stats.shortsViews90d > 0 ||
    stats.uploads90d > 0;

  // Build real video/content rows from user's Supabase records & active channel calendar
  // whenever live channel.recentVideos are not populated.
  const workspaceVideoRows = useMemo<WorkspaceVideoRow[]>(() => {
    const rows: WorkspaceVideoRow[] = [];
    const seenTitles = new Set<string>();

    const statusBadge = (raw?: string | null): {label: string; tone: 'emerald' | 'amber' | 'slate'} => {
      const lower = (raw ?? '').trim().toLowerCase();
      if (lower === 'optimized') {
        return {label: lang === 'bn' ? 'অপ্টিমাইজড' : 'Optimized', tone: 'emerald'};
      }
      if (lower === 'draft') {
        return {label: lang === 'bn' ? 'ড্রাফট' : 'Draft', tone: 'slate'};
      }
      const s = normalizeContentStatus(raw ?? undefined);
      if (s === 'published') {
        return {label: t.planner.statuses.published, tone: 'emerald'};
      }
      if (s === 'in_progress') {
        return {label: t.planner.statuses.in_progress, tone: 'amber'};
      }
      return {label: t.planner.statuses.planned, tone: 'slate'};
    };

    // 1. Saved Supabase SEO projects
    for (const proj of seoProjects) {
      const cleanTitle = proj.title.trim();
      if (!cleanTitle || seenTitles.has(cleanTitle.toLowerCase())) continue;
      seenTitles.add(cleanTitle.toLowerCase());
      const badge = statusBadge(proj.status);
      rows.push({
        id: `seo_${proj.id}`,
        title: cleanTitle,
        dateLabel: formatShortDate(proj.created_at, lang),
        formatLabel: proj.target_language || (lang === 'bn' ? 'SEO প্রজেক্ট' : 'SEO Project'),
        sourceLabel: lang === 'bn' ? 'Supabase SEO' : 'Supabase SEO',
        statusLabel: badge.label,
        statusTone: badge.tone,
        seoScore: typeof proj.seo_score === 'number' ? proj.seo_score : null,
      });
    }

    // 2. Active channel calendar entries (synced with Supabase content_calendar when signed in)
    const prioritizedCalendar = [...calendarItems].sort((a, b) => {
      const rank = (st: string) =>
        st === 'published' ? 0 : st === 'in_progress' ? 1 : 2;
      return rank(normalizeContentStatus(a.status)) - rank(normalizeContentStatus(b.status));
    });
    for (const item of prioritizedCalendar) {
      const cleanTitle = item.title.trim();
      if (!cleanTitle || seenTitles.has(cleanTitle.toLowerCase())) continue;
      seenTitles.add(cleanTitle.toLowerCase());
      const badge = statusBadge(item.status);
      rows.push({
        id: `cal_${item.id}`,
        title: cleanTitle,
        dateLabel: item.dateLabel || `Day ${item.day}`,
        formatLabel: item.format === 'long' ? t.common.long : t.common.short,
        sourceLabel: lang === 'bn' ? 'কনটেন্ট ক্যালেন্ডার' : 'Content Calendar',
        statusLabel: badge.label,
        statusTone: badge.tone,
        seoScore: null,
      });
    }

    // 3. Saved Supabase Video Ideas
    for (const idea of videoIdeas) {
      const cleanTitle = idea.title.trim();
      if (!cleanTitle || seenTitles.has(cleanTitle.toLowerCase())) continue;
      seenTitles.add(cleanTitle.toLowerCase());
      const badge = statusBadge(idea.status);
      rows.push({
        id: `idea_${idea.id}`,
        title: cleanTitle,
        dateLabel: formatShortDate(idea.created_at, lang),
        formatLabel:
          idea.video_format === 'long'
            ? t.common.long
            : idea.video_format === 'short'
              ? t.common.short
              : '—',
        sourceLabel: lang === 'bn' ? 'Supabase আইডিয়া' : 'Supabase Idea',
        statusLabel: badge.label,
        statusTone: badge.tone,
        seoScore: null,
      });
    }

    return rows.slice(0, 8);
  }, [seoProjects, calendarItems, videoIdeas, lang, t]);

  const hasCtr = stats.avgCtr > 0;
  const hasAvd = Boolean(stats.avgViewDuration && stats.avgViewDuration !== '0:00');

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.dashboard.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.dashboard.subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="font-medium text-slate-200">{displayChannelName}</span>
          {channel.handle.trim() && (
            <>
              <span aria-hidden="true">·</span>
              <span>{channel.handle}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="text-emerald-400 font-medium">
            {isConnected ? t.common.connectedData : t.common.manualData}
          </span>
        </div>
      </div>

      {/* 4 Primary KPI Stat Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">{t.dashboard.subscribers}</p>
          <p className="mt-2 text-3xl font-bold text-white font-mono-tabular">
            {stats.subscribers.toLocaleString('en-US')}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs">
            {hasSubDelta ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-mono-tabular">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>+{stats.subscribersDelta28d.toLocaleString('en-US')}</span>
                <span className="text-slate-500 font-sans">· {t.dashboard.last28Days}</span>
              </span>
            ) : (
              <span className="text-slate-500">
                {lang === 'bn' ? 'বর্তমান সাবস্ক্রাইবার সংখ্যা' : 'Current subscriber count'}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">{t.dashboard.watchHours}</p>
          <p className="mt-2 text-3xl font-bold text-white font-mono-tabular">
            {stats.watchHours365d.toLocaleString('en-US')}
            <span className="text-base font-normal text-slate-400 ml-1">h</span>
          </p>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs">
            {hasWatchDelta ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-mono-tabular">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>+{stats.watchHoursDelta28d.toLocaleString('en-US')}h</span>
                <span className="text-slate-500 font-sans">· {t.dashboard.last365Days}</span>
              </span>
            ) : (
              <span className="text-slate-500">{t.dashboard.last365Days}</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">{t.dashboard.shortsViews}</p>
          <p className="mt-2 text-3xl font-bold text-white font-mono-tabular">
            {formatCompact(stats.shortsViews90d)}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs">
            {hasShortsDelta ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-mono-tabular">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>+{formatCompact(stats.shortsViewsDelta28d)}</span>
                <span className="text-slate-500 font-sans">· {t.dashboard.last90Days}</span>
              </span>
            ) : (
              <span className="text-slate-500">{t.dashboard.last90Days}</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">{t.dashboard.videoPerf}</p>
          <p className="mt-2 text-3xl font-bold text-white font-mono-tabular">
            {hasCtr ? `${stats.avgCtr.toFixed(1)}%` : '—'}
            <span className="text-xs font-sans font-normal text-slate-400 ml-1.5">
              {t.dashboard.avgCtrLabel}
            </span>
          </p>
          <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
            <span>{hasAvd ? stats.avgViewDuration : '—'}</span>
            <span className="text-slate-600">·</span>
            <span className="font-sans">{t.dashboard.avgDurationLabel}</span>
          </div>
        </div>
      </div>

      {/* Main Analytics Chart + Monetization Progress */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">{t.dashboard.performanceTrend}</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {channel.niche.trim() ||
                  (lang === 'bn' ? 'চ্যানেলের নিশ এখনো সেট করা হয়নি' : 'Channel niche not set yet')}
              </p>
            </div>
            {chartData.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg bg-[#0B0F17] p-1 border border-slate-800">
                  {(['views', 'watchHours', 'subscribers'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setChartMetric(m)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        chartMetric === m
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m === 'views'
                        ? t.dashboard.metricViews
                        : m === 'watchHours'
                          ? t.dashboard.metricWatchHours
                          : t.dashboard.metricSubscribers}
                    </button>
                  ))}
                </div>

                <div className="flex items-center rounded-lg bg-[#0B0F17] p-1 border border-slate-800">
                  {(['7d', '28d', '90d'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`rounded-md px-2.5 py-1 text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        range === r
                          ? 'bg-rose-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 h-64 w-full min-w-0">
            {chartData.length === 0 ? (
              <div className="h-full rounded-lg border border-dashed border-slate-800 bg-[#0B0F17]/60 flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm font-medium text-slate-300">
                  {hasManualMetrics
                    ? lang === 'bn'
                      ? 'দৈনিক বা সাপ্তাহিক ঐতিহাসিক ট্রেন্ড ডেটা এখনো যুক্ত নেই'
                      : 'No historical time-series trend data available yet'
                    : lang === 'bn'
                      ? 'এখনো চ্যানেলের পারফরম্যান্স ডেটা যুক্ত করা হয়নি'
                      : 'No channel performance data added yet'}
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-md leading-relaxed">
                  {hasManualMetrics
                    ? lang === 'bn'
                      ? 'আমরা কখনোই অনুমাননির্ভর বা ভুয়া গ্রাফ তৈরি করি না। আপনার আপডেট করা প্রকৃত সংখ্যাগুলো উপরের কার্ডে দেখানো হয়েছে।'
                      : 'We never fabricate estimated trend curves. Your real user-entered channel figures are shown accurately in the summary cards above.'
                    : lang === 'bn'
                      ? 'চ্যানেল ম্যানেজমেন্ট থেকে আপনার চ্যানেলের নাম, নিশ এবং বর্তমান সংখ্যা যুক্ত করুন।'
                      : 'Add your channel name, niche, and current metrics in Manage Channels to track your channel progress.'}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('channels')}
                  className="mt-4 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {t.dashboard.enterRealStats}
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={chartData} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
                  <defs>
                    <linearGradient id="ytGrowthFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#E11D48" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#E11D48" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748B"
                    tick={{fill: '#94A3B8', fontSize: 12}}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="#64748B"
                    tick={{fill: '#94A3B8', fontSize: 12}}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0F17',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={chartMetric}
                    stroke="#E11D48"
                    strokeWidth={2}
                    fill="url(#ytGrowthFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Monetization Snapshot */}
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">
                {t.dashboard.monetizationSummary}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('monetization')}
                className="flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.dashboard.openTracker}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">YouTube Partner Program (Ad Revenue)</p>

            <div className="mt-6 space-y-5">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">{t.monetization.subscribersReq}</span>
                  <span className="font-mono-tabular text-slate-200">
                    {stats.subscribers.toLocaleString('en-US')} / 1,000 ({subPct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-rose-500 transition-all"
                    style={{width: `${subPct}%`}}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">{t.monetization.watchHoursReq}</span>
                  <span className="font-mono-tabular text-slate-200">
                    {stats.watchHours365d.toLocaleString('en-US')} / 4,000 ({whPct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{width: `${whPct}%`}}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">{t.monetization.shortsReq}</span>
                  <span className="font-mono-tabular text-slate-200">
                    {formatCompact(stats.shortsViews90d)} / 10M ({shortsPct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all"
                    style={{width: `${shortsPct}%`}}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span>{t.monetization.uploadsReq}</span>
            <span
              className={`font-mono-tabular font-medium ${
                stats.uploads90d >= 3 ? 'text-emerald-400' : 'text-slate-300'
              }`}
            >
              {stats.uploads90d} / 3 {stats.uploads90d >= 3 ? '✓' : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Recent Video Performance Table (Real Channel Videos or User's Supabase Content Records) */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
        <div className="p-5 sm:px-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-white">{t.dashboard.recentVideos}</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {channel.recentVideos.length > 0
                ? `${channel.recentVideos.length} ${
                    lang === 'bn' ? 'টি সাম্প্রতিক আপলোড বিশ্লেষণ' : 'recent uploads tracked'
                  }`
                : workspaceVideoRows.length > 0
                  ? lang === 'bn'
                    ? `আপনার সেভ করা ${workspaceVideoRows.length}টি ভিডিও/কনটেন্ট রেকর্ড (Supabase ও ওয়ার্কস্পেস)`
                    : `${workspaceVideoRows.length} saved video & content records from your workspace`
                  : lang === 'bn'
                    ? 'কোনো ভিডিও রেকর্ড এখনো যুক্ত হয়নি'
                    : 'No video records tracked yet'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.planner}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('seo')}
              className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.seo}
            </button>
          </div>
        </div>

        {channel.recentVideos.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-3 px-6 font-medium">{t.dashboard.colVideo}</th>
                  <th className="py-3 px-4 font-medium">{t.dashboard.colFormat}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.dashboard.colViews}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.dashboard.colCtr}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.dashboard.colAvd}</th>
                  <th className="py-3 px-6 font-medium text-right">{t.dashboard.colHours}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {channel.recentVideos.map((v) => {
                  const safeThumb = sanitizeExternalUrl(v.thumbnailUrl);
                  return (
                    <tr key={v.id} className="hover:bg-slate-800/35 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          {safeThumb ? (
                            <img
                              src={safeThumb}
                              alt={v.title}
                              referrerPolicy="no-referrer"
                              className="h-9 w-16 rounded object-cover border border-slate-700/80 shrink-0 bg-slate-900"
                            />
                          ) : (
                            <PlaySquare className="h-4 w-4 text-slate-500 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-100 truncate max-w-md">{v.title}</p>
                            <p className="text-xs text-slate-500 font-mono-tabular">
                              {v.publishedAt}
                              {v.likes > 0 ? ` · ${v.likes.toLocaleString('en-US')} likes` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-300 whitespace-nowrap">
                        {v.type === 'long' ? t.common.long : t.common.short}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          {v.views.toLocaleString('en-US')}
                          {v.trend === 'up' && <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />}
                          {v.trend === 'down' && <TrendingDown className="h-3.5 w-3.5 text-amber-400" />}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                        {v.ctr > 0 ? `${v.ctr.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-300 whitespace-nowrap">
                        {v.avgViewDuration && v.avgViewDuration !== '0:00' ? v.avgViewDuration : '—'}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono-tabular text-slate-300 whitespace-nowrap">
                        {v.watchHours > 0 ? `${v.watchHours}h` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : workspaceVideoRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-3 px-6 font-medium">{t.dashboard.colVideo}</th>
                  <th className="py-3 px-4 font-medium">{t.dashboard.colFormat}</th>
                  <th className="py-3 px-4 font-medium">
                    {lang === 'bn' ? 'সোর্স' : 'Source'}
                  </th>
                  <th className="py-3 px-4 font-medium">
                    {lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}
                  </th>
                  <th className="py-3 px-6 font-medium text-right">
                    {lang === 'bn' ? 'SEO স্কোর' : 'SEO Score'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {workspaceVideoRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-3 min-w-[220px]">
                        <PlaySquare className="h-4 w-4 text-rose-400/80 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-100 truncate max-w-md">{row.title}</p>
                          <p className="text-xs text-slate-500 font-mono-tabular">{row.dateLabel}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-300 whitespace-nowrap">
                      {row.formatLabel}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Database className="h-3.5 w-3.5 text-slate-500" />
                        {row.sourceLabel}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          row.statusTone === 'emerald'
                            ? 'text-emerald-400'
                            : row.statusTone === 'amber'
                              ? 'text-amber-400'
                              : 'text-slate-300'
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                      {row.seoScore !== null ? `${row.seoScore}/100` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 sm:p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-200">
              {lang === 'bn'
                ? 'এই চ্যানেলের জন্য এখনো কোনো ভিডিও পারফরম্যান্স বা কনটেন্ট রেকর্ড নেই'
                : 'No video performance or content records yet for this channel'}
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              {lang === 'bn'
                ? 'AI SEO অ্যাসিস্ট্যান্ট দিয়ে ভিডিও SEO তৈরি করুন অথবা কনটেন্ট প্ল্যানারে ভিডিও শিডিউল করুন — আপনার প্রকৃত রেকর্ডগুলো এখানে স্বয়ংক্রিয়ভাবে দেখা যাবে।'
                : 'Create an SEO pack in the AI SEO Assistant or plan upcoming videos in the Content Planner — your real saved records will appear here automatically.'}
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('seo')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-500 transition-colors cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{t.nav.seo}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>{t.nav.planner}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Daily Tasks & Upcoming Reminders Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Daily Task Summary */}
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
            <h2 className="text-base font-semibold text-white">{t.dashboard.dailyTasks}</h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.dashboard.openTasks}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {todayTasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t.dashboard.noTasksToday}</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {todayTasks.map((task) => (
                <li key={task.id} className="py-3.5 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                    aria-label={task.title}
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500" />
                    ) : (
                      <Circle className="h-4.5 w-4.5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        task.completed ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t.tasks.categories[task.category]} · {task.dueDate}
                      {task.dueTime ? ` · ${task.dueTime}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Upcoming Reminders */}
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
            <h2 className="text-base font-semibold text-white">{t.dashboard.upcomingReminders}</h2>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.dashboard.openReminders}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {upcomingReminders.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t.dashboard.noReminders}</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {upcomingReminders.map((rem) => {
                const dt = new Date(rem.scheduledAt);
                const formatted = dt.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <li key={rem.id} className="py-3.5 flex items-start gap-3">
                    <Bell className="h-4 w-4 text-amber-400 shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-100">{rem.title}</p>
                      {rem.note && (
                        <p className="mt-0.5 text-xs text-slate-400 line-clamp-1">{rem.note}</p>
                      )}
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 font-mono-tabular">
                        <Clock className="h-3 w-3" />
                        <span>{formatted}</span>
                        <span>·</span>
                        <span className="font-sans">{t.reminders.repeats[rem.repeat]}</span>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Activity Log (Supabase user_activity) */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Activity className="h-4.5 w-4.5 text-rose-400" />
            <h2 className="text-base font-semibold text-white">
              {t.supabase.recentActivityTitle}
            </h2>
          </div>
          {user ? (
            <button
              type="button"
              onClick={onRefreshActivities}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.supabase.refreshBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
            >
              {t.supabase.signInAction}
            </button>
          )}
        </div>

        {!user ? (
          <p className="py-5 text-xs text-slate-400">{t.supabase.signInPrompt}</p>
        ) : activities.length === 0 ? (
          <p className="py-5 text-xs text-slate-400">{t.supabase.noActivityYet}</p>
        ) : (
          <ul className="divide-y divide-slate-800/70">
            {activities.slice(0, 8).map((act) => {
              const dt = act.created_at
                ? new Date(act.created_at).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';
              return (
                <li key={act.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-100">
                      {act.description || act.activity_type}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {act.activity_type}
                      {act.entity_type ? ` · ${act.entity_type}` : ''}
                    </p>
                  </div>
                  {dt && (
                    <span className="text-xs text-slate-500 font-mono-tabular whitespace-nowrap shrink-0">
                      {dt}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
