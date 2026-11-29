import React, {useState} from 'react';
import {
  AlertCircle,
  Check,
  Compass,
  Database,
  ExternalLink,
  Info,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  Channel,
  CoachChatMessage,
  GrowthCoachReport,
  Language,
  NavSection,
  TaskItem,
  UserProfile,
} from '../types';
import type {DbCompetitorAnalysis, DbSeoProject} from '../lib/supabaseDb';
import {sanitizeExternalUrl} from '../lib/supabase';
import {translations} from '../i18n';
import {api} from '../lib/api';

interface GrowthCoachViewProps {
  lang: Language;
  channel: Channel;
  report?: GrowthCoachReport;
  chatMessages: CoachChatMessage[];
  user: UserProfile | null;
  onOpenAuth: () => void;
  seoProjects: DbSeoProject[];
  competitorAnalyses: DbCompetitorAnalysis[];
  onCreateCompetitor: (payload: {
    seo_project_id?: string | null;
    competitor_channel: string;
    video_url?: string | null;
    video_title?: string | null;
    views?: number | null;
    subscribers?: number | null;
    top_tags?: string[];
    content_gap?: string | null;
    notes?: string | null;
  }) => Promise<DbCompetitorAnalysis | null>;
  onDeleteCompetitor: (id: string) => Promise<void>;
  onSaveReport: (report: GrowthCoachReport) => Promise<void> | void;
  onUpdateChatMessages: (messages: CoachChatMessage[]) => Promise<void> | void;
  onAddTask: (task: Omit<TaskItem, 'id' | 'createdAt'>) => void;
  onNavigate: (section: NavSection) => void;
}

export const GrowthCoachView: React.FC<GrowthCoachViewProps> = ({
  lang,
  channel,
  report,
  chatMessages,
  user,
  onOpenAuth,
  seoProjects,
  competitorAnalyses,
  onCreateCompetitor,
  onDeleteCompetitor,
  onSaveReport,
  onUpdateChatMessages,
  onAddTask,
  onNavigate,
}) => {
  const t = translations[lang];
  const [focusQuestion, setFocusQuestion] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [addedActions, setAddedActions] = useState<Record<number, boolean>>({});

  // Competitor Analysis Form (Supabase competitor_analysis)
  const [showCompForm, setShowCompForm] = useState(false);
  const [compChannel, setCompChannel] = useState('');
  const [compVideoTitle, setCompVideoTitle] = useState('');
  const [compVideoUrl, setCompVideoUrl] = useState('');
  const [compViews, setCompViews] = useState('');
  const [compSubs, setCompSubs] = useState('');
  const [compTags, setCompTags] = useState('');
  const [compGap, setCompGap] = useState('');
  const [compNotes, setCompNotes] = useState('');
  const [compSeoId, setCompSeoId] = useState('');
  const [compSaving, setCompSaving] = useState(false);
  const [compError, setCompError] = useState<string | null>(null);

  // Interactive Coach Chat (persisted per channel via parent workspace + Supabase)
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const handleRunAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuditError(null);
    setAuditLoading(true);
    try {
      const res = await api.generateGrowthCoach({
        channel,
        focusQuestion: focusQuestion.trim() || undefined,
        uiLanguage: lang,
      });
      await onSaveReport({
        ...res.report,
        channelId: channel.id,
        generatedAt: new Date().toISOString(),
        isSample: false,
      });
      setAddedActions({});
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Failed to run growth audit.');
    } finally {
      setAuditLoading(false);
    }
  };

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!compChannel.trim()) return;
    if (compVideoUrl.trim() && !sanitizeExternalUrl(compVideoUrl)) {
      setCompError(
        lang === 'bn'
          ? 'অনুগ্রহ করে বৈধ http:// বা https:// ভিডিও URL দিন।'
          : 'Please enter a valid http:// or https:// video URL.',
      );
      return;
    }
    setCompError(null);
    setCompSaving(true);
    try {
      await onCreateCompetitor({
        seo_project_id: compSeoId || null,
        competitor_channel: compChannel.trim(),
        video_title: compVideoTitle.trim() || null,
        video_url: compVideoUrl.trim() || null,
        views: compViews ? Number(compViews) : null,
        subscribers: compSubs ? Number(compSubs) : null,
        top_tags: compTags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        content_gap: compGap.trim() || null,
        notes: compNotes.trim() || null,
      });
      setCompChannel('');
      setCompVideoTitle('');
      setCompVideoUrl('');
      setCompViews('');
      setCompSubs('');
      setCompTags('');
      setCompGap('');
      setCompNotes('');
      setCompSeoId('');
      setShowCompForm(false);
    } catch (err) {
      setCompError(err instanceof Error ? err.message : 'Failed to save competitor analysis.');
    } finally {
      setCompSaving(false);
    }
  };

  const handleAddActionTask = (idx: number, actionTitle: string, steps: string[]) => {
    onAddTask({
      channelId: channel.id,
      title: actionTitle,
      notes: steps.join(' • '),
      cadence: 'weekly',
      category: 'general',
      dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      dueTime: '18:00',
      priority: 'high',
      completed: false,
    });
    setAddedActions((prev) => ({...prev, [idx]: true}));
  };

  const handleDeleteCompetitorSafe = async (id: string) => {
    setCompError(null);
    try {
      await onDeleteCompetitor(id);
    } catch (err) {
      setCompError(err instanceof Error ? err.message : 'Failed to delete competitor record.');
    }
  };

  const sendChatQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || chatLoading) return;
    setChatError(null);
    const userMsg: CoachChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      text: clean,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatInput('');
    setChatLoading(true);

    try {
      await onUpdateChatMessages(nextHistory);
      const res = await api.askCoachChat({
        channel,
        question: clean,
        history: nextHistory.map((m) => ({role: m.role, text: m.text})),
        uiLanguage: lang,
      });
      const updatedHistory: CoachChatMessage[] = [
        ...nextHistory,
        {
          id: `msg_c_${Date.now()}`,
          role: 'coach',
          text: res.reply,
          createdAt: new Date().toISOString(),
        },
      ];
      await onUpdateChatMessages(updatedHistory);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not reach AI Growth Coach.');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{t.coach.title}</h1>
        <p className="mt-1 text-sm text-slate-400">{t.coach.subtitle}</p>
      </div>

      {/* Demo Data Context Notice */}
      {channel.dataSource === 'demo' && (
        <div className="rounded-xl border border-amber-500/30 bg-[#111827] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-amber-200">
            <Info className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{t.coach.demoContextWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('channels')}
            className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.common.updateStats}
          </button>
        </div>
      )}

      {/* Audit Trigger Form */}
      <form
        onSubmit={handleRunAudit}
        className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 flex flex-col gap-4 lg:flex-row lg:items-end"
      >
        <div className="flex-1">
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            {t.coach.focusLabel}
          </label>
          <input
            type="text"
            value={focusQuestion}
            onChange={(e) => setFocusQuestion(e.target.value)}
            placeholder={t.coach.focusPlaceholder}
            className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={auditLoading}
          className="flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {auditLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          <span>{auditLoading ? t.common.generating : t.coach.runAuditBtn}</span>
        </button>
      </form>

      {auditError && (
        <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{auditError}</span>
        </div>
      )}

      {/* Structured Coaching Audit */}
      {report && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                {channel.name} · {channel.niche}
              </span>
              <span className={report.isSample ? 'text-amber-400' : 'text-emerald-400'}>
                {report.isSample ? t.common.samplePreviewTag : t.common.liveAiTag}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-semibold text-white">{report.headline}</h2>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              {report.dataContextNote}
            </p>

            {/* Next Best Actions */}
            <div className="mt-6 pt-5 border-t border-slate-800/80">
              <div className="flex items-center gap-2 mb-4">
                <Compass className="h-4.5 w-4.5 text-rose-400" />
                <h3 className="text-base font-semibold text-white">{t.coach.nextBestActions}</h3>
              </div>
              <div className="divide-y divide-slate-800/70">
                {report.nextBestActions.map((act, idx) => (
                  <div
                    key={idx}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-white">
                          0{idx + 1}. {act.title}
                        </p>
                        <span className="text-xs text-slate-500">·</span>
                        <span
                          className={`text-xs font-medium ${
                            act.impact === 'High' ? 'text-emerald-400' : 'text-sky-400'
                          }`}
                        >
                          {act.impact} Impact
                        </span>
                        <span className="text-xs text-slate-500">·</span>
                        <span className="text-xs text-slate-400">{act.effort}</span>
                      </div>
                      <ul className="space-y-1 text-xs text-slate-300 leading-relaxed pl-4 list-disc">
                        {act.steps.map((s, sIdx) => (
                          <li key={sIdx}>{s}</li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddActionTask(idx, act.title, act.steps)}
                      disabled={addedActions[idx]}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:text-emerald-400 whitespace-nowrap shrink-0 self-start cursor-pointer"
                    >
                      {addedActions[idx] ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>{t.planner.addedToTasks}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>{t.coach.addActionToTasks}</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Content Gaps + Targeted Improvements */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6">
              <h3 className="text-base font-semibold text-white pb-4 border-b border-slate-800/80">
                {t.coach.contentGaps}
              </h3>
              <div className="divide-y divide-slate-800/70">
                {report.contentGaps.map((gap, idx) => (
                  <div key={idx} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white">{gap.topic}</p>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          gap.format === 'long' ? 'text-rose-400' : 'text-sky-400'
                        }`}
                      >
                        {gap.format === 'long' ? t.common.long : t.common.short}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {gap.opportunityReason}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-slate-800/80">
                <Wrench className="h-4 w-4 text-amber-400" />
                <h3 className="text-base font-semibold text-white">{t.coach.improvements}</h3>
              </div>
              <div className="divide-y divide-slate-800/70">
                {report.improvements.map((imp, idx) => (
                  <div key={idx} className="py-3.5 space-y-1">
                    <p className="text-sm font-medium text-white">{imp.area}</p>
                    <p className="text-xs text-slate-400">{imp.currentIssue}</p>
                    <p className="text-xs text-emerald-400 leading-relaxed">→ {imp.fix}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Beginner Step-by-Step Roadmap */}
          <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6">
            <h3 className="text-base font-semibold text-white pb-4 border-b border-slate-800/80">
              {t.coach.beginnerGuidance}
            </h3>
            <ol className="mt-4 space-y-2.5 text-sm text-slate-200 leading-relaxed">
              {report.beginnerRoadmap.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="font-mono-tabular text-xs font-semibold text-rose-400 mt-1">
                    0{idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* Competitor Analysis (Supabase competitor_analysis table) */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-rose-400" />
            <h3 className="text-base font-semibold text-white">{t.supabase.competitorTitle}</h3>
          </div>
          {user ? (
            <button
              type="button"
              onClick={() => setShowCompForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
            >
              {showCompForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showCompForm ? t.common.cancel : t.supabase.addCompetitorBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <Database className="h-3.5 w-3.5 text-rose-400" />
              <span>{t.supabase.signInAction}</span>
            </button>
          )}
        </div>

        {!user ? (
          <p className="text-xs text-slate-400">{t.supabase.signInPrompt}</p>
        ) : (
          <>
            {compError && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                <span>{compError}</span>
              </div>
            )}

            {showCompForm && (
              <form
                onSubmit={handleAddCompetitor}
                className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={compChannel}
                    onChange={(e) => setCompChannel(e.target.value)}
                    placeholder={
                      lang === 'bn' ? 'কম্পিটিটর চ্যানেলের নাম *' : 'Competitor channel name *'
                    }
                    className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={compVideoTitle}
                    onChange={(e) => setCompVideoTitle(e.target.value)}
                    placeholder={lang === 'bn' ? 'ভিডিও শিরোনাম' : 'Video title'}
                    className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="url"
                    value={compVideoUrl}
                    onChange={(e) => setCompVideoUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=..."
                    className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    value={compViews}
                    onChange={(e) => setCompViews(e.target.value)}
                    placeholder={lang === 'bn' ? 'ভিউ সংখ্যা' : 'Views'}
                    className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white font-mono-tabular placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    value={compSubs}
                    onChange={(e) => setCompSubs(e.target.value)}
                    placeholder={lang === 'bn' ? 'সাবস্ক্রাইবার সংখ্যা' : 'Subscribers'}
                    className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white font-mono-tabular placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={compTags}
                    onChange={(e) => setCompTags(e.target.value)}
                    placeholder={lang === 'bn' ? 'শীর্ষ ট্যাগ (কমা দিয়ে)' : 'Top tags (comma-separated)'}
                    className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={compGap}
                    onChange={(e) => setCompGap(e.target.value)}
                    placeholder={
                      lang === 'bn' ? 'কনটেন্ট গ্যাপ / সুযোগ' : 'Content gap / opportunity'
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  {seoProjects.length > 0 && (
                    <select
                      value={compSeoId}
                      onChange={(e) => setCompSeoId(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
                    >
                      <option value="">
                        {lang === 'bn' ? 'SEO প্রজেক্ট লিংক' : 'Link SEO Project'}
                      </option>
                      {seoProjects.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={compNotes}
                    onChange={(e) => setCompNotes(e.target.value)}
                    placeholder={lang === 'bn' ? 'অতিরিক্ত নোট' : 'Additional notes'}
                    className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCompForm(false)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={compSaving}
                    className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                  >
                    {compSaving ? t.common.saving : t.common.save}
                  </button>
                </div>
              </form>
            )}

            {competitorAnalyses.length === 0 ? (
              <p className="text-xs text-slate-400">{t.common.noDataYet}</p>
            ) : (
              <ul className="divide-y divide-slate-800/70">
                {competitorAnalyses.map((comp) => {
                  const safeUrl = sanitizeExternalUrl(comp.video_url);
                  return (
                    <li
                      key={comp.id}
                      className="py-3.5 flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-white">
                            {comp.competitor_channel}
                          </span>
                          {comp.video_title && (
                            <>
                              <span className="text-slate-600">·</span>
                              <span className="text-xs text-slate-300">{comp.video_title}</span>
                            </>
                          )}
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Video</span>
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 font-mono-tabular">
                          {comp.views != null ? `${comp.views.toLocaleString('en-US')} views` : '—'}
                          {' · '}
                          {comp.subscribers != null
                            ? `${comp.subscribers.toLocaleString('en-US')} subs`
                            : '—'}
                          {comp.top_tags && comp.top_tags.length > 0
                            ? ` · ${comp.top_tags.join(', ')}`
                            : ''}
                        </p>
                        {comp.content_gap && (
                          <p className="text-xs text-emerald-400">
                            Gap: {comp.content_gap}
                          </p>
                        )}
                        {comp.notes && <p className="text-xs text-slate-500">{comp.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCompetitorSafe(comp.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 shrink-0 cursor-pointer"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      {/* Interactive Coach Q&A */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4.5 w-4.5 text-rose-400" />
            <h3 className="text-base font-semibold text-white">{t.coach.chatTitle}</h3>
          </div>
          {chatMessages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setChatError(null);
                void Promise.resolve(onUpdateChatMessages([])).catch((err) => {
                  setChatError(
                    err instanceof Error ? err.message : 'Failed to clear chat history.',
                  );
                });
              }}
              className="text-xs text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'চ্যাট মুছুন' : 'Clear chat'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {t.coach.quickPrompts.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => sendChatQuestion(prompt)}
              disabled={chatLoading}
              className="rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-300 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {chatMessages.length > 0 && (
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1 pt-2">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-lg p-3.5 text-sm leading-relaxed whitespace-pre-line ${
                  msg.role === 'user'
                    ? 'bg-slate-800/80 text-white ml-8'
                    : 'bg-[#0B0F17] border border-slate-800 text-slate-200 mr-4'
                }`}
              >
                <p className="text-xs text-slate-400 mb-1 font-medium">
                  {msg.role === 'user'
                    ? lang === 'bn'
                      ? 'আপনি'
                      : 'You'
                    : lang === 'bn'
                      ? 'AI গ্রোথ কোচ'
                      : 'AI Growth Coach'}
                </p>
                {msg.text}
              </div>
            ))}
          </div>
        )}

        {chatError && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{chatError}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendChatQuestion(chatInput);
          }}
          className="flex items-center gap-2.5"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={t.coach.chatPlaceholder}
            className="flex-1 rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={chatLoading || chatInput.trim().length < 2}
            className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {chatLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>{t.coach.sendBtn}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
