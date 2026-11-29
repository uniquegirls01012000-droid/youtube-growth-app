import React, {useState} from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  Loader2,
  PlaySquare,
  Plus,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import type {
  CalendarItem,
  Channel,
  ChannelDataSource,
  Language,
  ReminderItem,
  SeoResult,
  TaskItem,
  VideoMetric,
} from '../types';
import {translations} from '../i18n';
import {ChannelAvatar} from '../components/ChannelAvatar';
import {api} from '../lib/api';
import {sanitizeExternalUrl} from '../lib/supabase';

interface ChannelsViewProps {
  lang: Language;
  channels: Channel[];
  activeChannelId: string;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  calendarItems: CalendarItem[];
  seoHistory: SeoResult[];
  onSwitchChannel: (channelId: string) => void;
  onAddChannel: (channel: Channel) => Promise<void> | void;
  onUpdateChannel: (channel: Channel) => Promise<void> | void;
  onDeleteChannel: (channelId: string) => Promise<void> | void;
}

const EMPTY_PERFORMANCE_SERIES = {
  '7d': [],
  '28d': [],
  '90d': [],
};

export const ChannelsView: React.FC<ChannelsViewProps> = ({
  lang,
  channels,
  activeChannelId,
  tasks,
  reminders,
  calendarItems,
  seoHistory,
  onSwitchChannel,
  onAddChannel,
  onUpdateChannel,
  onDeleteChannel,
}) => {
  const t = translations[lang];
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Public / Auto-fetched channel fields
  const [youtubeChannelId, setYoutubeChannelId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [niche, setNiche] = useState('');
  const [contentLang, setContentLang] = useState(lang === 'bn' ? 'Bengali' : 'English');
  const [description, setDescription] = useState('');
  const [dataSource, setDataSource] = useState<ChannelDataSource>('manual');
  const [subscribers, setSubscribers] = useState('0');
  const [uploads90d, setUploads90d] = useState('0');
  const [videoCount, setVideoCount] = useState<number | undefined>(undefined);
  const [totalViews, setTotalViews] = useState<number | undefined>(undefined);
  const [channelIconUrl, setChannelIconUrl] = useState<string | undefined>(undefined);
  const [recentVideos, setRecentVideos] = useState<VideoMetric[]>([]);
  const [syncedFromYouTube, setSyncedFromYouTube] = useState(false);

  // Optional Manual Analytics (From YouTube Studio) — never required, preserved on re-fetch
  const [watchHours365d, setWatchHours365d] = useState('');
  const [shortsViews90d, setShortsViews90d] = useState('');
  const [avgCtr, setAvgCtr] = useState('');
  const [avgViewDuration, setAvgViewDuration] = useState('');

  const [ytSyncing, setYtSyncing] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytSuccess, setYtSuccess] = useState<string | null>(null);
  const [savingChannel, setSavingChannel] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const openNewForm = () => {
    setEditingId('new');
    setYoutubeChannelId(undefined);
    setName('');
    setHandle('');
    setNiche('');
    setContentLang(lang === 'bn' ? 'Bengali' : 'English');
    setDescription('');
    setDataSource('manual');
    setSubscribers('0');
    setUploads90d('0');
    setVideoCount(undefined);
    setTotalViews(undefined);
    setChannelIconUrl(undefined);
    setRecentVideos([]);
    setSyncedFromYouTube(false);
    setWatchHours365d('');
    setShortsViews90d('');
    setAvgCtr('');
    setAvgViewDuration('');
    setYtError(null);
    setYtSuccess(null);
  };

  const openEditForm = (ch: Channel) => {
    setEditingId(ch.id);
    setYoutubeChannelId(ch.youtubeChannelId);
    setName(ch.name);
    setHandle(ch.handle);
    setNiche(ch.niche);
    setContentLang(ch.language || (lang === 'bn' ? 'Bengali' : 'English'));
    setDescription(ch.description);
    setDataSource(ch.dataSource === 'demo' ? 'manual' : ch.dataSource);
    setSubscribers(String(ch.stats.subscribers));
    setUploads90d(String(ch.stats.uploads90d));
    setVideoCount(ch.videoCount);
    setTotalViews(ch.totalViews);
    setChannelIconUrl(ch.channelIconUrl || ch.avatarUrl);
    setRecentVideos(Array.isArray(ch.recentVideos) ? ch.recentVideos : []);
    setSyncedFromYouTube(ch.dataSource === 'connected' || Boolean(ch.youtubeChannelId));
    setWatchHours365d(ch.stats.watchHours365d > 0 ? String(ch.stats.watchHours365d) : '');
    setShortsViews90d(ch.stats.shortsViews90d > 0 ? String(ch.stats.shortsViews90d) : '');
    setAvgCtr(ch.stats.avgCtr > 0 ? String(ch.stats.avgCtr) : '');
    setAvgViewDuration(ch.stats.avgViewDuration === '0:00' ? '' : ch.stats.avgViewDuration);
    setYtError(null);
    setYtSuccess(null);
  };

  const handleFetchChannelData = async () => {
    const q = handle.trim() || youtubeChannelId?.trim() || name.trim();
    if (q.length < 2) {
      setYtError(
        lang === 'bn'
          ? 'অনুগ্রহ করে চ্যানেলের @handle (যেমন @MeditateWithPriyom), চ্যানেল URL বা Channel ID লিখুন।'
          : 'Please enter a YouTube @handle (e.g. @MeditateWithPriyom), Channel URL, or Channel ID.',
      );
      return;
    }
    setYtError(null);
    setYtSuccess(null);
    setYtSyncing(true);
    try {
      const {channel: snap} = await api.fetchYouTubeChannel(q);
      // Auto-populate ONLY public YouTube Data API v3 fields; strictly preserve all optional manual Studio analytics!
      setYoutubeChannelId(snap.youtubeChannelId);
      setName(snap.channelTitle || snap.name);
      if (snap.handle) setHandle(snap.handle);
      if (snap.description) setDescription(snap.description);
      if (snap.channelIconUrl || snap.avatarUrl) {
        setChannelIconUrl(snap.channelIconUrl || snap.avatarUrl);
      }
      setSubscribers(String(snap.subscribers));
      setVideoCount(snap.videoCount);
      setTotalViews(snap.totalViews);
      setUploads90d(String(snap.uploads90d));
      setRecentVideos(snap.recentVideos);
      setDataSource('connected');
      setSyncedFromYouTube(true);
      setYtSuccess(
        lang === 'bn'
          ? `"${snap.channelTitle}" থেকে পাবলিক ডেটা সিঙ্ক হয়েছে (${snap.subscribers.toLocaleString('en-US')} সাবস্ক্রাইবার, ${snap.videoCount.toLocaleString('en-US')}টি ভিডিও, সাম্প্রতিক ${snap.recentVideos.length}টি আপলোড)। সংরক্ষণ করতে Save ক্লিক করুন।`
          : `Auto-fetched "${snap.channelTitle}" (${snap.subscribers.toLocaleString('en-US')} subscribers, ${snap.videoCount.toLocaleString('en-US')} total videos, ${snap.recentVideos.length} recent uploads). Your manual Studio analytics were preserved. Click Save to apply.`,
      );
    } catch (err) {
      setYtError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'YouTube Data API থেকে চ্যানেলের তথ্য আনা যায়নি।'
            : 'Could not fetch channel data from YouTube Data API.',
      );
    } finally {
      setYtSyncing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || savingChannel) return;
    setSaveError(null);
    setSavingChannel(true);

    const subsNum = Math.max(0, Number(subscribers) || 0);
    const whNum = watchHours365d.trim() ? Math.max(0, Number(watchHours365d) || 0) : 0;
    const shortsNum = shortsViews90d.trim() ? Math.max(0, Number(shortsViews90d) || 0) : 0;
    const uploadsNum = Math.max(0, Number(uploads90d) || 0);
    const ctrNum = avgCtr.trim() ? Math.max(0, Math.min(40, Number(avgCtr) || 0)) : 0;

    const trimmedHandle = handle.trim();
    const formattedHandle = trimmedHandle
      ? /^https?:\/\//i.test(trimmedHandle) || /^UC[A-Za-z0-9_-]{22}$/.test(trimmedHandle)
        ? trimmedHandle
        : trimmedHandle.startsWith('@')
          ? trimmedHandle
          : `@${trimmedHandle.replace(/\s+/g, '')}`
      : '';

    const nextSource: ChannelDataSource = dataSource === 'connected' ? 'connected' : 'manual';
    const syncedTimestamp = syncedFromYouTube ? new Date().toISOString() : undefined;

    try {
      if (editingId === 'new') {
        const created: Channel = {
          id: `ch_${Date.now()}`,
          youtubeChannelId,
          name: name.trim(),
          handle: formattedHandle,
          niche: niche.trim(),
          language: contentLang,
          description: description.trim(),
          avatarUrl: channelIconUrl,
          channelIconUrl,
          totalViews,
          videoCount,
          lastSyncedAt: syncedTimestamp,
          dataSource: nextSource,
          stats: {
            subscribers: subsNum,
            subscribersDelta28d: 0,
            watchHours365d: whNum,
            watchHoursDelta28d: 0,
            shortsViews90d: shortsNum,
            shortsViewsDelta28d: 0,
            uploads90d: uploadsNum,
            avgCtr: ctrNum,
            avgViewDuration: avgViewDuration.trim() || '0:00',
            monthlyViews: 0,
            monthlySubVelocity: 0,
            monthlyWatchHourVelocity: 0,
          },
          performanceSeries: EMPTY_PERFORMANCE_SERIES,
          recentVideos,
          createdAt: new Date().toISOString(),
        };
        await onAddChannel(created);
      } else if (editingId) {
        const existing = channels.find((c) => c.id === editingId);
        if (existing) {
          const isConnected = nextSource === 'connected';
          const resolvedIcon = channelIconUrl ?? existing.channelIconUrl ?? existing.avatarUrl;
          await onUpdateChannel({
            ...existing,
            youtubeChannelId: youtubeChannelId ?? existing.youtubeChannelId,
            name: name.trim(),
            handle: formattedHandle,
            niche: niche.trim(),
            language: contentLang,
            description: description.trim(),
            avatarUrl: resolvedIcon,
            channelIconUrl: resolvedIcon,
            totalViews: totalViews ?? existing.totalViews,
            videoCount: videoCount ?? existing.videoCount,
            lastSyncedAt: syncedTimestamp ?? existing.lastSyncedAt,
            dataSource: nextSource,
            stats: {
              ...existing.stats,
              subscribers: subsNum,
              subscribersDelta28d: isConnected ? existing.stats.subscribersDelta28d : 0,
              watchHours365d: whNum,
              watchHoursDelta28d: isConnected ? existing.stats.watchHoursDelta28d : 0,
              shortsViews90d: shortsNum,
              shortsViewsDelta28d: isConnected ? existing.stats.shortsViewsDelta28d : 0,
              uploads90d: uploadsNum,
              avgCtr: ctrNum,
              avgViewDuration: avgViewDuration.trim() || '0:00',
              monthlyViews: isConnected ? existing.stats.monthlyViews : 0,
              monthlySubVelocity: isConnected ? existing.stats.monthlySubVelocity : 0,
              monthlyWatchHourVelocity: isConnected ? existing.stats.monthlyWatchHourVelocity : 0,
            },
            performanceSeries: isConnected ? existing.performanceSeries : EMPTY_PERFORMANCE_SERIES,
            recentVideos,
          });
        }
      }
      setEditingId(null);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save channel changes to Supabase.',
      );
    } finally {
      setSavingChannel(false);
    }
  };

  const autoTag = syncedFromYouTube ? (
    <span className="ml-1.5 text-[11px] font-medium text-emerald-400">
      · {lang === 'bn' ? 'YouTube থেকে অটো-সিঙ্ক' : 'Auto-fetched'}
    </span>
  ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.channels.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.channels.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.channels.addChannelBtn}</span>
        </button>
      </div>

      {saveError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{saveError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="text-rose-300/80 hover:text-rose-100 cursor-pointer shrink-0"
            aria-label={t.common.close}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Add / Edit Channel Form */}
      {editingId && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-700 bg-[#111827] p-6 space-y-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              {editingId === 'new' ? t.channels.formAddTitle : t.channels.formEditTitle}
            </h2>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Section 1: Public YouTube Channel Details & Auto-Sync */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Youtube className="h-4 w-4 text-rose-500 shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {lang === 'bn'
                    ? 'চ্যানেল প্রোফাইল ও পাবলিক YouTube ডেটা (ফ্রি অটো-সিঙ্ক)'
                    : 'Channel Profile & Public YouTube Data (Free Auto-Sync)'}
                </h3>
              </div>
              {syncedFromYouTube && (
                <span className="text-[11px] font-medium text-emerald-400">
                  {lang === 'bn' ? 'YouTube Data API v3 সিঙ্কড' : 'Synced via YouTube API'}
                </span>
              )}
            </div>

            {/* Channel Handle / URL + Fetch Channel Data Button */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn'
                  ? 'চ্যানেল হ্যান্ডেল (@handle), URL অথবা Channel ID'
                  : 'Channel Handle (@handle), URL, or Channel ID'}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="@MeditateWithPriyom or https://youtube.com/@handle"
                  className="flex-1 rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleFetchChannelData}
                  disabled={ytSyncing}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ytSyncing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {ytSyncing
                      ? lang === 'bn'
                        ? 'ডেটা আনা হচ্ছে...'
                        : 'Fetching...'
                      : lang === 'bn'
                        ? 'Fetch Channel Data'
                        : 'Fetch Channel Data'}
                  </span>
                </button>
              </div>
              {ytError && (
                <div className="mt-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <span className="leading-relaxed">{ytError}</span>
                </div>
              )}
              {ytSuccess && (
                <div className="mt-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-300">
                  <Check className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                  <span className="leading-relaxed">{ytSuccess}</span>
                </div>
              )}
            </div>

            {/* Channel Icon + Auto-fetched Summary Banner */}
            {(channelIconUrl || syncedFromYouTube) && (
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <ChannelAvatar
                    name={name.trim() || 'Channel'}
                    avatarUrl={channelIconUrl}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {name.trim() || (lang === 'bn' ? 'চ্যানেলের নাম' : 'Channel Name')}
                      {autoTag}
                    </p>
                    <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
                      {[
                        typeof totalViews === 'number'
                          ? `${totalViews.toLocaleString('en-US')} ${lang === 'bn' ? 'মোট ভিউ' : 'total views'}`
                          : null,
                        typeof videoCount === 'number'
                          ? `${videoCount.toLocaleString('en-US')} ${lang === 'bn' ? 'টি মোট ভিডিও' : 'total videos'}`
                          : null,
                        recentVideos.length > 0
                          ? `${recentVideos.length} ${lang === 'bn' ? 'টি সাম্প্রতিক ভিডিও SEO কনটেক্সটে যুক্ত' : 'recent videos loaded for AI SEO'}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.nameLabel} * {autoTag}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.nicheLabel}
                </label>
                <input
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder={
                    lang === 'bn' ? 'যেমন: মেডিটেশন, শিক্ষা, ভ্লগ, গেমিং' : 'e.g. Meditation, Education, Vlogs'
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.langLabel}
                </label>
                <select
                  value={contentLang}
                  onChange={(e) => setContentLang(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                >
                  <option value="Bengali">বাংলা (Bengali)</option>
                  <option value="English">English</option>
                  <option value="Banglish">Banglish (BN + EN)</option>
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.descLabel} {autoTag}
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.subsLabel} {autoTag}
                </label>
                <input
                  type="number"
                  min={0}
                  value={subscribers}
                  onChange={(e) => setSubscribers(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.uploads90Label} {autoTag}
                </label>
                <input
                  type="number"
                  min={0}
                  value={uploads90d}
                  onChange={(e) => setUploads90d(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.sourceLabel}
                </label>
                <select
                  value={dataSource === 'demo' ? 'manual' : dataSource}
                  onChange={(e) => setDataSource(e.target.value as ChannelDataSource)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                >
                  <option value="manual">{t.channels.sourceManual}</option>
                  <option value="connected">{t.common.connectedData}</option>
                </select>
              </div>
            </div>

            {/* Preview of Auto-Fetched Recent Videos (also fed into AI SEO Assistant) */}
            {recentVideos.length > 0 && (
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-200">
                    {lang === 'bn'
                      ? `সাম্প্রতিক আপলোড (${recentVideos.length}টি)`
                      : `Recent Videos (${recentVideos.length})`}
                    <span className="ml-1.5 font-normal text-emerald-400">
                      · {lang === 'bn' ? 'AI SEO কনটেক্সটে ব্যবহৃত হবে' : 'Used as AI SEO context'}
                    </span>
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {recentVideos.slice(0, 4).map((v) => {
                    const thumb = sanitizeExternalUrl(v.thumbnailUrl);
                    return (
                      <div
                        key={v.id}
                        className="flex items-center gap-2.5 rounded-md border border-slate-800/80 bg-[#111827] p-2"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={v.title}
                            referrerPolicy="no-referrer"
                            className="h-9 w-16 rounded object-cover shrink-0 bg-slate-900"
                          />
                        ) : (
                          <PlaySquare className="h-4 w-4 text-slate-500 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-slate-200 truncate">{v.title}</p>
                          <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
                            {v.views.toLocaleString('en-US')} views · {v.publishedAt}
                            {v.tags && v.tags.length > 0 ? ` · ${v.tags.length} tags` : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Optional Manual Analytics (From YouTube Studio) */}
          <div className="rounded-xl border border-slate-800 bg-[#0B0F17]/70 p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-slate-400 shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {lang === 'bn'
                    ? 'ঐচ্ছিক ম্যানুয়াল অ্যানালিটিক্স (YouTube Studio থেকে)'
                    : 'Optional Manual Analytics (From YouTube Studio)'}
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {lang === 'bn'
                  ? 'YouTube-এর পাবলিক API এই প্রাইভেট স্টুডিও ডেটাগুলো দেয় না। এগুলো সম্পূর্ণ ঐচ্ছিক—খালি রাখলেও সেভ বা AI SEO জেনারেশনে কোনো সমস্যা হবে না, এবং পুনরায় YouTube সিঙ্ক করলে আপনার দেওয়া মান অক্ষুণ্ণ থাকবে।'
                  : 'YouTube’s public API does not expose these private Studio metrics. All fields below are completely optional—leaving them blank never blocks saving or AI SEO generation, and re-fetching YouTube data preserves any values you enter.'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.watchHoursLabel}{' '}
                  <span className="text-slate-500 font-normal">
                    ({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={watchHours365d}
                  onChange={(e) => setWatchHours365d(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2 text-sm text-white placeholder-slate-500 font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.shortsViewsLabel}{' '}
                  <span className="text-slate-500 font-normal">
                    ({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={shortsViews90d}
                  onChange={(e) => setShortsViews90d(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2 text-sm text-white placeholder-slate-500 font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.ctrLabel}{' '}
                  <span className="text-slate-500 font-normal">
                    ({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})
                  </span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={40}
                  value={avgCtr}
                  onChange={(e) => setAvgCtr(e.target.value)}
                  placeholder="e.g. 6.2"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2 text-sm text-white placeholder-slate-500 font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.channels.avdLabel}{' '}
                  <span className="text-slate-500 font-normal">
                    ({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})
                  </span>
                </label>
                <input
                  type="text"
                  value={avgViewDuration}
                  onChange={(e) => setAvgViewDuration(e.target.value)}
                  placeholder="e.g. 4:15"
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2 text-sm text-white placeholder-slate-500 font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={savingChannel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
            >
              {savingChannel && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{savingChannel ? t.common.saving : t.common.save}</span>
            </button>
          </div>
        </form>
      )}

      {/* Channel List */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {channels.map((ch) => {
          const isActive = ch.id === activeChannelId;
          const chTasksCount = tasks.filter((x) => x.channelId === ch.id && !x.completed).length;
          const chRemCount = reminders.filter((x) => x.channelId === ch.id && !x.completed).length;
          const chCalCount = calendarItems.filter((x) => x.channelId === ch.id).length;
          const chSeoCount = seoHistory.filter((x) => x.channelId === ch.id).length;

          return (
            <div
              key={ch.id}
              className={`rounded-xl border p-6 flex flex-col justify-between gap-5 ${
                isActive
                  ? 'border-rose-500/70 bg-[#141C2B]'
                  : 'border-slate-800/90 bg-[#111827]'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ChannelAvatar
                      name={ch.name.trim() || (lang === 'bn' ? 'আমার চ্যানেল' : 'My Channel')}
                      avatarUrl={ch.channelIconUrl || ch.avatarUrl}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-white truncate">
                          {ch.name.trim() || (lang === 'bn' ? 'আমার চ্যানেল (নাম সেট করুন)' : 'My Channel (Set Name)')}
                        </h3>
                        {isActive && (
                          <span className="text-xs font-medium text-emerald-400 whitespace-nowrap shrink-0">
                            · {t.channels.activeLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {[
                          ch.handle.trim(),
                          ch.niche.trim() || (lang === 'bn' ? 'চ্যানেলের নিশ সেট করা হয়নি' : 'Channel niche not set yet'),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <p className="mt-0.5 text-xs">
                        <span className="text-emerald-400">
                          {ch.dataSource === 'connected' ? t.common.connectedData : t.common.manualData}
                        </span>
                        {typeof ch.videoCount === 'number' && ch.videoCount > 0 && (
                          <span className="text-slate-500 font-mono-tabular">
                            {' '}
                            · {ch.videoCount.toLocaleString('en-US')}{' '}
                            {lang === 'bn' ? 'ভিডিও' : 'videos'}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Channel Metrics Strip */}
                <div className="grid grid-cols-3 gap-4 py-3.5 border-y border-slate-800/80">
                  <div>
                    <p className="text-xs text-slate-400">{t.dashboard.subscribers}</p>
                    <p className="mt-0.5 text-base font-bold text-white font-mono-tabular">
                      {ch.stats.subscribers.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">{t.dashboard.watchHours}</p>
                    <p className="mt-0.5 text-base font-bold text-white font-mono-tabular">
                      {ch.stats.watchHours365d > 0
                        ? `${ch.stats.watchHours365d.toLocaleString('en-US')}h`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">
                      {typeof ch.totalViews === 'number' && ch.totalViews > 0 && ch.stats.shortsViews90d === 0
                        ? lang === 'bn'
                          ? 'মোট চ্যানেল ভিউ'
                          : 'Total Views'
                        : t.dashboard.shortsViews}
                    </p>
                    <p className="mt-0.5 text-base font-bold text-white font-mono-tabular">
                      {(() => {
                        const val =
                          ch.stats.shortsViews90d > 0
                            ? ch.stats.shortsViews90d
                            : ch.totalViews ?? 0;
                        if (val <= 0) return '—';
                        return val >= 1_000_000
                          ? `${(val / 1_000_000).toFixed(1)}M`
                          : val.toLocaleString('en-US');
                      })()}
                    </p>
                  </div>
                </div>

                {/* Isolated Workspace Counts */}
                <p className="text-xs text-slate-400 font-mono-tabular">
                  {chCalCount} {lang === 'bn' ? 'দিনের ক্যালেন্ডার' : 'cal days'} · {chTasksCount}{' '}
                  {lang === 'bn' ? 'বাকি টাস্ক' : 'open tasks'} · {chRemCount}{' '}
                  {lang === 'bn' ? 'রিমাইন্ডার' : 'reminders'} · {chSeoCount} SEO
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2">
                  {!isActive ? (
                    <button
                      type="button"
                      onClick={() => onSwitchChannel(ch.id)}
                      className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap cursor-pointer"
                    >
                      {t.channels.switchBtn}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 px-2 py-1">
                      <Check className="h-3.5 w-3.5" />
                      {t.channels.activeLabel}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditForm(ch)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{t.channels.editStatsBtn}</span>
                  </button>
                </div>

                {channels.length > 1 && (
                  <div>
                    {confirmDeleteId === ch.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            setSaveError(null);
                            try {
                              await onDeleteChannel(ch.id);
                              setConfirmDeleteId(null);
                            } catch (err) {
                              setSaveError(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to delete channel from Supabase.',
                              );
                            }
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-500 cursor-pointer"
                        >
                          {t.common.delete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ch.id)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
                        aria-label={t.channels.deleteBtn}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Shield className="h-4 w-4 text-slate-500 shrink-0" />
        <span>{t.channels.isolatedNotice}</span>
      </div>
    </div>
  );
};
