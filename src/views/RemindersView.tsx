import React, {useEffect, useState} from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {Channel, Language, ReminderItem, ReminderRepeat, TaskItem} from '../types';
import {translations} from '../i18n';

interface RemindersViewProps {
  lang: Language;
  channel: Channel;
  reminders: ReminderItem[];
  tasks: TaskItem[];
  onAddReminder: (rem: Omit<ReminderItem, 'id'>) => void;
  onToggleReminder: (id: string) => void;
  onSnoozeReminder: (id: string, minutes: number) => void;
  onDeleteReminder: (id: string) => void;
  onToggleTask: (taskId: string) => void;
  onTriggerAlert: (title: string, body: string) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  lang,
  channel,
  reminders,
  tasks,
  onAddReminder,
  onToggleReminder,
  onSnoozeReminder,
  onDeleteReminder,
  onToggleTask,
  onTriggerAlert,
}) => {
  const t = translations[lang];
  const [notifStatus, setNotifStatus] = useState<NotificationPermission | 'unsupported'>('default');
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(() => {
    const d = new Date(Date.now() + 30 * 60_000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');
  const [category, setCategory] = useState<ReminderItem['category']>('upload');

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('unsupported');
    } else {
      setNotifStatus(Notification.permission);
    }
  }, []);

  const handleRequestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('unsupported');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotifStatus(permission);
      if (permission === 'granted') {
        onTriggerAlert(
          t.appName,
          lang === 'bn'
            ? 'ব্রাউজার নোটিফিকেশন সফলভাবে চালু হয়েছে!'
            : 'Browser notifications enabled successfully!',
        );
      }
    } catch {
      setNotifStatus('denied');
    }
  };

  const handleSendTest = () => {
    onTriggerAlert(
      `${channel.name} — ${lang === 'bn' ? 'রিমাইন্ডার টেস্ট' : 'Reminder Test'}`,
      lang === 'bn'
        ? 'আপনার আপলোড ও এসইও রিমাইন্ডার সঠিকভাবে কাজ করছে।'
        : 'Your upload and SEO reminders are active and working.',
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const scheduledIso = new Date(`${date}T${time || '19:00'}:00`).toISOString();
    onAddReminder({
      channelId: channel.id,
      title: title.trim(),
      note: note.trim(),
      scheduledAt: scheduledIso,
      category,
      repeat,
      completed: false,
    });
    setTitle('');
    setNote('');
    setShowForm(false);
  };

  const sortedReminders = [...reminders].sort(
    (a, b) => Number(a.completed) - Number(b.completed) || Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt),
  );

  const dailyTasks = tasks.filter((tk) => tk.cadence === 'daily' || !tk.completed).slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.reminders.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.reminders.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{showForm ? t.common.cancel : t.reminders.addReminderBtn}</span>
        </button>
      </div>

      {/* Browser Notification Permission Control Bar */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <BellRing
            className={`h-5 w-5 shrink-0 mt-0.5 ${
              notifStatus === 'granted' ? 'text-emerald-400' : 'text-amber-400'
            }`}
          />
          <div>
            <p className="text-sm font-semibold text-white">{t.reminders.notifHeading}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {notifStatus === 'granted'
                ? t.reminders.notifGranted
                : notifStatus === 'denied'
                  ? t.reminders.notifDenied
                  : notifStatus === 'unsupported'
                    ? t.reminders.notifUnsupported
                    : t.reminders.notifDefault}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {notifStatus === 'default' && (
            <button
              type="button"
              onClick={handleRequestPermission}
              className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              {t.reminders.enableNotifBtn}
            </button>
          )}
          <button
            type="button"
            onClick={handleSendTest}
            className="rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            {t.reminders.testNotifBtn}
          </button>
        </div>
      </div>

      {/* Create Reminder Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-700 bg-[#111827] p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-white">{t.reminders.formTitle}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.reminders.remTitleLabel} *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.reminders.remTitlePlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.reminders.remDateLabel}
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.reminders.remTimeLabel}
              </label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.reminders.remRepeatLabel}
              </label>
              <select
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
              >
                <option value="none">{t.reminders.repeats.none}</option>
                <option value="daily">{t.reminders.repeats.daily}</option>
                <option value="weekly">{t.reminders.repeats.weekly}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.reminders.remCatLabel}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ReminderItem['category'])}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
              >
                {(['upload', 'thumbnail', 'seo', 'analytics', 'general'] as const).map((cat) => (
                  <option key={cat} value={cat}>
                    {t.reminders.categories[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.reminders.remNoteLabel}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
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

      {/* Split Layout: Reminders List + Daily Task Checklist */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
          <div className="p-5 sm:px-6 border-b border-slate-800/80 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">{t.reminders.upcomingHeading}</h2>
            <span className="text-xs font-mono-tabular text-slate-400">
              {reminders.filter((r) => !r.completed).length} {t.common.pending}
            </span>
          </div>

          {sortedReminders.length === 0 ? (
            <div className="p-10 text-center">
              <Bell className="h-7 w-7 text-slate-600 mx-auto" />
              <p className="mt-3 text-sm font-semibold text-white">{t.reminders.emptyTitle}</p>
              <p className="mt-1 text-xs text-slate-400">{t.reminders.emptyDesc}</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {sortedReminders.map((rem) => {
                const isDue = !rem.completed && Date.parse(rem.scheduledAt) <= Date.now();
                const formatted = new Date(rem.scheduledAt).toLocaleString(
                  lang === 'bn' ? 'bn-BD' : 'en-US',
                  {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  },
                );
                return (
                  <li
                    key={rem.id}
                    className="p-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-800/25 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleReminder(rem.id)}
                        className="mt-0.5 text-slate-400 hover:text-emerald-400 cursor-pointer"
                        aria-label={rem.title}
                      >
                        {rem.completed ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            rem.completed ? 'line-through text-slate-500' : 'text-white'
                          }`}
                        >
                          {rem.title}
                        </p>
                        {rem.note && (
                          <p className="mt-0.5 text-xs text-slate-400">{rem.note}</p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 font-mono-tabular text-slate-300">
                            <Clock className="h-3 w-3" />
                            {formatted}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{t.reminders.categories[rem.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{t.reminders.repeats[rem.repeat]}</span>
                          {isDue && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-rose-400 font-semibold">
                                {t.reminders.dueNow}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      {!rem.completed && (
                        <button
                          type="button"
                          onClick={() => onSnoozeReminder(rem.id, 15)}
                          className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          {t.reminders.snooze15}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteReminder(rem.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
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

        {/* Daily Task Checklist */}
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 h-fit">
          <h2 className="text-base font-semibold text-white pb-4 border-b border-slate-800/80">
            {t.reminders.dailyChecklistHeading}
          </h2>
          {dailyTasks.length === 0 ? (
            <p className="py-6 text-xs text-slate-400">{t.dashboard.allDone}</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {dailyTasks.map((task) => (
                <li key={task.id} className="py-3 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-400 cursor-pointer"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500" />
                    ) : (
                      <Circle className="h-4.5 w-4.5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <p
                      className={`text-sm ${
                        task.completed ? 'line-through text-slate-500' : 'text-slate-200'
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      {task.dueTime ?? task.dueDate}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
