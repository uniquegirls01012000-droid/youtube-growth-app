import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkPlus,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Database,
  FileText,
  Film,
  Hash,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CalendarItem,
  Channel,
  ContentStatus,
  GeneratedScript,
  Language,
  SavedScript,
  TaskItem,
  UserProfile,
} from '../types';
import {normalizeContentStatus} from '../types';
import type {
  DbContentCalendarItem,
  DbKeywordResearchProject,
  DbSeoProject,
  DbThumbnailProject,
  DbVideoIdea,
  VideoIdeaFormat,
  VideoIdeaPriority,
} from '../lib/supabaseDb';
import {
  normalizeVideoIdeaFormat,
  normalizeVideoIdeaPriority,
  normalizeVideoIdeaStatus,
} from '../lib/supabaseDb';
import {translations} from '../i18n';
import {api} from '../lib/api';

interface ContentPlannerViewProps {
  lang: Language;
  channel: Channel;
  calendarItems: CalendarItem[];
  savedScripts: SavedScript[];
  aiConfigured: boolean | null;
  user: UserProfile | null;
  onOpenAuth: () => void;
  seoProjects: DbSeoProject[];
  thumbnailProjects: DbThumbnailProject[];
  keywordProjects: DbKeywordResearchProject[];
  videoIdeas: DbVideoIdea[];
  onReplaceCalendar: (channelId: string, items: CalendarItem[]) => Promise<CalendarItem[]> | void;
  onCreateCalendarEntry: (payload: {
    seo_project_id?: string | null;
    thumbnail_project_id?: string | null;
    title: string;
    scheduled_at?: string | null;
    content_type?: string | null;
    status?: string | null;
    platform?: string | null;
    notes?: string | null;
  }) => Promise<DbContentCalendarItem | null>;
  onUpdateCalendarStatus: (itemId: string, status: ContentStatus) => Promise<void> | void;
  onDeleteCalendarItem: (itemId: string) => Promise<void> | void;
  onSaveItemScript: (itemId: string, script: GeneratedScript) => Promise<void> | void;
  onSaveStandaloneScript: (script: GeneratedScript) => Promise<SavedScript | void> | void;
  onDeleteSavedScript: (scriptId: string) => Promise<void> | void;
  onCreateKeywordProject: (payload: {
    seo_project_id?: string | null;
    project_name?: string | null;
    keyword: string;
    search_volume?: number | null;
    competition?: string | null;
    keyword_difficulty?: number | null;
    search_intent?: string | null;
    related_keywords?: string[];
    notes?: string | null;
  }) => Promise<DbKeywordResearchProject | null>;
  onDeleteKeywordProject: (id: string) => Promise<void>;
  onAddTask: (task: Omit<TaskItem, 'id' | 'createdAt'>) => Promise<void> | void;
  onCreateVideoIdea: (payload: {
    keyword_id?: string | null;
    seo_project_id?: string | null;
    title: string;
    hook?: string | null;
    description_outline?: string | null;
    video_format?: string | null;
    target_audience?: string | null;
    priority?: string | null;
    status?: string | null;
  }) => Promise<DbVideoIdea | null>;
  onUpdateVideoIdeaStatus: (id: string, status: string) => Promise<void>;
  onDeleteVideoIdea: (id: string) => Promise<void>;
}

const PRESET_NICHES: {value: string; bn: string; en: string}[] = [
  {value: 'Education & Study Tips', bn: 'শিক্ষা ও পড়াশোনার টিপস', en: 'Education & Study Tips'},
  {value: 'Daily Vlogs & Lifestyle', bn: 'ডেইলি ভ্লগ ও লাইফস্টাইল', en: 'Daily Vlogs & Lifestyle'},
  {value: 'Home Cooking & Recipes', bn: 'ঘরোয়া রান্না ও রেসিপি', en: 'Home Cooking & Recipes'},
  {value: 'Finance & Freelancing', bn: 'ফাইন্যান্স ও ফ্রিল্যান্সিং', en: 'Finance & Freelancing'},
  {value: 'Motivational & Self-Growth', bn: 'মোটিভেশন ও আত্মোন্নয়ন', en: 'Motivational & Self-Growth'},
  {value: 'Health & Fitness', bn: 'স্বাস্থ্য ও ফিটনেস', en: 'Health & Fitness'},
  {value: 'Gaming & Esports', bn: 'গেমিং ও ইস্পোর্টস', en: 'Gaming & Esports'},
  {value: 'Beauty, Fashion & Care', bn: 'বিউটি, ফ্যাশন ও যত্ন', en: 'Beauty, Fashion & Care'},
  {value: 'Technology & Reviews', bn: 'টেকনোলজি ও রিভিউ', en: 'Technology & Reviews'},
];

export const ContentPlannerView: React.FC<ContentPlannerViewProps> = ({
  lang,
  channel,
  calendarItems,
  savedScripts,
  aiConfigured,
  user,
  onOpenAuth,
  seoProjects,
  thumbnailProjects,
  keywordProjects,
  videoIdeas,
  onReplaceCalendar,
  onCreateCalendarEntry,
  onUpdateCalendarStatus,
  onDeleteCalendarItem,
  onSaveItemScript,
  onSaveStandaloneScript,
  onDeleteSavedScript,
  onCreateKeywordProject,
  onDeleteKeywordProject,
  onAddTask,
  onCreateVideoIdea,
  onUpdateVideoIdeaStatus,
  onDeleteVideoIdea,
}) => {
  const t = translations[lang];
  const [subTab, setSubTab] = useState<'calendar' | 'ideas' | 'script' | 'niche'>('calendar');
  const [formatFilter, setFormatFilter] = useState<'all' | 'short' | 'long'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');
  const [selectedNicheOption, setSelectedNicheOption] = useState<string>(channel.niche);
  const [customNiche, setCustomNiche] = useState<string>('');
  const [goal, setGoal] = useState('');
  const [genCalLoading, setGenCalLoading] = useState(false);
  const [calError, setCalError] = useState<string | null>(null);
  const [calSuccess, setCalSuccess] = useState<string | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(calendarItems[0]?.id ?? null);
  const [addedTaskIds, setAddedTaskIds] = useState<Record<string, boolean>>({});
  const [savedIdeaIds, setSavedIdeaIds] = useState<Record<string, boolean>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Manual Calendar Entry Form
  const [showAddCalForm, setShowAddCalForm] = useState(false);
  const [newCalTitle, setNewCalTitle] = useState('');
  const [newCalDate, setNewCalDate] = useState(new Date().toISOString().slice(0, 10));
  const [newCalType, setNewCalType] = useState<'short' | 'long'>('short');
  const [newCalSeoId, setNewCalSeoId] = useState('');
  const [newCalThumbId, setNewCalThumbId] = useState('');
  const [newCalNotes, setNewCalNotes] = useState('');
  const [calFormSaving, setCalFormSaving] = useState(false);

  // Video Ideas Form
  const [showIdeaForm, setShowIdeaForm] = useState(false);
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaHook, setIdeaHook] = useState('');
  const [ideaOutline, setIdeaOutline] = useState('');
  const [ideaFormat, setIdeaFormat] = useState<VideoIdeaFormat>('Long Video');
  const [ideaAudience, setIdeaAudience] = useState('');
  const [ideaPriority, setIdeaPriority] = useState<VideoIdeaPriority>('Medium');
  const [ideaSeoId, setIdeaSeoId] = useState('');
  const [ideaKeywordId, setIdeaKeywordId] = useState('');
  const [ideaSaving, setIdeaSaving] = useState(false);
  const [ideaError, setIdeaError] = useState<string | null>(null);
  const [ideaSuccess, setIdeaSuccess] = useState<string | null>(null);

  // Script Studio state
  const [scriptTopic, setScriptTopic] = useState('');
  const [scriptFormat, setScriptFormat] = useState<'short' | 'long'>('short');
  const [scriptTone, setScriptTone] = useState(
    lang === 'bn' ? 'বন্ধুসুলভ, সহজ ও আকর্ষণীয়' : 'Friendly, clear, and energetic',
  );
  const [activeScript, setActiveScript] = useState<GeneratedScript | null>(
    savedScripts[0] ?? null,
  );
  const [activeSavedScriptId, setActiveSavedScriptId] = useState<string | null>(
    savedScripts[0]?.id ?? null,
  );
  const [linkedCalendarId, setLinkedCalendarId] = useState<string | null>(null);
  const [scriptLoading, setScriptLoading] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [scriptSuccess, setScriptSuccess] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  // Quick-add Saved Keywords state inside Ideas & Keywords tab
  const [kwInput, setKwInput] = useState('');
  const [kwIntent, setKwIntent] = useState('informational');
  const [kwNotes, setKwNotes] = useState('');
  const [kwSaving, setKwSaving] = useState(false);
  const [kwError, setKwError] = useState<string | null>(null);
  const [kwSuccess, setKwSuccess] = useState<string | null>(null);

  useEffect(() => {
    setSelectedNicheOption(channel.niche.trim());
    setCustomNiche('');
    setSelectedDayId(calendarItems[0]?.id ?? null);
    setCalError(null);
    setCalSuccess(null);
    setActiveScript(savedScripts[0] ?? null);
    setActiveSavedScriptId(savedScripts[0]?.id ?? null);
    setLinkedCalendarId(null);
    setScriptError(null);
    setScriptSuccess(null);
  }, [channel.id, channel.niche]);

  useEffect(() => {
    if (!activeScript && savedScripts.length > 0) {
      setActiveScript(savedScripts[0]);
      setActiveSavedScriptId(savedScripts[0].id);
    }
  }, [savedScripts, activeScript]);

  const effectiveNiche =
    selectedNicheOption === '__custom__'
      ? customNiche.trim()
      : selectedNicheOption.trim() || channel.niche.trim();

  const filteredItems = useMemo(() => {
    return calendarItems.filter((item) => {
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      const normalized = normalizeContentStatus(item.status);
      if (statusFilter !== 'all' && normalized !== statusFilter) return false;
      return true;
    });
  }, [calendarItems, formatFilter, statusFilter]);

  const selectedItem = useMemo(() => {
    return (
      calendarItems.find((item) => item.id === selectedDayId) ??
      filteredItems[0] ??
      calendarItems[0] ??
      null
    );
  }, [calendarItems, filteredItems, selectedDayId]);

  const shortsCount = calendarItems.filter((i) => i.format === 'short').length;
  const longCount = calendarItems.filter((i) => i.format === 'long').length;
  const plannedCount = calendarItems.filter(
    (i) => normalizeContentStatus(i.status) === 'planned',
  ).length;
  const inProgressCount = calendarItems.filter(
    (i) => normalizeContentStatus(i.status) === 'in_progress',
  ).length;
  const publishedCount = calendarItems.filter(
    (i) => normalizeContentStatus(i.status) === 'published',
  ).length;

  const handleCopyField = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(key);
    setTimeout(() => {
      setCopiedField((curr) => (curr === key ? null : curr));
    }, 1600);
  };

  const handleGenerateCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveNiche || effectiveNiche.length < 2) {
      setCalError(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি কনটেন্ট নিশ নির্বাচন করুন অথবা কাস্টম নিশ লিখুন।'
          : 'Please select a content niche or enter your custom niche first.',
      );
      return;
    }
    if (aiConfigured === false) {
      setCalError(t.seo.aiNotConfigured);
      return;
    }
    setCalError(null);
    setCalSuccess(null);
    setGenCalLoading(true);
    try {
      const res = await api.generateContentPlan({
        channel,
        niche: effectiveNiche,
        goal: goal.trim(),
        uiLanguage: lang,
      });
      const built: CalendarItem[] = res.items.map((item, idx) => ({
        ...item,
        status: normalizeContentStatus(item.status),
        id: `${channel.id}_cal_${Date.now()}_${idx + 1}`,
        channelId: channel.id,
      }));
      const persisted = await onReplaceCalendar(channel.id, built);
      const nextFirstId =
        (Array.isArray(persisted) && persisted[0]?.id) || built[0]?.id || null;
      if (nextFirstId) setSelectedDayId(nextFirstId);
      setCalSuccess(t.planner.successCalendar);
    } catch (err) {
      setCalError(err instanceof Error ? err.message : t.seo.aiNotConfigured);
    } finally {
      setGenCalLoading(false);
    }
  };

  const handleCalendarStatusChange = async (itemId: string, nextStatus: ContentStatus) => {
    setCalError(null);
    try {
      await onUpdateCalendarStatus(itemId, nextStatus);
    } catch (err) {
      setCalError(
        err instanceof Error ? err.message : 'Failed to update calendar status in Supabase.',
      );
    }
  };

  const handleCalendarDelete = async (itemId: string) => {
    setCalError(null);
    try {
      await onDeleteCalendarItem(itemId);
    } catch (err) {
      setCalError(
        err instanceof Error ? err.message : 'Failed to delete calendar item from Supabase.',
      );
    }
  };

  const handleAddSingleCalendarItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCalTitle.trim()) return;
    if (!user) {
      onOpenAuth();
      return;
    }
    setCalFormSaving(true);
    setCalError(null);
    try {
      const created = await onCreateCalendarEntry({
        title: newCalTitle.trim(),
        scheduled_at: new Date(`${newCalDate}T18:00:00`).toISOString(),
        content_type: newCalType,
        status: 'planned',
        platform: 'youtube',
        seo_project_id: newCalSeoId || null,
        thumbnail_project_id: newCalThumbId || null,
        notes: newCalNotes.trim() || null,
      });
      if (created?.id) setSelectedDayId(created.id);
      setNewCalTitle('');
      setNewCalNotes('');
      setNewCalSeoId('');
      setNewCalThumbId('');
      setShowAddCalForm(false);
      setCalSuccess(
        lang === 'bn'
          ? 'নতুন কনটেন্ট ক্যালেন্ডারে যুক্ত ও Supabase-এ সংরক্ষিত হয়েছে!'
          : 'Calendar entry saved to Supabase!',
      );
    } catch (err) {
      setCalError(err instanceof Error ? err.message : 'Failed to save calendar entry.');
    } finally {
      setCalFormSaving(false);
    }
  };

  const handleSaveDayAsIdea = async (item: CalendarItem) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setCalError(null);
    try {
      await onCreateVideoIdea({
        title: item.title,
        hook: item.hook,
        description_outline: `${item.topic} — CTA: ${item.cta}`,
        video_format: normalizeVideoIdeaFormat(item.format),
        target_audience: effectiveNiche,
        priority: item.format === 'long' ? 'High' : 'Medium',
        status: normalizeContentStatus(item.status),
      });
      setSavedIdeaIds((prev) => ({...prev, [item.id]: true}));
    } catch (err) {
      setCalError(err instanceof Error ? err.message : 'Failed to save video idea.');
    }
  };

  const handleCreateIdeaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!ideaTitle.trim()) {
      setIdeaError(
        lang === 'bn'
          ? 'অনুগ্রহ করে ভিডিও আইডিয়ার শিরোনাম লিখুন।'
          : 'Please enter a video idea title.',
      );
      return;
    }
    setIdeaSaving(true);
    setIdeaError(null);
    setIdeaSuccess(null);
    try {
      const saved = await onCreateVideoIdea({
        title: ideaTitle.trim(),
        hook: ideaHook.trim() || null,
        description_outline: ideaOutline.trim() || null,
        video_format: normalizeVideoIdeaFormat(ideaFormat),
        target_audience: ideaAudience.trim() || null,
        priority: normalizeVideoIdeaPriority(ideaPriority),
        status: 'New',
        seo_project_id: ideaSeoId || null,
        keyword_id: ideaKeywordId || null,
      });
      if (!saved) {
        throw new Error('Could not save video idea (no active Supabase session).');
      }
      setIdeaTitle('');
      setIdeaHook('');
      setIdeaOutline('');
      setIdeaAudience('');
      setIdeaFormat('Long Video');
      setIdeaPriority('Medium');
      setIdeaSeoId('');
      setIdeaKeywordId('');
      setShowIdeaForm(false);
      setIdeaSuccess(
        lang === 'bn'
          ? 'ভিডিও আইডিয়া Supabase-এ সংরক্ষিত হয়েছে!'
          : 'Video idea saved to Supabase!',
      );
    } catch (err) {
      setIdeaError(err instanceof Error ? err.message : 'Failed to create video idea.');
    } finally {
      setIdeaSaving(false);
    }
  };

  const handleIdeaStatusChange = async (id: string, nextStatus: string) => {
    setIdeaError(null);
    setIdeaSuccess(null);
    try {
      await onUpdateVideoIdeaStatus(id, nextStatus);
    } catch (err) {
      setIdeaError(err instanceof Error ? err.message : 'Failed to update video idea status.');
    }
  };

  const handleIdeaDelete = async (id: string) => {
    setIdeaError(null);
    setIdeaSuccess(null);
    try {
      await onDeleteVideoIdea(id);
    } catch (err) {
      setIdeaError(err instanceof Error ? err.message : 'Failed to delete video idea.');
    }
  };

  const handleCreateKeywordQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const cleanKw = kwInput.trim();
    if (!cleanKw) return;
    setKwSaving(true);
    setKwError(null);
    setKwSuccess(null);
    try {
      const saved = await onCreateKeywordProject({
        project_name: channel.name.trim() || effectiveNiche || 'Content Plan',
        keyword: cleanKw,
        search_intent: kwIntent,
        notes: kwNotes.trim() || null,
      });
      if (!saved) {
        throw new Error('Could not save keyword (no active Supabase session).');
      }
      setKwInput('');
      setKwNotes('');
      setKwSuccess(
        lang === 'bn'
          ? 'কীওয়ার্ড Supabase-এ সংরক্ষিত হয়েছে!'
          : 'Keyword saved to Supabase!',
      );
    } catch (err) {
      setKwError(err instanceof Error ? err.message : 'Failed to save keyword.');
    } finally {
      setKwSaving(false);
    }
  };

  const handleDeleteKeywordSafe = async (id: string) => {
    setKwError(null);
    setKwSuccess(null);
    try {
      await onDeleteKeywordProject(id);
    } catch (err) {
      setKwError(err instanceof Error ? err.message : 'Failed to delete keyword.');
    }
  };

  const handleOpenInScriptStudio = (item: {
    id?: string;
    title: string;
    format: 'short' | 'long';
    script?: GeneratedScript;
  }) => {
    setScriptTopic(item.title);
    setScriptFormat(item.format);
    setLinkedCalendarId(item.id ?? null);
    setScriptError(null);
    setScriptSuccess(null);
    if (item.script) {
      setActiveScript(item.script);
    }
    setSubTab('script');
  };

  const handleAddCalendarItemToTasks = (item: CalendarItem) => {
    const due = new Date();
    due.setDate(due.getDate() + Math.max(0, item.day - 1));
    onAddTask({
      channelId: channel.id,
      title: `${item.format === 'long' ? '[Long]' : '[Shorts]'} ${item.title}`,
      notes: `${t.planner.topicLabel}: ${item.topic} | ${t.planner.hookLabel}: ${item.hook}`,
      cadence: item.format === 'long' ? 'weekly' : 'daily',
      category: item.format === 'long' ? 'long_upload' : 'shorts_upload',
      dueDate: due.toISOString().slice(0, 10),
      dueTime: item.format === 'long' ? '18:00' : '19:30',
      priority: item.format === 'long' ? 'high' : 'medium',
      completed: false,
    });
    setAddedTaskIds((prev) => ({...prev, [item.id]: true}));
  };

  const handleGenerateScript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scriptTopic.trim().length < 3) return;
    if (aiConfigured === false) {
      setScriptError(t.seo.aiNotConfigured);
      return;
    }
    setScriptError(null);
    setScriptSuccess(null);
    setScriptLoading(true);
    try {
      const res = await api.generateScript({
        channel: {...channel, niche: effectiveNiche},
        topic: scriptTopic.trim(),
        format: scriptFormat,
        tone: scriptTone.trim(),
        uiLanguage: lang,
      });
      setActiveScript(res.script);
      if (linkedCalendarId) {
        await onSaveItemScript(linkedCalendarId, res.script);
      } else {
        const created = await onSaveStandaloneScript(res.script);
        if (created && 'id' in created) {
          setActiveSavedScriptId(created.id);
        }
      }
      setScriptSuccess(t.planner.successScript);
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : t.seo.aiNotConfigured);
    } finally {
      setScriptLoading(false);
    }
  };

  const handleDeleteSavedScriptSafe = async (scriptId: string) => {
    setScriptError(null);
    setScriptSuccess(null);
    try {
      await onDeleteSavedScript(scriptId);
      if (activeSavedScriptId === scriptId) {
        const nextScript = savedScripts.find((s) => s.id !== scriptId) ?? null;
        setActiveScript(nextScript);
        setActiveSavedScriptId(nextScript?.id ?? null);
      }
    } catch (err) {
      setScriptError(
        err instanceof Error ? err.message : 'Failed to delete saved script.',
      );
    }
  };

  const handleCopyFullScript = () => {
    if (!activeScript) return;
    const text = [
      `TITLE: ${activeScript.title} (${activeScript.estimatedDuration})`,
      '',
      'HOOK OPTIONS:',
      ...activeScript.hooks.map((h, i) => `${i + 1}. ${h}`),
      '',
      'SCRIPT SECTIONS:',
      ...activeScript.sections.map(
        (s) => `[${s.timestamp}] ${s.heading}\n${s.spokenText}\n(Visual: ${s.visualCue})`,
      ),
      '',
      'CALLS TO ACTION:',
      ...activeScript.ctas.map((c, i) => `${i + 1}. ${c}`),
    ].join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  const nichePillars =
    lang === 'bn'
      ? [
          {
            title: '১. সার্চেবল টিউটোরিয়াল ও গাইড (সপ্তাহে ১টি লং ভিডিও)',
            ratio: 'ওয়াচ আওয়ার গ্রোথ',
            desc: `"${effectiveNiche}" নিশে দর্শকরা যেসব সমস্যার সমাধান ইউটিউবে লিখে সার্চ করেন, সেগুলো নিয়ে ৬–১০ মিনিটের পরিষ্কার গাইড তৈরি করুন।`,
            example: 'কিভাবে শুরু করবেন / সেরা ৫টি টিপস / কেনার আগে যা জানবেন',
          },
          {
            title: '২. দ্রুত সমাধান ও হ্যাকস (প্রতিদিন ১টি শর্টস)',
            ratio: 'সাবস্ক্রাইবার ডিসকভারি',
            desc: '৪৫–৫৫ সেকেন্ডের মধ্যে একটি মাত্র স্পষ্ট সমস্যার সমাধান দিন। প্রথম ৩ সেকেন্ডেই দর্শকের দৃষ্টি আটকে দিন।',
            example: '১ মিনিটে সমাধান / এই ভুলটি করবেন না / গোপন ট্রিক',
          },
          {
            title: '৩. তুলনা ও সৎ রিভিউ (মাসে ২টি লং ভিডিও)',
            ratio: 'উচ্চ CTR ও দর্শকের আস্থা',
            desc: 'দুটি জনপ্রিয় অপশন পাশাপাশি তুলনা করুন এবং নতুনদের জন্য কোনটি সেরা তা সরাসরি বলুন।',
            example: 'বাজেট বনাম প্রো / কোনটি আপনার জন্য সেরা?',
          },
        ]
      : [
          {
            title: '1. Searchable How-To Guides (1 Weekly Long-Form Video)',
            ratio: 'Watch Hours Engine',
            desc: `Answer the most searched beginner questions in "${effectiveNiche}" with clear 6–10 minute walkthroughs and chapter timestamps.`,
            example: 'Beginner Guide / 7 Mistakes to Avoid / Step-by-Step Setup',
          },
          {
            title: '2. Quick Wins & Myth-Busting (Daily Shorts)',
            ratio: 'Subscriber Discovery',
            desc: 'Deliver one memorable takeaway in 45–55 seconds with an immediate 3-second visual hook and loopable ending.',
            example: 'Fix This in 30 Seconds / Stop Doing This / 1 Setting You Missed',
          },
          {
            title: '3. Honest Comparisons & Reviews (2x Monthly Long Videos)',
            ratio: 'High CTR & Viewer Trust',
            desc: 'Compare popular choices side-by-side so viewers stay until your final recommendation.',
            example: 'Budget vs Pro / Which Option Is Actually Worth It?',
          },
        ];

  const getStatusColorClass = (status: ContentStatus) => {
    if (status === 'published') return 'text-emerald-400 font-medium';
    if (status === 'in_progress') return 'text-amber-400 font-medium';
    return 'text-slate-400';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.planner.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.planner.subtitle}</p>
        </div>

        {/* Sub-tab Switcher */}
        <div className="inline-flex flex-wrap rounded-lg bg-[#111827] p-1 border border-slate-800 self-start sm:self-auto">
          {(
            [
              {id: 'calendar', label: t.planner.tabCalendar, icon: CalendarDays},
              {id: 'ideas', label: t.supabase.videoIdeasTab, icon: Lightbulb},
              {id: 'script', label: t.planner.tabScript, icon: FileText},
              {id: 'niche', label: t.planner.tabNiche, icon: Target},
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* API Configuration Warning */}
      {aiConfigured === false && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{t.seo.aiNotConfigured}</p>
        </div>
      )}

      {/* TAB 1: 30-DAY CALENDAR */}
      {subTab === 'calendar' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateCalendar}
            className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:items-end">
              {/* Niche Selector */}
              <div className="lg:col-span-4">
                <label
                  htmlFor="planner-niche-select"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t.planner.nicheSelectLabel}
                </label>
                <select
                  id="planner-niche-select"
                  value={selectedNicheOption}
                  onChange={(e) => setSelectedNicheOption(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2.5 text-sm text-white focus:border-rose-500 focus:outline-none"
                >
                  {channel.niche.trim() ? (
                    <option value={channel.niche.trim()}>
                      {channel.niche.trim()} ({lang === 'bn' ? 'চ্যানেলের নিশ' : 'Channel Niche'})
                    </option>
                  ) : (
                    <option value="">
                      {lang === 'bn' ? 'কনটেন্ট নিশ নির্বাচন করুন...' : 'Select content niche...'}
                    </option>
                  )}
                  {PRESET_NICHES.filter(
                    (n) =>
                      n.value !== channel.niche.trim() &&
                      n.bn !== channel.niche.trim() &&
                      n.en !== channel.niche.trim(),
                  ).map((n) => (
                    <option key={n.value} value={lang === 'bn' ? n.bn : n.en}>
                      {lang === 'bn' ? n.bn : n.en}
                    </option>
                  ))}
                  <option value="__custom__">
                    {lang === 'bn' ? '+ কাস্টম নিশ লিখুন...' : '+ Enter Custom Niche...'}
                  </option>
                </select>
              </div>

              {selectedNicheOption === '__custom__' && (
                <div className="lg:col-span-4">
                  <label
                    htmlFor="planner-custom-niche"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    {t.planner.customNicheLabel} *
                  </label>
                  <input
                    id="planner-custom-niche"
                    type="text"
                    required
                    value={customNiche}
                    onChange={(e) => setCustomNiche(e.target.value)}
                    placeholder={t.planner.customNichePlaceholder}
                    className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              )}

              <div className={selectedNicheOption === '__custom__' ? 'lg:col-span-4' : 'lg:col-span-5'}>
                <label
                  htmlFor="planner-goal"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t.planner.goalLabel}
                </label>
                <input
                  id="planner-goal"
                  type="text"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder={t.planner.goalPlaceholder}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div
                className={
                  selectedNicheOption === '__custom__'
                    ? 'md:col-span-2 lg:col-span-12 flex justify-end gap-2'
                    : 'lg:col-span-3 flex lg:justify-end gap-2'
                }
              >
                <button
                  type="submit"
                  disabled={genCalLoading}
                  className="w-full lg:w-auto flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {genCalLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>{genCalLoading ? t.common.generating : t.planner.generateCalendarBtn}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80 text-xs text-slate-400 font-mono-tabular">
              <span>
                {shortsCount} {t.planner.dailyShortsCount} · {longCount} {t.planner.weeklyLongCount}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span>
                    {t.planner.statuses.planned}:{' '}
                    <strong className="text-slate-200">{plannedCount}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t.planner.statuses.in_progress}:{' '}
                    <strong className="text-amber-400">{inProgressCount}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t.planner.statuses.published}:{' '}
                    <strong className="text-emerald-400">{publishedCount}</strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddCalForm((v) => !v)}
                  className="font-sans inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  {showAddCalForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  <span>{lang === 'bn' ? 'একক ভিডিও যোগ' : 'Add Entry'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Add Single Content Calendar Item (Supabase content_calendar) */}
          {showAddCalForm && (
            <form
              onSubmit={handleAddSingleCalendarItem}
              className="rounded-xl border border-slate-700 bg-[#111827] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  {lang === 'bn'
                    ? 'ক্যালেন্ডারে নতুন কনটেন্ট শিডিউল করুন (Supabase)'
                    : 'Schedule Content Calendar Item (Supabase)'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddCalForm(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="text"
                  required
                  value={newCalTitle}
                  onChange={(e) => setNewCalTitle(e.target.value)}
                  placeholder={lang === 'bn' ? 'ভিডিও শিরোনাম *' : 'Video title *'}
                  className="sm:col-span-2 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                />
                <input
                  type="date"
                  required
                  value={newCalDate}
                  onChange={(e) => setNewCalDate(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
                />
                <select
                  value={newCalType}
                  onChange={(e) => setNewCalType(e.target.value as 'short' | 'long')}
                  className="rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                >
                  <option value="short">{t.common.short}</option>
                  <option value="long">{t.common.long}</option>
                </select>
                {seoProjects.length > 0 && (
                  <select
                    value={newCalSeoId}
                    onChange={(e) => setNewCalSeoId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
                  >
                    <option value="">
                      {lang === 'bn' ? 'SEO প্রজেক্ট লিংক (ঐচ্ছিক)' : 'Link SEO Project (optional)'}
                    </option>
                    {seoProjects.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.title}
                      </option>
                    ))}
                  </select>
                )}
                {thumbnailProjects.length > 0 && (
                  <select
                    value={newCalThumbId}
                    onChange={(e) => setNewCalThumbId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
                  >
                    <option value="">
                      {lang === 'bn'
                        ? 'থাম্বনেইল প্রজেক্ট লিংক (ঐচ্ছিক)'
                        : 'Link Thumbnail (optional)'}
                    </option>
                    {thumbnailProjects.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {tp.thumbnail_text || tp.title}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={newCalNotes}
                  onChange={(e) => setNewCalNotes(e.target.value)}
                  placeholder={lang === 'bn' ? 'নোট / হুক / CTA' : 'Notes / Hook / CTA'}
                  className="sm:col-span-2 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCalForm(false)}
                  className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={calFormSaving}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                >
                  {calFormSaving ? t.common.saving : t.common.save}
                </button>
              </div>
            </form>
          )}

          {calSuccess && (
            <div
              role="status"
              className="flex items-center justify-between gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/35 p-3.5 text-xs text-emerald-200"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{calSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setCalSuccess(null)}
                className="text-emerald-300/80 hover:text-emerald-100 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {calError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{calError}</span>
              </div>
              <button
                type="button"
                onClick={() => setCalError(null)}
                className="text-rose-300/80 hover:text-rose-100 cursor-pointer shrink-0"
                aria-label={t.common.close}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-lg bg-[#111827] p-1 border border-slate-800">
                {(['all', 'short', 'long'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormatFilter(f)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      formatFilter === f
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f === 'all' ? t.common.all : f === 'short' ? t.common.short : t.common.long}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg bg-[#111827] p-1 border border-slate-800">
                {(['all', 'planned', 'in_progress', 'published'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === st
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st === 'all' ? t.common.all : t.planner.statuses[st]}
                  </button>
                ))}
              </div>
            </div>

            <span className="text-xs text-slate-400 font-mono-tabular">
              {filteredItems.length} / {calendarItems.length}
            </span>
          </div>

          {/* Calendar Grid + Selected Day Inspector */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              {filteredItems.length === 0 ? (
                <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-10 text-center">
                  <CalendarDays className="h-7 w-7 text-slate-600 mx-auto" />
                  <p className="mt-3 text-sm font-medium text-white">{t.common.noDataYet}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setFormatFilter('all');
                      setStatusFilter('all');
                    }}
                    className="mt-3 rounded-lg border border-slate-700 px-3.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    {t.common.all}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {filteredItems.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    const normalizedStatus = normalizeContentStatus(item.status);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedDayId(item.id)}
                        className={`text-left rounded-xl border p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                          isSelected
                            ? 'border-rose-500 bg-[#161F2E]'
                            : 'border-slate-800/90 bg-[#111827] hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                            <span className="font-mono-tabular font-semibold text-slate-200">
                              {t.planner.dayPrefix} {item.day} · {item.dateLabel}
                            </span>
                            <span
                              className={
                                item.format === 'long'
                                  ? 'text-rose-400 font-medium'
                                  : 'text-sky-400 font-medium'
                              }
                            >
                              {item.format === 'long' ? t.common.long : t.common.short}
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-medium text-white line-clamp-2 leading-snug">
                            {item.title}
                          </p>
                          {item.topic && (
                            <p className="mt-1 text-xs text-slate-400 line-clamp-1">{item.topic}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-slate-800/70">
                          <span className={getStatusColorClass(normalizedStatus)}>
                            {t.planner.statuses[normalizedStatus]}
                          </span>
                          <span className="text-slate-500 truncate max-w-[110px]">
                            {item.targetKeyword}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Day Inspector Panel */}
            {selectedItem && (
              <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 h-fit xl:sticky xl:top-20 space-y-5">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono-tabular">
                      {t.planner.dayPrefix} {selectedItem.day} · {selectedItem.dateLabel}
                    </span>
                    <span
                      className={
                        selectedItem.format === 'long'
                          ? 'text-rose-400 font-medium'
                          : 'text-sky-400 font-medium'
                      }
                    >
                      {selectedItem.format === 'long' ? t.common.long : t.common.short}
                    </span>
                  </div>
                  <div className="mt-2 flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-white leading-snug">
                      {selectedItem.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleCopyField('title', selectedItem.title)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white shrink-0 cursor-pointer"
                      aria-label={t.common.copy}
                    >
                      {copiedField === 'title' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-800/80 text-sm">
                  <div>
                    <p className="text-xs text-slate-400 mb-1">{t.planner.topicLabel}</p>
                    <p className="text-slate-200 leading-relaxed">{selectedItem.topic}</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-xs text-slate-400">{t.planner.hookLabel}</p>
                      <button
                        type="button"
                        onClick={() => handleCopyField('hook', selectedItem.hook)}
                        className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        {copiedField === 'hook' ? t.common.copied : t.common.copy}
                      </button>
                    </div>
                    <p className="text-slate-100 leading-relaxed">{selectedItem.hook}</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-xs text-slate-400">{t.planner.ctaLabel}</p>
                      <button
                        type="button"
                        onClick={() => handleCopyField('cta', selectedItem.cta)}
                        className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        {copiedField === 'cta' ? t.common.copied : t.common.copy}
                      </button>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{selectedItem.cta}</p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400 mb-1">{t.planner.keywordLabel}</p>
                    <p className="font-mono-tabular text-xs text-emerald-400">
                      {selectedItem.targetKeyword}
                    </p>
                  </div>

                  {/* 1-Click Status Switcher */}
                  <div>
                    <span className="block text-xs text-slate-400 mb-2">
                      {t.planner.statusLabel}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#0B0F17] p-1 border border-slate-800">
                      {(['planned', 'in_progress', 'published'] as const).map((st) => {
                        const isActive = normalizeContentStatus(selectedItem.status) === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleCalendarStatusChange(selectedItem.id, st)}
                            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              isActive
                                ? st === 'published'
                                  ? 'bg-emerald-600 text-white'
                                  : st === 'in_progress'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-slate-700 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {t.planner.statuses[st]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-4 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleOpenInScriptStudio(selectedItem)}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors cursor-pointer"
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>{t.planner.writeScript}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddCalendarItemToTasks(selectedItem)}
                      disabled={addedTaskIds[selectedItem.id]}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:text-emerald-400 transition-colors cursor-pointer"
                    >
                      {addedTaskIds[selectedItem.id] ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span className="truncate">
                        {addedTaskIds[selectedItem.id]
                          ? t.planner.addedToTasks
                          : t.planner.addToTasks}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveDayAsIdea(selectedItem)}
                      disabled={savedIdeaIds[selectedItem.id]}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:text-emerald-400 transition-colors cursor-pointer"
                    >
                      {savedIdeaIds[selectedItem.id] ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <BookmarkPlus className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      <span className="truncate">
                        {savedIdeaIds[selectedItem.id]
                          ? t.supabase.savedToCloud
                          : t.supabase.saveAsIdeaBtn}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCalendarDelete(selectedItem.id)}
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-500 hover:border-rose-500/40 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t.common.delete}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VIDEO IDEAS BANK (Supabase video_ideas) */}
      {subTab === 'ideas' && (
        <div className="space-y-6">
          {!user ? (
            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 text-sm text-slate-300">
                <Database className="h-5 w-5 text-rose-400 shrink-0" />
                <span>{t.supabase.signInPrompt}</span>
              </div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                {t.supabase.signInAction}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">{t.supabase.videoIdeasTitle}</h2>
                  <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                    {videoIdeas.length} {lang === 'bn' ? 'টি সংরক্ষিত আইডিয়া' : 'saved ideas'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIdeaForm((v) => !v)}
                  className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap cursor-pointer"
                >
                  {showIdeaForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  <span>{showIdeaForm ? t.common.cancel : t.supabase.addIdeaBtn}</span>
                </button>
              </div>

              {ideaSuccess && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/35 p-3 text-xs text-emerald-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>{ideaSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIdeaSuccess(null)}
                    className="cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {ideaError && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/45 p-3 text-xs text-rose-200"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed break-words">{ideaError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIdeaError(null)}
                    className="text-rose-300/80 hover:text-rose-100 cursor-pointer shrink-0"
                    aria-label={t.common.close}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {showIdeaForm && (
                <form
                  onSubmit={handleCreateIdeaSubmit}
                  className="rounded-xl border border-slate-700 bg-[#111827] p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {lang === 'bn' ? 'ভিডিও আইডিয়ার শিরোনাম *' : 'Video Idea Title *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={ideaTitle}
                        onChange={(e) => setIdeaTitle(e.target.value)}
                        placeholder={
                          lang === 'bn'
                            ? 'যেমন: ২০২৬ সালে ইউটিউব শুরু করার সম্পূর্ণ রোডম্যাপ'
                            : 'e.g. Complete YouTube Beginner Roadmap 2026'
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.seo.formatLabel}
                      </label>
                      <select
                        value={ideaFormat}
                        onChange={(e) => setIdeaFormat(normalizeVideoIdeaFormat(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                      >
                        <option value="Long Video">{t.common.long}</option>
                        <option value="Shorts">{t.common.short}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.tasks.priorityLabel}
                      </label>
                      <select
                        value={ideaPriority}
                        onChange={(e) =>
                          setIdeaPriority(normalizeVideoIdeaPriority(e.target.value))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                      >
                        <option value="High">{t.tasks.priorities.high}</option>
                        <option value="Medium">{t.tasks.priorities.medium}</option>
                        <option value="Low">{t.tasks.priorities.low}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.seo.audienceLabel}
                      </label>
                      <input
                        type="text"
                        value={ideaAudience}
                        onChange={(e) => setIdeaAudience(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.planner.hookLabel}
                      </label>
                      <input
                        type="text"
                        value={ideaHook}
                        onChange={(e) => setIdeaHook(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {lang === 'bn' ? 'ডেসক্রিপশন আউটলাইন' : 'Description Outline'}
                      </label>
                      <textarea
                        rows={2}
                        value={ideaOutline}
                        onChange={(e) => setIdeaOutline(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    {seoProjects.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">
                          SEO Project
                        </label>
                        <select
                          value={ideaSeoId}
                          onChange={(e) => setIdeaSeoId(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                        >
                          <option value="">—</option>
                          {seoProjects.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {keywordProjects.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">
                          Keyword
                        </label>
                        <select
                          value={ideaKeywordId}
                          onChange={(e) => setIdeaKeywordId(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                        >
                          <option value="">—</option>
                          {keywordProjects.map((kp) => (
                            <option key={kp.id} value={kp.id}>
                              {kp.keyword}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowIdeaForm(false)}
                      className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="submit"
                      disabled={ideaSaving}
                      className="rounded-lg bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                    >
                      {ideaSaving ? t.common.saving : t.common.save}
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
                {videoIdeas.length === 0 ? (
                  <div className="p-10 text-center">
                    <Lightbulb className="h-7 w-7 text-slate-600 mx-auto" />
                    <p className="mt-2 text-sm text-slate-300">{t.common.noDataYet}</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-800/70">
                    {videoIdeas.map((idea) => {
                      const normStatus = normalizeVideoIdeaStatus(idea.status);
                      const normPriority = normalizeVideoIdeaPriority(idea.priority);
                      const priorityLabel =
                        normPriority === 'High'
                          ? t.tasks.priorities.high
                          : normPriority === 'Low'
                            ? t.tasks.priorities.low
                            : t.tasks.priorities.medium;
                      const isShortFormat = (idea.video_format ?? '').toLowerCase().includes('short');
                      const isLongFormat = !isShortFormat;
                      return (
                        <li
                          key={idea.id}
                          className="p-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between hover:bg-slate-800/25"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-semibold text-white">{idea.title}</p>
                            {idea.hook && (
                              <p className="text-xs text-slate-300">
                                <span className="text-slate-500">{t.planner.hookLabel}:</span>{' '}
                                {idea.hook}
                              </p>
                            )}
                            {idea.description_outline && (
                              <p className="text-xs text-slate-400">{idea.description_outline}</p>
                            )}
                            <p className="text-xs text-slate-500">
                              <span
                                className={isLongFormat ? 'text-rose-400' : 'text-sky-400'}
                              >
                                {isLongFormat ? t.common.long : t.common.short}
                              </span>
                              {' · '}
                              <span>{priorityLabel}</span>
                              {idea.target_audience ? ` · ${idea.target_audience}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <select
                              value={normStatus}
                              onChange={(e) => handleIdeaStatusChange(idea.id, e.target.value)}
                              className="rounded-lg border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                            >
                              <option value="New">{lang === 'bn' ? 'নতুন' : 'New'}</option>
                              <option value="Approved">{lang === 'bn' ? 'অনুমোদিত' : 'Approved'}</option>
                              <option value="Scripted">{lang === 'bn' ? 'স্ক্রিপ্ট সম্পন্ন' : 'Scripted'}</option>
                              <option value="Rejected">{lang === 'bn' ? 'বাতিল' : 'Rejected'}</option>
                            </select>

                            <button
                              type="button"
                              onClick={() =>
                                handleOpenInScriptStudio({
                                  title: idea.title,
                                  format: isLongFormat ? 'long' : 'short',
                                })
                              }
                              className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                            >
                              {t.planner.writeScript}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleIdeaDelete(idea.id)}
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

              {/* Saved Keywords Bank (Supabase keyword_research_project) */}
              <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Hash className="h-4 w-4 text-emerald-400" />
                      <span>
                        {lang === 'bn'
                          ? 'সংরক্ষিত কীওয়ার্ড তালিকা (Supabase)'
                          : 'Saved Keywords Bank (Supabase)'}
                      </span>
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                      {keywordProjects.length}{' '}
                      {lang === 'bn' ? 'টি সংরক্ষিত কীওয়ার্ড' : 'saved keywords'}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleCreateKeywordQuick}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    required
                    value={kwInput}
                    onChange={(e) => setKwInput(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'নতুন টার্গেট কীওয়ার্ড লিখুন (যেমন: bangla meditation music)'
                        : 'Add a target keyword (e.g. guided sleep meditation)'
                    }
                    className="sm:col-span-5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <select
                    value={kwIntent}
                    onChange={(e) => setKwIntent(e.target.value)}
                    className="sm:col-span-2 rounded-lg border border-slate-700 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
                  >
                    <option value="informational">Informational</option>
                    <option value="tutorial">Tutorial</option>
                    <option value="commercial">Commercial</option>
                    <option value="entertainment">Entertainment</option>
                  </select>
                  <input
                    type="text"
                    value={kwNotes}
                    onChange={(e) => setKwNotes(e.target.value)}
                    placeholder={lang === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Notes (optional)'}
                    className="sm:col-span-3 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={kwSaving || !kwInput.trim()}
                    className="sm:col-span-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {kwSaving
                      ? t.common.saving
                      : lang === 'bn'
                        ? 'কীওয়ার্ড সেভ'
                        : 'Save Keyword'}
                  </button>
                </form>

                {kwSuccess && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/35 p-2.5 text-xs text-emerald-200">
                    <span>{kwSuccess}</span>
                    <button
                      type="button"
                      onClick={() => setKwSuccess(null)}
                      className="cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {kwError && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-xs text-rose-200"
                  >
                    <span className="break-words">{kwError}</span>
                    <button
                      type="button"
                      onClick={() => setKwError(null)}
                      className="cursor-pointer shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {keywordProjects.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {lang === 'bn'
                      ? 'এখনো কোনো কীওয়ার্ড সংরক্ষিত নেই। উপরে নতুন কীওয়ার্ড যোগ করুন অথবা AI SEO Assistant থেকে সেভ করুন।'
                      : 'No saved keywords yet. Add one above or save keywords from the AI SEO Assistant.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800/80 overflow-hidden">
                    {keywordProjects.map((kp) => (
                      <div
                        key={kp.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-800/25"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-emerald-300 truncate">
                            {kp.keyword}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {[
                              kp.search_intent,
                              kp.competition ? `Competition: ${kp.competition}` : null,
                              kp.notes,
                            ]
                              .filter(Boolean)
                              .join(' · ') || kp.project_name || '—'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteKeywordSafe(kp.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer shrink-0"
                          aria-label={t.common.delete}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: SCRIPT & HOOK STUDIO */}
      {subTab === 'script' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateScript}
            className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="lg:col-span-2">
                <label
                  htmlFor="script-topic"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t.planner.scriptTopicLabel} *
                </label>
                <input
                  id="script-topic"
                  type="text"
                  required
                  minLength={3}
                  value={scriptTopic}
                  onChange={(e) => {
                    setScriptTopic(e.target.value);
                    setLinkedCalendarId(null);
                  }}
                  placeholder={t.planner.scriptTopicPlaceholder}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="script-tone"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t.planner.toneLabel}
                </label>
                <input
                  id="script-tone"
                  type="text"
                  value={scriptTone}
                  onChange={(e) => setScriptTone(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <span className="block text-xs font-medium text-slate-400 mb-1.5">
                    {t.seo.formatLabel}
                  </span>
                  <div className="inline-flex rounded-lg bg-[#0B0F17] p-1 border border-slate-800">
                    {(['short', 'long'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setScriptFormat(f)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          scriptFormat === f
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {f === 'short' ? t.common.short : t.common.long}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={scriptLoading || scriptTopic.trim().length < 3}
                  className="flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {scriptLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>{scriptLoading ? t.common.generating : t.planner.generateScriptBtn}</span>
                </button>
              </div>
            </div>

            {scriptSuccess && (
              <div
                role="status"
                className="flex items-center justify-between gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/35 p-3.5 text-xs text-emerald-200"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{scriptSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setScriptSuccess(null)}
                  className="text-emerald-300/80 hover:text-emerald-100 cursor-pointer"
                  aria-label={t.common.close}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {scriptError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{scriptError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setScriptError(null)}
                  className="text-rose-300/80 hover:text-rose-100 cursor-pointer shrink-0"
                  aria-label={t.common.close}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </form>

          {activeScript && (
            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-800/80">
                <div>
                  <h2 className="text-lg font-semibold text-white">{activeScript.title}</h2>
                  <p className="mt-1 text-xs text-slate-400 font-mono-tabular">
                    {activeScript.format === 'short' ? t.common.short : t.common.long} ·{' '}
                    {activeScript.estimatedDuration}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyFullScript}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedScript ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedScript ? t.common.copied : t.planner.copyScript}</span>
                </button>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-rose-400 mb-3">
                  {t.planner.hooksHeading}
                </h3>
                <ol className="space-y-2 text-sm text-slate-100">
                  {activeScript.hooks.map((hook, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="font-mono-tabular text-xs text-slate-500 mt-1">
                        0{i + 1}.
                      </span>
                      <span className="leading-relaxed">{hook}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-5 border-t border-slate-800/80">
                <h3 className="text-sm font-semibold text-white mb-4">
                  {t.planner.sectionsHeading}
                </h3>
                <div className="divide-y divide-slate-800/70">
                  {activeScript.sections.map((sec, idx) => (
                    <div key={idx} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-100">{sec.heading}</h4>
                        <span className="font-mono-tabular text-xs text-slate-400">
                          {sec.timestamp}
                        </span>
                      </div>
                      <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                        {sec.spokenText}
                      </p>
                      <p className="text-xs text-amber-300/90">
                        {t.planner.visualCue}: {sec.visualCue}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-5 border-t border-slate-800/80">
                <h3 className="text-sm font-semibold text-emerald-400 mb-3">
                  {t.planner.ctasHeading}
                </h3>
                <ul className="space-y-2 text-sm text-slate-200">
                  {activeScript.ctas.map((cta, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-slate-500">·</span>
                      <span>{cta}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Saved Scripts Library (persisted to Supabase per channel) */}
          <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  {lang === 'bn'
                    ? 'সংরক্ষিত স্ক্রিপ্ট তালিকা (Supabase)'
                    : 'Saved Scripts Library (Supabase)'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                  {savedScripts.length}{' '}
                  {lang === 'bn' ? 'টি সংরক্ষিত স্ক্রিপ্ট' : 'saved scripts'}
                </p>
              </div>
            </div>

            {savedScripts.length === 0 ? (
              <p className="text-xs text-slate-400">
                {lang === 'bn'
                  ? 'এখনো কোনো স্ক্রিপ্ট সংরক্ষিত নেই। উপরে টপিক লিখে স্ক্রিপ্ট জেনারেট করলে তা স্বয়ংক্রিয়ভাবে সেভ হবে।'
                  : 'No saved scripts yet. Generate a script above and it will automatically persist across refreshes.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-800/70 rounded-lg border border-slate-800/80 overflow-hidden">
                {savedScripts.map((sc) => {
                  const isActive = activeSavedScriptId === sc.id;
                  return (
                    <li
                      key={sc.id}
                      className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                        isActive ? 'bg-slate-800/50' : 'hover:bg-slate-800/25'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveScript(sc);
                          setActiveSavedScriptId(sc.id);
                          setScriptTopic(sc.title);
                          setScriptFormat(sc.format);
                          setLinkedCalendarId(sc.calendarItemId ?? null);
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-sm font-medium text-white truncate">{sc.title}</p>
                        <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                          {sc.format === 'short' ? t.common.short : t.common.long} ·{' '}
                          {sc.estimatedDuration} ·{' '}
                          {new Date(sc.createdAt).toLocaleDateString()}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedScriptSafe(sc.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer shrink-0"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: NICHE FORMULA */}
      {subTab === 'niche' && (
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-white">{t.planner.nicheTitle}</h2>
            <p className="mt-1 text-sm text-slate-400">
              {channel.name} · {effectiveNiche} — {t.planner.nicheDesc}
            </p>
          </div>

          <div className="divide-y divide-slate-800/80">
            {nichePillars.map((pillar, idx) => (
              <div key={idx} className="py-5 first:pt-2 last:pb-0 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-white">{pillar.title}</h3>
                  <span className="text-xs font-medium text-rose-400">{pillar.ratio}</span>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{pillar.desc}</p>
                <p className="text-xs text-slate-400">{pillar.example}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
