import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  HardDrive,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AiAutoScheduleResponse,
  AutoSchedulePreferences,
  CalendarItem,
  Channel,
  Language,
  PreferredTimeWindow,
  ReminderItem,
  TaskCadence,
  TaskCategory,
  TaskItem,
  TaskSourceTag,
} from '../types';
import type {DbContentCalendarItem, DbVideoIdea} from '../lib/supabaseDb';
import {translations} from '../i18n';
import {api} from '../lib/api';

interface TaskManagerViewProps {
  lang: Language;
  channel: Channel;
  tasks: TaskItem[];
  calendarItems: CalendarItem[];
  dbContentCalendar: DbContentCalendarItem[];
  videoIdeas: DbVideoIdea[];
  onAddTask: (task: Omit<TaskItem, 'id' | 'createdAt'>) => void;
  onAddTasksBatch: (tasks: Omit<TaskItem, 'id' | 'createdAt'>[]) => void;
  onAddRemindersBatch: (reminders: Omit<ReminderItem, 'id'>[]) => void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
}

const WEEKDAY_CHIPS: {day: number; bn: string; en: string}[] = [
  {day: 0, bn: 'রবি', en: 'Sun'},
  {day: 1, bn: 'সোম', en: 'Mon'},
  {day: 2, bn: 'মঙ্গল', en: 'Tue'},
  {day: 3, bn: 'বুধ', en: 'Wed'},
  {day: 4, bn: 'বৃহঃ', en: 'Thu'},
  {day: 5, bn: 'শুক্র', en: 'Fri'},
  {day: 6, bn: 'শনি', en: 'Sat'},
];

const TIME_WINDOWS: {key: PreferredTimeWindow; bn: string; en: string; range: string}[] = [
  {key: 'morning', bn: 'সকাল', en: 'Morning', range: '07:00–11:30'},
  {key: 'afternoon', bn: 'দুপুর / বিকেল', en: 'Afternoon', range: '12:00–16:30'},
  {key: 'evening', bn: 'সন্ধ্যা (প্রাইম টাইম)', en: 'Evening (Prime)', range: '17:30–21:30'},
  {key: 'night', bn: 'রাত', en: 'Night', range: '21:30–23:30'},
  {key: 'flexible', bn: 'ফ্লেক্সিবল', en: 'Flexible', range: '09:00–21:30'},
];

function isTaskOverdue(task: TaskItem): boolean {
  if (task.completed || !task.dueDate) return false;
  const timePart = task.dueTime && /^\d{2}:\d{2}$/.test(task.dueTime) ? task.dueTime : '23:59';
  const dueTs = new Date(`${task.dueDate}T${timePart}:00`).getTime();
  return !Number.isNaN(dueTs) && dueTs < Date.now();
}

function getLocalDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function mapCategoryToReminderCategory(category: TaskCategory): ReminderItem['category'] {
  if (category === 'shorts_upload' || category === 'long_upload') return 'upload';
  if (category === 'thumbnail') return 'thumbnail';
  if (category === 'seo') return 'seo';
  return 'general';
}

function formatSourceTagLabel(tag: TaskSourceTag | undefined, lang: Language): string {
  if (tag === 'recent_posts') {
    return lang === 'bn' ? 'AI · সাম্প্রতিক পোস্ট বিশ্লেষণ' : 'AI · Recent Posts Analysis';
  }
  if (tag === 'content_calendar') {
    return lang === 'bn' ? 'AI · ৩০-দিনের ক্যালেন্ডার' : 'AI · 30-Day Calendar';
  }
  return lang === 'bn' ? 'AI · পোস্ট + ৩০-দিনের ক্যালেন্ডার' : 'AI · Posts + 30-Day Calendar';
}

export const TaskManagerView: React.FC<TaskManagerViewProps> = ({
  lang,
  channel,
  tasks,
  calendarItems,
  dbContentCalendar,
  videoIdeas,
  onAddTask,
  onAddTasksBatch,
  onAddRemindersBatch,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
}) => {
  const t = translations[lang];
  const [cadenceFilter, setCadenceFilter] = useState<'all' | TaskCadence>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'ai' | 'manual'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'overdue' | 'completed'>(
    'all',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);

  // AI Smart Auto-Schedule panel state
  const [showAutoSchedule, setShowAutoSchedule] = useState(false);
  const [prefs, setPrefs] = useState<AutoSchedulePreferences>({
    timeWindow: 'evening',
    activeDays: [0, 1, 2, 3, 4, 5, 6],
    maxTasksPerDay: 2,
    horizonDays: 7,
    lookbackMonths: 3,
    createReminders: true,
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiAutoScheduleResponse | null>(null);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState<Record<number, boolean>>({});

  // Feedback state
  const [feedback, setFeedback] = useState<{type: 'success' | 'error'; message: string} | null>(
    null,
  );

  // Manual Task form state
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [cadence, setCadence] = useState<TaskCadence>('daily');
  const [category, setCategory] = useState<TaskCategory>('shorts_upload');
  const [dueDate, setDueDate] = useState(getLocalDateStr());
  const [dueTime, setDueTime] = useState('19:00');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');

  const pendingCount = useMemo(() => tasks.filter((item) => !item.completed).length, [tasks]);
  const overdueCount = useMemo(() => tasks.filter((item) => isTaskOverdue(item)).length, [tasks]);
  const completedCount = useMemo(() => tasks.filter((item) => item.completed).length, [tasks]);
  const aiScheduledCount = useMemo(
    () => tasks.filter((item) => item.source === 'ai_auto_schedule').length,
    [tasks],
  );

  // Combine 30-day planner items + saved Supabase content_calendar entries
  const mergedCalendarPlans = useMemo(() => {
    const seen = new Set<string>();
    const combined: {
      title: string;
      format: string;
      topic?: string;
      hook?: string;
      status?: string;
      scheduledDate?: string;
    }[] = [];

    for (const item of calendarItems) {
      const key = item.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      combined.push({
        title: item.title,
        format: item.format,
        topic: item.topic,
        hook: item.hook,
        status: item.status,
      });
    }

    for (const row of dbContentCalendar) {
      const key = row.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      combined.push({
        title: row.title,
        format: row.content_type || 'long',
        topic: row.notes || undefined,
        status: row.status || 'planned',
        scheduledDate: row.scheduled_at ? row.scheduled_at.slice(0, 10) : undefined,
      });
    }

    return combined;
  }, [calendarItems, dbContentCalendar]);

  const recentVideosInLookback = useMemo(() => {
    const cutoff = Date.now() - prefs.lookbackMonths * 31 * 86_400_000;
    const all = channel.recentVideos ?? [];
    const matched = all.filter((v) => {
      const ts = v.publishedAtIso || v.publishedAt;
      const ms = ts ? Date.parse(ts) : NaN;
      return !Number.isNaN(ms) && ms >= cutoff;
    });
    return matched.length > 0 ? matched : all;
  }, [channel.recentVideos, prefs.lookbackMonths]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({type, message});
  };

  const resetForm = () => {
    setEditingTask(null);
    setTitle('');
    setNotes('');
    setCadence('daily');
    setCategory('shorts_upload');
    setDueDate(getLocalDateStr());
    setDueTime('19:00');
    setPriority('medium');
    setShowForm(false);
  };

  const openCreateForm = () => {
    if (showForm && !editingTask) {
      resetForm();
      return;
    }
    setEditingTask(null);
    setTitle('');
    setNotes('');
    setCadence('daily');
    setCategory('shorts_upload');
    setDueDate(getLocalDateStr());
    setDueTime('19:00');
    setPriority('medium');
    setShowForm(true);
  };

  const openEditForm = (task: TaskItem) => {
    setEditingTask(task);
    setTitle(task.title);
    setNotes(task.notes ?? '');
    setCadence(task.cadence);
    setCategory(task.category);
    setDueDate(task.dueDate);
    setDueTime(task.dueTime ?? '19:00');
    setPriority(task.priority);
    setShowForm(true);
  };

  const toggleActiveDay = (day: number) => {
    setPrefs((prev) => {
      const exists = prev.activeDays.includes(day);
      if (exists && prev.activeDays.length === 1) {
        return prev; // Keep at least 1 active day selected
      }
      const nextDays = exists
        ? prev.activeDays.filter((d) => d !== day)
        : [...prev.activeDays, day].sort((a, b) => a - b);
      return {...prev, activeDays: nextDays};
    });
  };

  const handleGenerateSmartSchedule = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const {schedule} = await api.generateSmartSchedule({
        channel,
        calendarPlans: mergedCalendarPlans,
        videoIdeas: videoIdeas.slice(0, 12).map((vi) => ({
          title: vi.title,
          format: vi.video_format || undefined,
          priority: vi.priority || undefined,
          hook: vi.hook || undefined,
        })),
        existingTaskTitles: tasks.filter((tk) => !tk.completed).map((tk) => tk.title),
        preferences: prefs,
        startDate: getLocalDateStr(),
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        uiLanguage: lang,
      });

      setAiResult(schedule);
      const allSelected: Record<number, boolean> = {};
      schedule.tasks.forEach((_, idx) => {
        allSelected[idx] = true;
      });
      setSelectedSuggestionIdx(allSelected);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'AI স্মার্ট অটো-শিডিউল তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not generate AI Smart Auto-Schedule. Please try again.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAutoSchedule = () => {
    if (!aiResult) return;
    const chosen = aiResult.tasks.filter((_, idx) => selectedSuggestionIdx[idx]);
    if (chosen.length === 0) {
      setAiError(
        lang === 'bn'
          ? 'অন্তত ১টি সাজেস্ট করা টাস্ক নির্বাচন করুন।'
          : 'Please select at least one suggested task to save.',
      );
      return;
    }

    const newTasks: Omit<TaskItem, 'id' | 'createdAt'>[] = chosen.map((item) => ({
      channelId: channel.id,
      title: item.title,
      notes: item.notes || undefined,
      cadence: item.cadence,
      category: item.category,
      dueDate: item.dueDate,
      dueTime: item.dueTime,
      reminderTime: item.reminderTime,
      priority: item.priority,
      completed: false,
      source: 'ai_auto_schedule',
      sourceTag: item.sourceTag,
      aiReason: item.aiReason,
    }));

    onAddTasksBatch(newTasks);

    let createdReminderCount = 0;
    if (prefs.createReminders) {
      const reminders: Omit<ReminderItem, 'id'>[] = chosen
        .filter((item) => Boolean(item.dueDate && item.reminderTime))
        .map((item) => {
          const dt = new Date(`${item.dueDate}T${item.reminderTime}:00`);
          const scheduledAt = Number.isNaN(dt.getTime())
            ? new Date(Date.now() + 3_600_000).toISOString()
            : dt.toISOString();
          return {
            channelId: channel.id,
            title: item.title,
            note: `${formatSourceTagLabel(item.sourceTag, lang)} — ${item.aiReason || item.notes}`,
            scheduledAt,
            category: mapCategoryToReminderCategory(item.category),
            repeat: 'none',
            completed: false,
          };
        });
      if (reminders.length > 0) {
        onAddRemindersBatch(reminders);
        createdReminderCount = reminders.length;
      }
    }

    setAiResult(null);
    setShowAutoSchedule(false);
    showToast(
      'success',
      lang === 'bn'
        ? `AI স্মার্ট শিডিউল থেকে ${newTasks.length}টি টাস্ক${createdReminderCount > 0 ? ` ও ${createdReminderCount}টি রিমাইন্ডার` : ''} সংরক্ষিত হয়েছে।`
        : `Saved ${newTasks.length} AI auto-scheduled tasks${createdReminderCount > 0 ? ` and ${createdReminderCount} reminders` : ''}.`,
    );
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((task) => {
        if (cadenceFilter !== 'all' && task.cadence !== cadenceFilter) return false;
        if (categoryFilter !== 'all' && task.category !== categoryFilter) return false;
        if (sourceFilter === 'ai' && task.source !== 'ai_auto_schedule') return false;
        if (sourceFilter === 'manual' && task.source === 'ai_auto_schedule') return false;
        if (statusFilter === 'pending' && task.completed) return false;
        if (statusFilter === 'overdue' && !isTaskOverdue(task)) return false;
        if (statusFilter === 'completed' && !task.completed) return false;
        if (
          q &&
          !task.title.toLowerCase().includes(q) &&
          !(task.notes ?? '').toLowerCase().includes(q) &&
          !(task.aiReason ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aOverdue = isTaskOverdue(a) ? 0 : 1;
        const bOverdue = isTaskOverdue(b) ? 0 : 1;
        return (
          Number(a.completed) - Number(b.completed) ||
          aOverdue - bOverdue ||
          a.dueDate.localeCompare(b.dueDate) ||
          (a.dueTime ?? '23:59').localeCompare(b.dueTime ?? '23:59')
        );
      });
  }, [tasks, cadenceFilter, categoryFilter, sourceFilter, statusFilter, searchQuery]);

  const uploadScheduleTasks = useMemo(() => {
    return tasks
      .filter(
        (tk) =>
          !tk.completed &&
          (tk.category === 'long_upload' ||
            tk.category === 'shorts_upload' ||
            tk.category === 'thumbnail' ||
            tk.category === 'seo'),
      )
      .sort(
        (a, b) =>
          a.dueDate.localeCompare(b.dueDate) ||
          (a.dueTime ?? '23:59').localeCompare(b.dueTime ?? '23:59'),
      );
  }, [tasks]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast(
        'error',
        lang === 'bn' ? 'অনুগ্রহ করে টাস্কের শিরোনাম লিখুন।' : 'Please enter a task title.',
      );
      return;
    }
    if (!dueDate) {
      showToast(
        'error',
        lang === 'bn' ? 'অনুগ্রহ করে তারিখ নির্বাচন করুন।' : 'Please select a due date.',
      );
      return;
    }

    if (editingTask) {
      onUpdateTask({
        ...editingTask,
        title: title.trim(),
        notes: notes.trim() || undefined,
        cadence,
        category,
        dueDate,
        dueTime: dueTime || undefined,
        priority,
      });
      showToast('success', t.tasks.successUpdated);
    } else {
      onAddTask({
        channelId: channel.id,
        title: title.trim(),
        notes: notes.trim() || undefined,
        cadence,
        category,
        dueDate,
        dueTime: dueTime || undefined,
        priority,
        completed: false,
        source: 'manual',
      });
      showToast('success', t.tasks.successAdded);
    }

    resetForm();
  };

  const handleDelete = (taskId: string) => {
    onDeleteTask(taskId);
    if (editingTask?.id === taskId) {
      resetForm();
    }
    showToast('success', t.tasks.successDeleted);
  };

  const pendingShortsUploads = tasks.filter(
    (tk) => tk.category === 'shorts_upload' && !tk.completed,
  ).length;
  const pendingLongUploads = tasks.filter(
    (tk) => tk.category === 'long_upload' && !tk.completed,
  ).length;

  const selectedCount = aiResult
    ? aiResult.tasks.filter((_, idx) => selectedSuggestionIdx[idx]).length
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.tasks.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.tasks.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setShowAutoSchedule((v) => !v);
              setAiError(null);
            }}
            className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showAutoSchedule
                ? 'border-rose-500/60 bg-rose-950/50 text-rose-100'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
            }`}
          >
            <Sparkles className="h-4 w-4 text-rose-400" />
            <span>
              {lang === 'bn' ? 'AI স্মার্ট অটো-শিডিউল' : 'AI Smart Auto-Schedule'}
            </span>
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showForm && !editingTask ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{showForm && !editingTask ? t.common.cancel : t.tasks.addTaskBtn}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2.5 rounded-lg border p-3.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            aria-label={t.common.close}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* AI Smart Auto-Schedule Panel */}
      {showAutoSchedule && (
        <div className="rounded-xl border border-rose-500/35 bg-[#111827] p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-rose-400 shrink-0" />
                <h2 className="text-base font-semibold text-white">
                  {lang === 'bn'
                    ? 'AI স্মার্ট অটো-শিডিউল (স্বয়ংক্রিয় টাস্ক প্ল্যানার)'
                    : 'AI Smart Auto-Schedule'}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                {lang === 'bn'
                  ? 'আপনার গত ১–৩ মাসের চ্যানেল ভিডিওর এনগেজমেন্ট, প্রকাশের দিন/সময় এবং ৩০-দিনের কনটেন্ট ক্যালেন্ডার বিশ্লেষণ করে আপনার সুবিধামতো সময়ে সেরা টাস্ক ও রিমাইন্ডার তৈরি করে দেবে।'
                  : 'Analyzes your last 1–3 months of channel videos (publish days, hours, views/engagement) alongside your 30-Day Calendar and saved plans to auto-schedule execution tasks in your convenient time window.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAutoSchedule(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer shrink-0"
              aria-label={t.common.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Data Sources Context Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-slate-800 bg-[#0B0F17] p-3.5 text-xs">
            <div className="flex items-center justify-between sm:block">
              <span className="text-slate-400">
                {lang === 'bn'
                  ? `সাম্প্রতিক ভিডিও (গত ${prefs.lookbackMonths} মাস)`
                  : `Recent Channel Videos (${prefs.lookbackMonths}m)`}
              </span>
              <p className="mt-0.5 text-sm font-semibold text-white font-mono-tabular">
                {recentVideosInLookback.length}{' '}
                <span className="text-xs font-normal text-slate-400">
                  {lang === 'bn' ? 'টি ভিডিও' : 'videos'}
                </span>
              </p>
            </div>
            <div className="flex items-center justify-between sm:block">
              <span className="text-slate-400">
                {lang === 'bn' ? '৩০-দিনের ক্যালেন্ডার / প্ল্যান' : '30-Day Calendar & Plans'}
              </span>
              <p className="mt-0.5 text-sm font-semibold text-white font-mono-tabular">
                {mergedCalendarPlans.length}{' '}
                <span className="text-xs font-normal text-slate-400">
                  {lang === 'bn' ? 'টি আইটেম' : 'items'}
                </span>
              </p>
            </div>
            <div className="flex items-center justify-between sm:block">
              <span className="text-slate-400">
                {lang === 'bn' ? 'সংরক্ষিত ভিডিও আইডিয়া' : 'Saved Video Ideas'}
              </span>
              <p className="mt-0.5 text-sm font-semibold text-white font-mono-tabular">
                {videoIdeas.length}{' '}
                <span className="text-xs font-normal text-slate-400">
                  {lang === 'bn' ? 'টি আইডিয়া' : 'ideas'}
                </span>
              </p>
            </div>
          </div>

          {/* User Convenience Preferences */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn' ? 'আপনার সুবিধাজনক সময়' : 'Preferred Time Window'}
              </label>
              <select
                value={prefs.timeWindow}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    timeWindow: e.target.value as PreferredTimeWindow,
                  }))
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
              >
                {TIME_WINDOWS.map((w) => (
                  <option key={w.key} value={w.key}>
                    {lang === 'bn' ? w.bn : w.en} ({w.range})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn' ? 'পোস্ট বিশ্লেষণের সময়কাল' : 'Post Analysis Lookback'}
              </label>
              <select
                value={prefs.lookbackMonths}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    lookbackMonths: Number(e.target.value) as 1 | 2 | 3,
                  }))
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
              >
                <option value={1}>{lang === 'bn' ? 'গত ১ মাস' : 'Last 1 month'}</option>
                <option value={2}>{lang === 'bn' ? 'গত ২ মাস' : 'Last 2 months'}</option>
                <option value={3}>{lang === 'bn' ? 'গত ৩ মাস' : 'Last 3 months'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn' ? 'প্রতিদিন সর্বোচ্চ টাস্ক' : 'Max Tasks / Day'}
              </label>
              <select
                value={prefs.maxTasksPerDay}
                onChange={(e) =>
                  setPrefs((prev) => ({...prev, maxTasksPerDay: Number(e.target.value)}))
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} {lang === 'bn' ? 'টি টাস্ক / দিন' : n === 1 ? 'task / day' : 'tasks / day'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn' ? 'শিডিউল মেয়াদ' : 'Schedule Horizon'}
              </label>
              <select
                value={prefs.horizonDays}
                onChange={(e) =>
                  setPrefs((prev) => ({...prev, horizonDays: Number(e.target.value)}))
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
              >
                <option value={7}>{lang === 'bn' ? 'আগামী ৭ দিন' : 'Next 7 days'}</option>
                <option value={14}>{lang === 'bn' ? 'আগামী ১৪ দিন' : 'Next 14 days'}</option>
              </select>
            </div>
          </div>

          {/* Active Days + Reminder Toggle */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">
                {lang === 'bn' ? 'সক্রিয় দিনসমূহ (যে দিনগুলোতে কাজ করবেন)' : 'Active Days'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_CHIPS.map((chip) => {
                  const active = prefs.activeDays.includes(chip.day);
                  return (
                    <button
                      key={chip.day}
                      type="button"
                      onClick={() => toggleActiveDay(chip.day)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-rose-500/60 bg-rose-600/25 text-white'
                          : 'border-slate-700 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'bn' ? chip.bn : chip.en}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.createReminders}
                  onChange={(e) =>
                    setPrefs((prev) => ({...prev, createReminders: e.target.checked}))
                  }
                  className="h-4 w-4 rounded border-slate-600 bg-[#0B0F17] text-rose-600 focus:ring-rose-500"
                />
                <span>
                  {lang === 'bn'
                    ? 'স্বয়ংক্রিয় রিমাইন্ডার তৈরি করুন'
                    : 'Auto-create reminders'}
                </span>
              </label>

              <button
                type="button"
                onClick={handleGenerateSmartSchedule}
                disabled={aiLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {aiLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {aiLoading
                    ? lang === 'bn'
                      ? 'বিশ্লেষণ ও শিডিউল তৈরি হচ্ছে...'
                      : 'Analyzing & Scheduling...'
                    : lang === 'bn'
                      ? 'AI শিডিউল তৈরি করুন'
                      : 'Generate Smart Schedule'}
                </span>
              </button>
            </div>
          </div>

          {aiError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed break-words">{aiError}</p>
              </div>
              <button
                type="button"
                onClick={() => setAiError(null)}
                className="text-rose-300 hover:text-white cursor-pointer shrink-0"
                aria-label={t.common.close}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* AI Schedule Preview & One-Click Save */}
          {aiResult && (
            <div className="space-y-4 border-t border-slate-800 pt-4">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                    <TrendingUp className="h-4 w-4" />
                    <span>
                      {lang === 'bn'
                        ? 'AI এনগেজমেন্ট ও সেরা সময় বিশ্লেষণ'
                        : 'AI Engagement & Best Timing Insight'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 font-mono-tabular">
                    <span>
                      {lang === 'bn' ? 'সেরা দিন:' : 'Best Days:'}{' '}
                      <strong className="text-white font-sans">
                        {aiResult.bestPublishDays.join(', ') || '—'}
                      </strong>
                    </span>
                    <span>
                      {lang === 'bn' ? 'সেরা সময়:' : 'Best Slot:'}{' '}
                      <strong className="text-emerald-300">{aiResult.bestTimeWindow}</strong>
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{aiResult.analysisSummary}</p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5 text-xs">
                  <span className="font-medium text-slate-200">
                    {lang === 'bn'
                      ? `প্রস্তাবিত টাস্ক (${selectedCount}/${aiResult.tasks.length} নির্বাচিত)`
                      : `Suggested Tasks (${selectedCount}/${aiResult.tasks.length} selected)`}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<number, boolean> = {};
                        const selectAll = selectedCount < aiResult.tasks.length;
                        aiResult.tasks.forEach((_, i) => {
                          next[i] = selectAll;
                        });
                        setSelectedSuggestionIdx(next);
                      }}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      {selectedCount < aiResult.tasks.length
                        ? lang === 'bn'
                          ? 'সব নির্বাচন করুন'
                          : 'Select all'
                        : lang === 'bn'
                          ? 'সব বাদ দিন'
                          : 'Clear all'}
                    </button>
                  </div>
                </div>

                <ul className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
                  {aiResult.tasks.map((item, idx) => {
                    const checked = Boolean(selectedSuggestionIdx[idx]);
                    return (
                      <li
                        key={`${item.dueDate}_${idx}`}
                        className="p-3.5 sm:px-4 flex items-start gap-3 hover:bg-slate-800/25"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSuggestionIdx((prev) => ({...prev, [idx]: !prev[idx]}))
                          }
                          className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                            checked
                              ? 'border-rose-500 bg-rose-600 text-white'
                              : 'border-slate-600 bg-[#111827]'
                          }`}
                          aria-label={item.title}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </button>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs sm:text-sm font-medium text-white">
                              {item.title}
                            </p>
                            <span className="text-[11px] font-medium text-rose-300">
                              {formatSourceTagLabel(item.sourceTag, lang)}
                            </span>
                          </div>
                          {item.notes && (
                            <p className="text-xs text-slate-400 leading-relaxed">{item.notes}</p>
                          )}
                          {item.aiReason && (
                            <p className="text-[11px] text-emerald-300/90 leading-relaxed">
                              {item.aiReason}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono-tabular pt-0.5">
                            <span className="font-sans text-slate-300">
                              {t.tasks.categories[item.category]}
                            </span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-slate-200">
                              <Calendar className="h-3 w-3 text-slate-500" />
                              {item.dueDate} {item.dueTime}
                            </span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Bell className="h-3 w-3" />
                              {lang === 'bn' ? 'রিমাইন্ডার' : 'Remind'} {item.reminderTime}
                            </span>
                            <span>·</span>
                            <span
                              className={`font-sans ${
                                item.priority === 'high'
                                  ? 'text-rose-400 font-medium'
                                  : item.priority === 'medium'
                                    ? 'text-amber-400'
                                    : 'text-slate-400'
                              }`}
                            >
                              {t.tasks.priorities[item.priority]}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAiResult(null)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleApplyAutoSchedule}
                  disabled={selectedCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {lang === 'bn'
                      ? `${selectedCount}টি টাস্ক সেভ করুন`
                      : `Save ${selectedCount} Scheduled Tasks`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inline Create / Edit Manual Task Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-700 bg-[#111827] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">
              {editingTask ? t.tasks.editFormTitle : t.tasks.formTitle}
            </h2>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="task-title"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.tasks.taskTitleLabel} *
              </label>
              <input
                id="task-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.tasks.taskTitlePlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="task-date"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.tasks.dueDateLabel} *
              </label>
              <input
                id="task-date"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="task-time"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.tasks.dueTimeLabel}
              </label>
              <input
                id="task-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="task-priority"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.tasks.priorityLabel}
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'high' | 'medium' | 'low')}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
              >
                <option value="high">{t.tasks.priorities.high}</option>
                <option value="medium">{t.tasks.priorities.medium}</option>
                <option value="low">{t.tasks.priorities.low}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="task-cadence"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.tasks.cadenceLabel}
              </label>
              <select
                id="task-cadence"
                value={cadence}
                onChange={(e) => setCadence(e.target.value as TaskCadence)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
              >
                <option value="daily">{t.tasks.daily}</option>
                <option value="weekly">{t.tasks.weekly}</option>
                <option value="monthly">{t.tasks.monthly}</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="task-category"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.tasks.categoryLabel}
              </label>
              <select
                id="task-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
              >
                {(
                  [
                    'shorts_upload',
                    'long_upload',
                    'thumbnail',
                    'seo',
                    'scripting',
                    'general',
                  ] as const
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {t.tasks.categories[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="task-notes"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.tasks.notesLabel}
              </label>
              <textarea
                id="task-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.tasks.descriptionPlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none resize-y"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      )}

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter('pending')}
          className="text-left rounded-xl border border-slate-800/90 bg-[#111827] p-4 hover:border-slate-700 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-400">{t.tasks.pendingCount}</p>
          <p className="mt-1 text-2xl font-bold text-amber-400 font-mono-tabular">{pendingCount}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('overdue')}
          className="text-left rounded-xl border border-slate-800/90 bg-[#111827] p-4 hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs text-slate-400">{t.tasks.overdueCount}</p>
            {overdueCount > 0 && <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
          </div>
          <p
            className={`mt-1 text-2xl font-bold font-mono-tabular ${
              overdueCount > 0 ? 'text-rose-400' : 'text-slate-300'
            }`}
          >
            {overdueCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('completed')}
          className="text-left rounded-xl border border-slate-800/90 bg-[#111827] p-4 hover:border-slate-700 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-400">{t.tasks.completedCount}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400 font-mono-tabular">
            {completedCount}
          </p>
        </button>

        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-4">
          <p className="text-xs text-slate-400">
            {t.common.short} / {t.common.long}
          </p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">
            {pendingShortsUploads + pendingLongUploads}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
            {pendingShortsUploads} {t.common.short} · {pendingLongUploads} {t.common.long}
            {aiScheduledCount > 0 ? ` · ${aiScheduledCount} AI` : ''}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#111827] p-1 border border-slate-800">
            {(['all', 'pending', 'overdue', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? st === 'overdue'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {st === 'all'
                  ? t.common.all
                  : st === 'pending'
                    ? t.common.pending
                    : st === 'overdue'
                      ? `${t.tasks.overdue} (${overdueCount})`
                      : t.common.completed}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-[#111827] p-1 border border-slate-800">
            {(['all', 'daily', 'weekly', 'monthly'] as const).map((cad) => (
              <button
                key={cad}
                type="button"
                onClick={() => setCadenceFilter(cad)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cadenceFilter === cad
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cad === 'all' ? t.tasks.cadenceAll : t.tasks[cad]}
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | TaskCategory)}
            className="rounded-lg border border-slate-800 bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
          >
            <option value="all">{t.tasks.categories.all}</option>
            <option value="shorts_upload">{t.tasks.categories.shorts_upload}</option>
            <option value="long_upload">{t.tasks.categories.long_upload}</option>
            <option value="thumbnail">{t.tasks.categories.thumbnail}</option>
            <option value="seo">{t.tasks.categories.seo}</option>
            <option value="scripting">{t.tasks.categories.scripting}</option>
            <option value="general">{t.tasks.categories.general}</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'ai' | 'manual')}
            className="rounded-lg border border-slate-800 bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
          >
            <option value="all">{lang === 'bn' ? 'সব সোর্স' : 'All Sources'}</option>
            <option value="ai">{lang === 'bn' ? 'AI অটো-শিডিউল' : 'AI Scheduled'}</option>
            <option value="manual">{lang === 'bn' ? 'ম্যানুয়াল টাস্ক' : 'Manual Tasks'}</option>
          </select>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.common.search}
            className="w-full rounded-lg border border-slate-800 bg-[#111827] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Main Split: Task List + Upload/Production Schedule */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 space-y-3">
          <div className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
            {filteredTasks.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-white">{t.tasks.emptyTitle}</p>
                <p className="mt-1 text-xs text-slate-400">{t.tasks.emptyDesc}</p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAutoSchedule(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-rose-400" />
                    <span>{lang === 'bn' ? 'AI স্মার্ট অটো-শিডিউল' : 'AI Smart Auto-Schedule'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500 cursor-pointer"
                  >
                    {t.tasks.addTaskBtn}
                  </button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/70">
                {filteredTasks.map((task) => {
                  const overdue = isTaskOverdue(task);
                  const isAiTask = task.source === 'ai_auto_schedule';
                  return (
                    <li
                      key={task.id}
                      className="p-4 sm:px-6 flex items-start justify-between gap-4 hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          className="mt-0.5 text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer shrink-0"
                          aria-label={task.title}
                        >
                          {task.completed ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                          ) : (
                            <Circle className="h-5 w-5" />
                          )}
                        </button>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`text-sm font-medium ${
                                task.completed ? 'line-through text-slate-500' : 'text-slate-100'
                              }`}
                            >
                              {task.title}
                            </p>
                            {isAiTask && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-300">
                                <Sparkles className="h-3 w-3 text-rose-400 shrink-0" />
                                <span>{formatSourceTagLabel(task.sourceTag, lang)}</span>
                              </span>
                            )}
                          </div>
                          {task.notes && (
                            <p className="mt-1 text-xs text-slate-400 leading-relaxed whitespace-pre-line">
                              {task.notes}
                            </p>
                          )}
                          {task.aiReason && (
                            <p className="mt-1 text-[11px] text-emerald-300/85 leading-relaxed">
                              {task.aiReason}
                            </p>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            {overdue && (
                              <>
                                <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  <span>{t.tasks.overdue}</span>
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className="text-slate-300">
                              {t.tasks.categories[task.category]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{t.tasks[task.cadence]}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-mono-tabular ${overdue ? 'text-rose-300' : ''}`}
                            >
                              {task.dueDate}
                              {task.dueTime ? ` ${task.dueTime}` : ''}
                            </span>
                            {task.reminderTime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-amber-300/90 font-mono-tabular">
                                  <Bell className="h-3 w-3" />
                                  {task.reminderTime}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                task.priority === 'high'
                                  ? 'text-rose-400 font-medium'
                                  : task.priority === 'medium'
                                    ? 'text-amber-400'
                                    : 'text-slate-400'
                              }
                            >
                              {t.tasks.priorities[task.priority]}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(task)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200 transition-colors cursor-pointer"
                          aria-label={t.common.edit}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(task.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 transition-colors cursor-pointer"
                          aria-label={t.common.delete}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className="flex items-center gap-2 text-xs text-slate-500 px-1">
            <HardDrive className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span>{t.tasks.savedLocallyNotice}</span>
          </p>
        </div>

        {/* Upload & Production Schedule Sidebar */}
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 h-fit">
          <h2 className="text-base font-semibold text-white pb-4 border-b border-slate-800/80">
            {t.tasks.uploadScheduleTitle}
          </h2>
          {uploadScheduleTasks.length === 0 ? (
            <p className="py-6 text-xs text-slate-400">{t.dashboard.allDone}</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {uploadScheduleTasks.map((tk) => {
                const overdue = isTaskOverdue(tk);
                return (
                  <li key={tk.id} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <p className="font-medium text-rose-400">
                        {t.tasks.categories[tk.category]}
                      </p>
                      {overdue ? (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                          <AlertTriangle className="h-3 w-3" />
                          <span>{t.tasks.overdue}</span>
                        </span>
                      ) : tk.source === 'ai_auto_schedule' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-rose-300">
                          <Sparkles className="h-3 w-3" />
                          <span>AI</span>
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-slate-100 font-medium">{tk.title}</p>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono-tabular">
                      <Calendar className="h-3 w-3" />
                      <span>{tk.dueDate}</span>
                      {tk.dueTime && (
                        <>
                          <Clock className="h-3 w-3 ml-1" />
                          <span>{tk.dueTime}</span>
                        </>
                      )}
                      {tk.reminderTime && (
                        <>
                          <Bell className="h-3 w-3 ml-1 text-amber-400" />
                          <span className="text-amber-300/90">{tk.reminderTime}</span>
                        </>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
