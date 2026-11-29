import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Circle,
  Cloud,
  Copy,
  Database,
  Hash,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {Channel, Language, SeoResult, UserProfile} from '../types';
import type {
  DbKeywordResearchProject,
  DbSeoProject,
  DbThumbnailProject,
} from '../lib/supabaseDb';
import {
  normalizeSeoProjectStatus,
  normalizeThumbnailProjectStatus,
} from '../lib/supabaseDb';
import {isValidUuid, sanitizeExternalUrl} from '../lib/supabase';
import {translations} from '../i18n';
import {api, ApiError} from '../lib/api';

interface SeoErrorBanner {
  title: string;
  reason: string;
  code?: string;
}

function mapChannelLanguageToCode(channelLang: string | undefined, fallback: Language): string {
  if (channelLang === 'English') return 'en';
  if (channelLang === 'Banglish') return 'Banglish';
  if (channelLang === 'Bengali') return 'bn';
  return fallback;
}

function formatSeoGenerationError(err: unknown, lang: Language): SeoErrorBanner {
  if (err instanceof ApiError) {
    const isBn = lang === 'bn';
    const titles: Record<string, string> = {
      MISSING_API_KEY: isBn ? 'AI API Key কনফিগার করা নেই' : 'Missing AI API Configuration',
      API_KEY_INVALID: isBn ? 'AI API Key গ্রহণযোগ্য নয়' : 'Invalid AI API Key',
      QUOTA_EXHAUSTED: isBn ? 'AI কোটা বা রেট লিমিট শেষ' : 'AI Quota / Rate Limit Reached',
      RATE_LIMITED: isBn ? 'অনেক দ্রুত অনুরোধ পাঠানো হয়েছে' : 'Too Many Requests',
      MODEL_NOT_FOUND: isBn ? 'AI মডেল পাওয়া যায়নি' : 'AI Model Unavailable',
      AI_TIMEOUT: isBn ? 'নেটওয়ার্ক / টাইমআউট ত্রুটি' : 'Request Timed Out',
      NETWORK_ERROR: isBn ? 'নেটওয়ার্ক সংযোগ ত্রুটি' : 'Network Connection Error',
      INVALID_AI_RESPONSE: isBn ? 'অবৈধ বা অসম্পূর্ণ AI উত্তর' : 'Invalid AI Response',
      BAD_REQUEST: isBn ? 'অনুরোধের তথ্য সঠিক নয়' : 'Invalid Request Input',
    };
    const title =
      titles[err.code] ?? (isBn ? 'AI এসইও তৈরি করতে সমস্যা হয়েছে' : 'AI SEO Generation Failed');
    const reason =
      err.details && !err.message.includes(err.details)
        ? `${err.message} (${err.details})`
        : err.message;
    return {title, reason, code: err.code};
  }

  const raw = err instanceof Error ? err.message : String(err);
  return {
    title: lang === 'bn' ? 'AI এসইও তৈরি করতে সমস্যা হয়েছে' : 'AI SEO Generation Failed',
    reason:
      raw ||
      (lang === 'bn'
        ? 'অপ্রত্যাশিত ত্রুটি ঘটেছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
        : 'An unexpected error occurred while generating SEO.'),
  };
}

function buildSeoProjectNotes(result: SeoResult): string {
  const metaLines = [
    `Topic: ${result.topic}`,
    result.channelNiche ? `Channel Niche: ${result.channelNiche}` : null,
    result.audience ? `Target Audience: ${result.audience}` : null,
    `Format: ${result.format === 'short' ? 'YouTube Shorts' : 'Long-form Video'}`,
    `Language: ${result.outputLanguage}`,
  ].filter(Boolean);
  return `${metaLines.join(' | ')}\n\n${result.description}`;
}

interface SeoAssistantViewProps {
  lang: Language;
  channel: Channel;
  history: SeoResult[];
  aiConfigured: boolean | null;
  user: UserProfile | null;
  onOpenAuth: () => void;
  seoProjects: DbSeoProject[];
  thumbnailProjects: DbThumbnailProject[];
  keywordProjects: DbKeywordResearchProject[];
  onSaveSeoResult: (result: SeoResult) => void;
  onUpdateChecklist: (resultId: string, checklistId: string) => void;
  onCreateSeoProject: (payload: {
    title: string;
    target_keyword?: string | null;
    secondary_keywords?: string[];
    target_language?: string | null;
    status?: string;
    seo_score?: number | null;
    notes?: string | null;
  }) => Promise<DbSeoProject | null>;
  onUpdateSeoProjectStatus: (id: string, status: string) => Promise<void>;
  onDeleteSeoProject: (id: string) => Promise<void>;
  onCreateThumbnailProject: (payload: {
    seo_project_id?: string | null;
    title: string;
    thumbnail_text?: string | null;
    prompt?: string | null;
    image_url?: string | null;
    aspect_ratio?: string | null;
    ctr_score?: number | null;
    status?: string | null;
  }) => Promise<DbThumbnailProject | null>;
  onUpdateThumbnailStatus: (id: string, status: string) => Promise<void>;
  onDeleteThumbnailProject: (id: string) => Promise<void>;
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
  onUpdateKeywordProject: (
    id: string,
    patch: {competition?: string | null; notes?: string | null},
  ) => Promise<void>;
  onDeleteKeywordProject: (id: string) => Promise<void>;
}

export const SeoAssistantView: React.FC<SeoAssistantViewProps> = ({
  lang,
  channel,
  history,
  aiConfigured,
  user,
  onOpenAuth,
  seoProjects,
  thumbnailProjects,
  keywordProjects,
  onSaveSeoResult,
  onUpdateChecklist,
  onCreateSeoProject,
  onUpdateSeoProjectStatus,
  onDeleteSeoProject,
  onCreateThumbnailProject,
  onUpdateThumbnailStatus,
  onDeleteThumbnailProject,
  onCreateKeywordProject,
  onUpdateKeywordProject,
  onDeleteKeywordProject,
}) => {
  const t = translations[lang];
  const [topic, setTopic] = useState('');
  const [channelNiche, setChannelNiche] = useState(channel.niche);
  const [audience, setAudience] = useState('');
  const [format, setFormat] = useState<'long' | 'short'>('long');
  const [outputLanguage, setOutputLanguage] = useState<string>(() =>
    mapChannelLanguageToCode(channel.language, lang),
  );
  const [draftTitle, setDraftTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SeoErrorBanner | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(history[0]?.id ?? null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Supabase Save states
  const [activeDbSeoId, setActiveDbSeoId] = useState<string | null>(seoProjects[0]?.id ?? null);
  const [savingCloudKey, setSavingCloudKey] = useState<string | null>(null);
  const [savedCloudKeys, setSavedCloudKeys] = useState<Record<string, boolean>>({});
  const [dbError, setDbError] = useState<string | null>(null);

  // Manual Thumbnail Project Form
  const [showThumbForm, setShowThumbForm] = useState(false);
  const [thumbTitle, setThumbTitle] = useState('');
  const [thumbText, setThumbText] = useState('');
  const [thumbPrompt, setThumbPrompt] = useState('');
  const [thumbImageUrl, setThumbImageUrl] = useState('');
  const [thumbRatio, setThumbRatio] = useState<'16:9' | '9:16'>('16:9');
  const [thumbCtr, setThumbCtr] = useState('8');
  const [thumbError, setThumbError] = useState<string | null>(null);
  const [thumbSuccess, setThumbSuccess] = useState<string | null>(null);
  const [thumbToast, setThumbToast] = useState<{type: 'error' | 'success'; message: string} | null>(
    null,
  );

  // Manual Keyword Research Form
  const [showKwForm, setShowKwForm] = useState(false);
  const [kwProjectName, setKwProjectName] = useState('');
  const [kwMain, setKwMain] = useState('');
  const [kwVolume, setKwVolume] = useState('');
  const [kwCompetition, setKwCompetition] = useState<'Low' | 'Medium' | 'High'>('Low');
  const [kwDifficulty, setKwDifficulty] = useState('35');
  const [kwIntent, setKwIntent] = useState('');
  const [kwRelated, setKwRelated] = useState('');
  const [kwNotes, setKwNotes] = useState('');

  useEffect(() => {
    setChannelNiche(channel.niche);
    setOutputLanguage(mapChannelLanguageToCode(channel.language, lang));
    setSelectedId(history[0]?.id ?? null);
    setError(null);
    setSuccessMsg(null);
  }, [channel.id, channel.niche, channel.language]);

  useEffect(() => {
    if (!activeDbSeoId && seoProjects[0]?.id) {
      setActiveDbSeoId(seoProjects[0].id);
    }
  }, [seoProjects, activeDbSeoId]);

  const activeResult = useMemo(() => {
    if (selectedId) {
      const found = history.find((item) => item.id === selectedId);
      if (found) return found;
    }
    return history[0] ?? null;
  }, [history, selectedId]);

  const checklistStats = useMemo(() => {
    if (!activeResult) return {passed: 0, total: 0};
    const total = activeResult.checklist.length;
    const passed = activeResult.checklist.filter((c) => c.passed).length;
    return {passed, total};
  }, [activeResult]);

  const computedScore = useMemo(() => {
    if (!activeResult) return 0;
    if (activeResult.checklist.length === 0) return activeResult.seoScore;
    const checklistBoost = Math.round((checklistStats.passed / checklistStats.total) * 20);
    return Math.min(100, Math.max(45, activeResult.seoScore - 10 + checklistBoost));
  }, [activeResult, checklistStats]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1800);
  };

  const handleCopyFullPack = () => {
    if (!activeResult) return;
    const pack = [
      `TOPIC: ${activeResult.topic}`,
      activeResult.channelNiche ? `NICHE: ${activeResult.channelNiche}` : '',
      '',
      'SEO TITLES (5):',
      ...activeResult.titles.map((ti, i) => `${i + 1}. ${ti.text}`),
      '',
      'DESCRIPTION:',
      activeResult.description,
      '',
      `TAGS:\n${activeResult.tags.join(', ')}`,
      '',
      `HASHTAGS:\n${activeResult.hashtags.join(' ')}`,
      '',
      'THUMBNAIL TEXT IDEAS:',
      ...activeResult.thumbnailTexts.map((th, i) => `${i + 1}. "${th.overlay}" — ${th.visualIdea}`),
    ]
      .filter((line) => line !== undefined)
      .join('\n');
    handleCopy('full_pack', pack);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    const effectiveNiche = channelNiche.trim() || channel.niche.trim();
    const cleanAudience = audience.trim();

    if (cleanTopic.length < 3) {
      setError({
        title: lang === 'bn' ? 'ভিডিওর বিষয় প্রয়োজন' : 'Video Topic Required',
        reason:
          lang === 'bn'
            ? 'অনুগ্রহ করে ভিডিওর বিষয় কমপক্ষে ৩ অক্ষরে লিখুন।'
            : 'Please enter a video topic of at least 3 characters.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    if (effectiveNiche.length < 2) {
      setError({
        title: lang === 'bn' ? 'চ্যানেলের নিশ প্রয়োজন' : 'Channel Niche Required',
        reason:
          lang === 'bn'
            ? 'অনুগ্রহ করে আপনার চ্যানেলের নিশ লিখুন অথবা Channel Details থেকে নিশ সেট করুন।'
            : 'Please enter your channel niche above or set it in Channel Details.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    if (aiConfigured === false) {
      setError({
        title: lang === 'bn' ? 'AI API Key কনফিগার করা নেই' : 'Missing AI API Configuration',
        reason: t.seo.aiNotConfigured,
        code: 'MISSING_API_KEY',
      });
      return;
    }

    setError(null);
    setDbError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await api.generateSeo({
        channel: {...channel, niche: effectiveNiche},
        topic: cleanTopic,
        channelNiche: effectiveNiche,
        audience: cleanAudience,
        format,
        outputLanguage,
        draftTitle: draftTitle.trim() || undefined,
      });

      const created: SeoResult = {
        ...res.data,
        topic: cleanTopic,
        channelNiche: effectiveNiche,
        audience: cleanAudience || undefined,
        format,
        outputLanguage,
        id: `seo_${Date.now()}`,
        channelId: channel.id,
        createdAt: new Date().toISOString(),
        isSample: false,
      };

      let cloudSaveFailed = false;
      if (user) {
        try {
          const savedProject = await onCreateSeoProject({
            title: created.titles[0]?.text || cleanTopic,
            target_keyword: created.keywords[0]?.keyword || cleanTopic,
            secondary_keywords: created.tags.slice(0, 12),
            target_language: outputLanguage,
            status: 'Draft',
            seo_score: created.seoScore,
            notes: buildSeoProjectNotes(created),
          });
          if (savedProject?.id) {
            created.id = savedProject.id;
            setActiveDbSeoId(savedProject.id);
            setSavedCloudKeys((prev) => ({...prev, [`seo_${savedProject.id}`]: true}));
          } else {
            cloudSaveFailed = true;
          }
        } catch (saveErr) {
          cloudSaveFailed = true;
          setDbError(
            saveErr instanceof Error
              ? saveErr.message
              : 'SEO pack generated, but saving to Supabase failed.',
          );
        }
      }

      onSaveSeoResult(created);
      setSelectedId(created.id);
      if (!cloudSaveFailed) {
        setSuccessMsg(t.seo.successGenerated);
      }
    } catch (err) {
      setError(formatSeoGenerationError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCurrentSeoToCloud = async () => {
    if (!activeResult) return;
    if (!user) {
      onOpenAuth();
      return;
    }
    setDbError(null);
    setSuccessMsg(null);
    setSavingCloudKey('seo_pack');
    try {
      const effectiveNiche = activeResult.channelNiche || channelNiche.trim() || channel.niche.trim();
      const effectiveAudience = activeResult.audience || audience.trim() || undefined;
      const normalizedPack: SeoResult = {
        ...activeResult,
        channelNiche: effectiveNiche || undefined,
        audience: effectiveAudience,
        outputLanguage: activeResult.outputLanguage || outputLanguage,
      };
      const saved = await onCreateSeoProject({
        title: normalizedPack.titles[0]?.text || normalizedPack.topic,
        target_keyword: normalizedPack.keywords[0]?.keyword || normalizedPack.topic,
        secondary_keywords: normalizedPack.tags.slice(0, 12),
        target_language: normalizedPack.outputLanguage,
        status: computedScore >= 80 ? 'Optimized' : 'Draft',
        seo_score: computedScore,
        notes: buildSeoProjectNotes(normalizedPack),
      });
      if (saved?.id) {
        setActiveDbSeoId(saved.id);
        setSavedCloudKeys((prev) => ({...prev, [`seo_${activeResult.id}`]: true}));
        setSuccessMsg(
          lang === 'bn'
            ? 'SEO প্রজেক্ট সফলভাবে Supabase-এ সংরক্ষিত হয়েছে।'
            : 'SEO project saved to Supabase successfully.',
        );
      }
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Failed to save SEO project.');
    } finally {
      setSavingCloudKey(null);
    }
  };

  const showThumbNotification = (type: 'error' | 'success', message: string) => {
    setThumbToast({type, message});
    window.setTimeout(() => {
      setThumbToast((current) => (current?.message === message ? null : current));
    }, type === 'error' ? 8000 : 4000);
  };

  const resolveValidSeoProjectId = (candidate?: string | null): string | null => {
    if (!candidate || !isValidUuid(candidate)) return null;
    return seoProjects.some((p) => p.id === candidate) ? candidate : null;
  };

  const handleSaveAiThumbnail = async (idx: number, overlay: string, visualIdea: string) => {
    if (!user) {
      const msg =
        lang === 'bn'
          ? 'থাম্বনেইল প্রজেক্ট সংরক্ষণ করতে প্রথমে সাইন ইন করুন।'
          : 'Please sign in first to save a thumbnail project to Supabase.';
      setThumbError(msg);
      showThumbNotification('error', msg);
      onOpenAuth();
      return;
    }
    setDbError(null);
    setThumbError(null);
    setThumbSuccess(null);
    const key = `thumb_${activeResult?.id ?? 'x'}_${idx}`;
    setSavingCloudKey(key);
    try {
      const linkedSeoId =
        resolveValidSeoProjectId(activeResult?.id) ?? resolveValidSeoProjectId(activeDbSeoId);
      const saved = await onCreateThumbnailProject({
        seo_project_id: linkedSeoId,
        title: activeResult?.topic || overlay,
        thumbnail_text: overlay,
        prompt: visualIdea,
        aspect_ratio: activeResult?.format === 'short' ? '9:16' : '16:9',
        ctr_score: 8,
        status: 'Draft',
      });
      if (!saved) {
        throw new Error('Could not save thumbnail project (no user session).');
      }
      setSavedCloudKeys((prev) => ({...prev, [key]: true}));
      const okMsg =
        lang === 'bn'
          ? 'থাম্বনেইল প্রজেক্ট Supabase-এ সংরক্ষিত হয়েছে।'
          : 'Thumbnail project saved to Supabase.';
      setThumbSuccess(okMsg);
      showThumbNotification('success', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save thumbnail project.';
      setDbError(msg);
      setThumbError(msg);
      showThumbNotification('error', msg);
    } finally {
      setSavingCloudKey(null);
    }
  };

  const handleManualThumbSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setThumbError(null);
    setThumbSuccess(null);

    if (!user) {
      const msg =
        lang === 'bn'
          ? 'থাম্বনেইল প্রজেক্ট সংরক্ষণ করতে প্রথমে সাইন ইন করুন।'
          : 'Please sign in first to save a thumbnail project to Supabase.';
      setThumbError(msg);
      showThumbNotification('error', msg);
      onOpenAuth();
      return;
    }
    if (!thumbTitle.trim()) {
      const msg =
        lang === 'bn' ? 'অনুগ্রহ করে প্রজেক্টের শিরোনাম লিখুন।' : 'Please enter a project title.';
      setThumbError(msg);
      showThumbNotification('error', msg);
      return;
    }
    if (thumbImageUrl.trim() && !sanitizeExternalUrl(thumbImageUrl)) {
      const msg =
        lang === 'bn'
          ? 'অনুগ্রহ করে বৈধ http:// বা https:// ইমেজ URL দিন।'
          : 'Please enter a valid http:// or https:// image URL.';
      setDbError(msg);
      setThumbError(msg);
      showThumbNotification('error', msg);
      return;
    }

    const parsedCtr = thumbCtr.trim() ? Math.round(Number(thumbCtr)) : null;
    if (parsedCtr !== null && (!Number.isFinite(parsedCtr) || parsedCtr < 0 || parsedCtr > 100)) {
      const msg =
        lang === 'bn'
          ? 'CTR স্কোর ০ থেকে ১০০-এর মধ্যে একটি পূর্ণ সংখ্যা হতে হবে।'
          : 'CTR score must be a whole number between 0 and 100.';
      setThumbError(msg);
      showThumbNotification('error', msg);
      return;
    }

    setDbError(null);
    setSavingCloudKey('manual_thumb');
    try {
      const saved = await onCreateThumbnailProject({
        seo_project_id: resolveValidSeoProjectId(activeDbSeoId),
        title: thumbTitle.trim(),
        thumbnail_text: thumbText.trim() || null,
        prompt: thumbPrompt.trim() || null,
        image_url: thumbImageUrl.trim() || null,
        aspect_ratio: thumbRatio,
        ctr_score: parsedCtr,
        status: 'Draft',
      });
      if (!saved) {
        throw new Error('Could not save thumbnail project (no active Supabase session).');
      }
      setThumbTitle('');
      setThumbText('');
      setThumbPrompt('');
      setThumbImageUrl('');
      setThumbCtr('8');
      setShowThumbForm(false);
      const okMsg =
        lang === 'bn'
          ? 'থাম্বনেইল প্রজেক্ট Supabase-এ সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Thumbnail project saved to Supabase.';
      setThumbSuccess(okMsg);
      showThumbNotification('success', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create thumbnail project.';
      setDbError(msg);
      setThumbError(msg);
      showThumbNotification('error', msg);
    } finally {
      setSavingCloudKey(null);
    }
  };

  const handleThumbStatusChange = async (id: string, nextStatus: string) => {
    setThumbError(null);
    setThumbSuccess(null);
    try {
      await onUpdateThumbnailStatus(id, nextStatus);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update thumbnail status.';
      setDbError(msg);
      setThumbError(msg);
      showThumbNotification('error', msg);
    }
  };

  const handleThumbDelete = async (id: string) => {
    setThumbError(null);
    setThumbSuccess(null);
    try {
      await onDeleteThumbnailProject(id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete thumbnail project.';
      setDbError(msg);
      setThumbError(msg);
      showThumbNotification('error', msg);
    }
  };

  const handleSaveAiKeyword = async (
    idx: number,
    kw: {keyword: string; intent: string; competition: 'Low' | 'Medium' | 'High'; tip: string},
  ) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setDbError(null);
    const key = `kw_${activeResult?.id ?? 'x'}_${idx}`;
    setSavingCloudKey(key);
    try {
      const linkedSeoId = isValidUuid(activeResult?.id) ? activeResult.id : activeDbSeoId;
      await onCreateKeywordProject({
        seo_project_id: linkedSeoId,
        project_name: activeResult?.topic || channel.name,
        keyword: kw.keyword,
        competition: kw.competition,
        keyword_difficulty: kw.competition === 'Low' ? 28 : kw.competition === 'Medium' ? 54 : 78,
        search_intent: kw.intent,
        related_keywords: activeResult?.tags.slice(0, 6) ?? [],
        notes: kw.tip,
      });
      setSavedCloudKeys((prev) => ({...prev, [key]: true}));
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Failed to save keyword.');
    } finally {
      setSavingCloudKey(null);
    }
  };

  const handleManualKwSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!kwMain.trim()) return;
    setDbError(null);
    setSavingCloudKey('manual_kw');
    try {
      await onCreateKeywordProject({
        seo_project_id: activeDbSeoId,
        project_name: kwProjectName.trim() || channel.name,
        keyword: kwMain.trim(),
        search_volume: kwVolume ? Number(kwVolume) : null,
        competition: kwCompetition,
        keyword_difficulty: kwDifficulty ? Number(kwDifficulty) : null,
        search_intent: kwIntent.trim() || null,
        related_keywords: kwRelated
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        notes: kwNotes.trim() || null,
      });
      setKwProjectName('');
      setKwMain('');
      setKwVolume('');
      setKwIntent('');
      setKwRelated('');
      setKwNotes('');
      setShowKwForm(false);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Failed to save keyword research.');
    } finally {
      setSavingCloudKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{t.seo.title}</h1>
        <p className="mt-1 text-sm text-slate-400">{t.seo.subtitle}</p>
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

      {/* Input Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="lg:col-span-2">
            <label htmlFor="seo-topic" className="block text-xs font-medium text-slate-300 mb-1.5">
              {t.seo.topicLabel} *
            </label>
            <input
              id="seo-topic"
              type="text"
              required
              minLength={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t.seo.topicPlaceholder}
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="seo-niche" className="block text-xs font-medium text-slate-300 mb-1.5">
              {t.seo.nicheLabel} *
            </label>
            <input
              id="seo-niche"
              type="text"
              required
              value={channelNiche}
              onChange={(e) => setChannelNiche(e.target.value)}
              placeholder={t.seo.nichePlaceholder}
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="seo-audience"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              {t.seo.audienceLabel}
            </label>
            <input
              id="seo-audience"
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder={t.seo.audiencePlaceholder}
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="seo-draft" className="block text-xs font-medium text-slate-300 mb-1.5">
              {t.seo.draftTitleLabel}
            </label>
            <input
              id="seo-draft"
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={t.seo.draftTitlePlaceholder}
              className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-end gap-4 lg:col-span-2 justify-between pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="block text-xs font-medium text-slate-400 mb-1.5">
                  {t.seo.outputLangLabel}
                </span>
                <div className="inline-flex rounded-lg bg-[#0B0F17] p-1 border border-slate-800">
                  {[
                    {id: 'bn', label: 'বাংলা'},
                    {id: 'en', label: 'English'},
                    {id: 'Banglish', label: 'Banglish'},
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOutputLanguage(opt.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        outputLanguage === opt.id
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-400 mb-1.5">
                  {t.seo.formatLabel}
                </span>
                <div className="inline-flex rounded-lg bg-[#0B0F17] p-1 border border-slate-800">
                  {(['long', 'short'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormat(f)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        format === f ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f === 'long' ? t.common.long : t.common.short}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || topic.trim().length < 3}
              className="flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>{loading ? t.common.generating : t.seo.generateBtn}</span>
            </button>
          </div>
        </div>

        {successMsg && (
          <div
            role="status"
            className="flex items-center justify-between gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/35 p-3.5 text-xs text-emerald-200"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="text-emerald-300/80 hover:text-emerald-100 cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {(error || dbError) && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                {error ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-rose-100">{error.title}</span>
                      {error.code && (
                        <span className="font-mono-tabular text-[10px] text-rose-300/80">
                          [{error.code}]
                        </span>
                      )}
                    </div>
                    <p className="text-rose-200/90 leading-relaxed break-words">{error.reason}</p>
                  </>
                ) : (
                  <p className="leading-relaxed break-words">{dbError}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setDbError(null);
              }}
              className="text-rose-300/80 hover:text-rose-100 cursor-pointer shrink-0"
              aria-label={t.common.close}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </form>

      {/* Channel SEO History Switcher */}
      {history.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
            {t.seo.savedHistory}:
          </span>
          {history.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeResult?.id === item.id
                  ? 'border-rose-500/70 bg-rose-950/30 text-white'
                  : 'border-slate-800 bg-[#111827] text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.topic.length > 36 ? `${item.topic.slice(0, 36)}…` : item.topic}
            </button>
          ))}
        </div>
      )}

      {/* Results Area */}
      {!activeResult ? (
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-12 text-center">
          <Search className="h-8 w-8 text-slate-600 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-white">{t.seo.emptyTitle}</h3>
          <p className="mt-1 text-sm text-slate-400 max-w-md mx-auto">{t.seo.emptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Result Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#111827] px-5 py-3.5">
            <div className="min-w-0 text-xs text-slate-400 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-white">{activeResult.topic}</span>
              {(activeResult.channelNiche || channel.niche) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeResult.channelNiche || channel.niche}</span>
                </>
              )}
              {activeResult.audience && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeResult.audience}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{activeResult.format === 'long' ? t.common.long : t.common.short}</span>
              <span aria-hidden="true">·</span>
              <span>
                {activeResult.outputLanguage === 'bn'
                  ? 'বাংলা'
                  : activeResult.outputLanguage === 'en'
                    ? 'English'
                    : activeResult.outputLanguage}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">{t.common.liveAiTag}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveCurrentSeoToCloud}
                disabled={savingCloudKey === 'seo_pack' || savedCloudKeys[`seo_${activeResult.id}`]}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savingCloudKey === 'seo_pack' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : savedCloudKeys[`seo_${activeResult.id}`] ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 text-rose-400" />
                )}
                <span>
                  {savedCloudKeys[`seo_${activeResult.id}`]
                    ? t.supabase.savedToCloud
                    : t.supabase.saveToCloud}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyFullPack}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedKey === 'full_pack' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'full_pack' ? t.common.copied : t.seo.copyFullPack}</span>
              </button>
            </div>
          </div>

          {/* Top Summary: Score + Interactive Checklist */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{t.seo.seoScore}</span>
                  <span className="font-mono-tabular text-slate-300">
                    {checklistStats.passed}/{checklistStats.total}
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-5xl font-bold text-white font-mono-tabular">
                    {computedScore}
                  </span>
                  <span className="text-lg text-slate-500 font-mono-tabular">/ 100</span>
                </div>
                <div className="mt-4 h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      computedScore >= 80
                        ? 'bg-emerald-500'
                        : computedScore >= 65
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                    style={{width: `${computedScore}%`}}
                  />
                </div>
              </div>
              <p className="mt-5 text-xs text-slate-400 leading-relaxed">
                {lang === 'bn'
                  ? 'প্রতিটি চেকলিস্ট আইটেম সম্পন্ন করে টিক চিহ্ন দিন — স্কোর স্বয়ংক্রিয়ভাবে আপডেট হবে।'
                  : 'Check off each optimization step below as you apply it to update your readiness score.'}
              </p>
            </div>

            <div className="lg:col-span-2 rounded-xl border border-slate-800/90 bg-[#111827] p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-base font-semibold text-white">{t.seo.checklistTitle}</h2>
                <span className="text-xs font-mono-tabular text-emerald-400">
                  {checklistStats.passed} / {checklistStats.total} {t.common.completed}
                </span>
              </div>
              <ul className="divide-y divide-slate-800/70">
                {activeResult.checklist.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onUpdateChecklist(activeResult.id, item.id)}
                      className="mt-0.5 text-slate-400 hover:text-emerald-400 cursor-pointer shrink-0"
                      aria-label={item.label}
                    >
                      {item.passed ? (
                        <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500" />
                      ) : (
                        <Circle className="h-4.5 w-4.5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${
                          item.passed ? 'text-slate-100' : 'text-slate-300'
                        }`}
                      >
                        {item.label}
                      </p>
                      <p className="text-xs text-slate-500">{item.tip}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* SEO Titles (5) + Thumbnail Text Ideas */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-base font-semibold text-white">{t.seo.titlesTitle}</h2>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'all_titles',
                      activeResult.titles.map((ti, i) => `${i + 1}. ${ti.text}`).join('\n'),
                    )
                  }
                  className="text-xs font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedKey === 'all_titles' ? t.common.copied : t.common.copy}
                </button>
              </div>
              <ul className="divide-y divide-slate-800/70">
                {activeResult.titles.map((titleObj, idx) => (
                  <li key={idx} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        <span className="font-mono-tabular text-slate-500 mr-2">0{idx + 1}.</span>
                        {titleObj.text}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {titleObj.reason} ·{' '}
                        <span className="font-mono-tabular text-slate-500">
                          {titleObj.text.length} chars
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`title_${idx}`, titleObj.text)}
                      className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedKey === `title_${idx}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedKey === `title_${idx}` ? t.common.copied : t.common.copy}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6">
              <div className="flex items-center gap-2 mb-4">
                <ImageIcon className="h-4.5 w-4.5 text-rose-400" />
                <h2 className="text-base font-semibold text-white">{t.seo.thumbnailsTitle}</h2>
              </div>
              <ul className="divide-y divide-slate-800/70">
                {activeResult.thumbnailTexts.map((th, idx) => {
                  const saveKey = `thumb_${activeResult.id}_${idx}`;
                  return (
                    <li key={idx} className="py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-bold tracking-tight text-amber-300">
                          “{th.overlay}”
                        </p>
                        <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                          {th.visualIdea}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSaveAiThumbnail(idx, th.overlay, th.visualIdea)}
                          disabled={savingCloudKey === saveKey || savedCloudKeys[saveKey]}
                          className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:text-emerald-400 whitespace-nowrap cursor-pointer"
                          title={t.supabase.saveThumbnailBtn}
                        >
                          {savingCloudKey === saveKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : savedCloudKeys[saveKey] ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <BookmarkPlus className="h-3.5 w-3.5 text-rose-400" />
                          )}
                          <span>
                            {savedCloudKeys[saveKey]
                              ? t.supabase.savedToCloud
                              : t.supabase.saveThumbnailBtn}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(`thumb_${idx}`, th.overlay)}
                          className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          {copiedKey === `thumb_${idx}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedKey === `thumb_${idx}` ? t.common.copied : t.common.copy}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Description + Tags & Hashtags */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2 rounded-xl border border-slate-800/90 bg-[#111827] p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-base font-semibold text-white">{t.seo.descTitle}</h2>
                <button
                  type="button"
                  onClick={() => handleCopy('desc', activeResult.description)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedKey === 'desc' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === 'desc' ? t.common.copied : t.common.copy}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm text-slate-200 leading-relaxed bg-[#0B0F17] rounded-lg p-4 border border-slate-800/80">
                {activeResult.description}
              </pre>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-6">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="text-base font-semibold text-white">{t.seo.tagsTitle}</h2>
                  <button
                    type="button"
                    onClick={() => handleCopy('tags', activeResult.tags.join(', '))}
                    className="flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'tags' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'tags' ? t.common.copied : t.seo.copyAllTags}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-x-2 gap-y-1.5 text-sm leading-6">
                  {activeResult.tags.map((tag, idx) => (
                    <React.Fragment key={idx}>
                      <button
                        type="button"
                        onClick={() => handleCopy(`tag_${idx}`, tag)}
                        title={t.common.copy}
                        className="text-left text-slate-300 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
                      >
                        {copiedKey === `tag_${idx}` ? (
                          <span className="text-emerald-400">{tag} ✓</span>
                        ) : (
                          tag
                        )}
                      </button>
                      {idx < activeResult.tags.length - 1 && (
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="pt-5 border-t border-slate-800/80">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1.5">
                    <Hash className="h-4 w-4 text-slate-400" />
                    <h2 className="text-base font-semibold text-white">{t.seo.hashtagsTitle}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('hashtags', activeResult.hashtags.join(' '))}
                    className="flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'hashtags' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'hashtags' ? t.common.copied : t.seo.copyHashtags}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm font-medium leading-6">
                  {activeResult.hashtags.map((ht, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleCopy(`ht_${idx}`, ht)}
                      title={t.common.copy}
                      className="text-rose-300 hover:text-rose-200 underline-offset-4 hover:underline transition-colors cursor-pointer"
                    >
                      {copiedKey === `ht_${idx}` ? `${ht} ✓` : ht}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Keyword Research Table (with 1-Click Save to Supabase keyword_research_project) */}
          <div className="rounded-xl border border-slate-800/90 bg-[#111827] overflow-hidden">
            <div className="p-5 sm:px-6 border-b border-slate-800/80 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">{t.seo.keywordsTitle}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                    <th className="py-3 px-6 font-medium">{t.seo.colKeyword}</th>
                    <th className="py-3 px-4 font-medium">{t.seo.colIntent}</th>
                    <th className="py-3 px-4 font-medium">{t.seo.colCompetition}</th>
                    <th className="py-3 px-4 font-medium">{t.seo.colTip}</th>
                    <th className="py-3 px-6 font-medium text-right">Supabase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {activeResult.keywords.map((kw, idx) => {
                    const kwSaveKey = `kw_${activeResult.id}_${idx}`;
                    return (
                      <tr key={idx} className="hover:bg-slate-800/35">
                        <td className="py-3.5 px-6 font-medium text-white whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleCopy(`kw_${idx}`, kw.keyword)}
                            className="inline-flex items-center gap-1.5 hover:text-rose-300 cursor-pointer"
                            title={t.common.copy}
                          >
                            <span>{kw.keyword}</span>
                            {copiedKey === `kw_${idx}` && (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            )}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-slate-300">{kw.intent}</td>
                        <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              kw.competition === 'Low'
                                ? 'text-emerald-400'
                                : kw.competition === 'High'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                            }
                          >
                            {kw.competition}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-400">{kw.tip}</td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSaveAiKeyword(idx, kw)}
                            disabled={savingCloudKey === kwSaveKey || savedCloudKeys[kwSaveKey]}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:text-emerald-400 cursor-pointer"
                          >
                            {savingCloudKey === kwSaveKey ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : savedCloudKeys[kwSaveKey] ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <BookmarkPlus className="h-3 w-3 text-rose-400" />
                            )}
                            <span>
                              {savedCloudKeys[kwSaveKey]
                                ? t.supabase.savedToCloud
                                : t.supabase.saveKeywordBtn}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUPABASE CLOUD WORKSPACE: SEO Projects, Thumbnail Projects & Saved Keywords */}
      <div className="space-y-6 pt-2">
        {!user ? (
          <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <Database className="h-4.5 w-4.5 text-rose-400 shrink-0" />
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
            {/* Saved SEO Projects from Supabase */}
            <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-emerald-400" />
                  <h2 className="text-base font-semibold text-white">
                    {t.supabase.savedSeoProjects}
                  </h2>
                </div>
                <span className="text-xs font-mono-tabular text-slate-400">
                  {seoProjects.length}
                </span>
              </div>

              {seoProjects.length === 0 ? (
                <p className="text-xs text-slate-400">{t.common.noDataYet}</p>
              ) : (
                <ul className="divide-y divide-slate-800/70">
                  {seoProjects.map((proj) => (
                    <li
                      key={proj.id}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{proj.title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {proj.target_keyword || '—'} ·{' '}
                          <span className="font-mono-tabular text-emerald-400">
                            {proj.seo_score ?? '—'}/100
                          </span>{' '}
                          · {proj.target_language || 'bn'} · {proj.status || 'Draft'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={normalizeSeoProjectStatus(proj.status)}
                          onChange={(e) => {
                            void onUpdateSeoProjectStatus(proj.id, e.target.value).catch((err) => {
                              setThumbToast({
                                type: 'error',
                                message:
                                  err instanceof Error
                                    ? err.message
                                    : 'Failed to update SEO project status.',
                              });
                            });
                          }}
                          className="rounded-md border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
                          aria-label="SEO Project Status"
                        >
                          <option value="Draft">Draft</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Published">Published</option>
                          <option value="Archived">Archived</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteSeoProject(proj.id).catch((err) => {
                              setThumbToast({
                                type: 'error',
                                message:
                                  err instanceof Error
                                    ? err.message
                                    : 'Failed to delete SEO project.',
                              });
                            });
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 shrink-0 cursor-pointer"
                          aria-label={t.common.delete}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Thumbnail Projects + Saved Keyword Research Grid */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              {/* Thumbnail Projects (thumbnail_projects table) */}
              <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-rose-400" />
                    <h2 className="text-base font-semibold text-white">
                      {t.supabase.thumbnailProjectsTitle}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowThumbForm((v) => !v)}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    {showThumbForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    <span>{showThumbForm ? t.common.cancel : t.supabase.addThumbnailBtn}</span>
                  </button>
                </div>

                {thumbError && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                      <p className="leading-relaxed break-words">{thumbError}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setThumbError(null)}
                      className="text-rose-300/80 hover:text-rose-100 cursor-pointer shrink-0"
                      aria-label={t.common.close}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {thumbSuccess && (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <p className="leading-relaxed break-words">{thumbSuccess}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setThumbSuccess(null)}
                      className="text-emerald-300/80 hover:text-emerald-100 cursor-pointer shrink-0"
                      aria-label={t.common.close}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {showThumbForm && (
                  <form
                    onSubmit={handleManualThumbSubmit}
                    className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={thumbTitle}
                        onChange={(e) => setThumbTitle(e.target.value)}
                        placeholder={lang === 'bn' ? 'প্রজেক্ট শিরোনাম *' : 'Project title *'}
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={thumbText}
                        onChange={(e) => setThumbText(e.target.value)}
                        placeholder={lang === 'bn' ? 'থাম্বনেইল টেক্সট' : 'Overlay text'}
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={thumbPrompt}
                        onChange={(e) => setThumbPrompt(e.target.value)}
                        placeholder={lang === 'bn' ? 'ভিজ্যুয়াল আইডিয়া / প্রম্পট' : 'Visual prompt'}
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <input
                        type="url"
                        value={thumbImageUrl}
                        onChange={(e) => setThumbImageUrl(e.target.value)}
                        placeholder="https://... (Image URL)"
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <select
                          value={thumbRatio}
                          onChange={(e) => setThumbRatio(e.target.value as '16:9' | '9:16')}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                        >
                          <option value="16:9">16:9</option>
                          <option value="9:16">9:16</option>
                        </select>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max="100"
                          value={thumbCtr}
                          onChange={(e) => setThumbCtr(e.target.value)}
                          placeholder="CTR %"
                          className="w-20 rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-xs text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingCloudKey === 'manual_thumb'}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
                      >
                        {savingCloudKey === 'manual_thumb' && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>{t.common.save}</span>
                      </button>
                    </div>
                  </form>
                )}

                {thumbnailProjects.length === 0 ? (
                  <p className="text-xs text-slate-400">{t.common.noDataYet}</p>
                ) : (
                  <ul className="divide-y divide-slate-800/70">
                    {thumbnailProjects.map((tp) => {
                      const safeImg = sanitizeExternalUrl(tp.image_url);
                      const selectValue = normalizeThumbnailProjectStatus(tp.status);
                      return (
                        <li key={tp.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            {safeImg && (
                              <img
                                src={safeImg}
                                alt={tp.title}
                                className="h-10 w-16 rounded object-cover border border-slate-800 shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">
                                {tp.thumbnail_text ? `“${tp.thumbnail_text}”` : tp.title}
                              </p>
                              {tp.prompt && (
                                <p className="mt-0.5 text-xs text-slate-400 line-clamp-1">
                                  {tp.prompt}
                                </p>
                              )}
                              <p className="mt-1 text-xs text-slate-500 font-mono-tabular">
                                {tp.aspect_ratio || '16:9'}
                                {tp.ctr_score != null ? ` · CTR ${tp.ctr_score}%` : ''} ·{' '}
                                <span className="font-sans text-slate-300">
                                  {selectValue}
                                </span>
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              value={selectValue}
                              onChange={(e) => handleThumbStatusChange(tp.id, e.target.value)}
                              className="rounded-md border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
                            >
                              <option value="Draft">Draft</option>
                              <option value="Generated">Generated</option>
                              <option value="Final">Final</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleThumbDelete(tp.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
                              aria-label={t.common.delete}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Saved Keyword Research (keyword_research_project table) */}
              <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Search className="h-4 w-4 text-emerald-400" />
                    <h2 className="text-base font-semibold text-white">
                      {t.supabase.savedKeywordsTitle}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowKwForm((v) => !v)}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    {showKwForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    <span>{showKwForm ? t.common.cancel : t.supabase.addKeywordBtn}</span>
                  </button>
                </div>

                {showKwForm && (
                  <form
                    onSubmit={handleManualKwSubmit}
                    className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={kwMain}
                        onChange={(e) => setKwMain(e.target.value)}
                        placeholder={lang === 'bn' ? 'মূল কিওয়ার্ড *' : 'Primary keyword *'}
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={kwProjectName}
                        onChange={(e) => setKwProjectName(e.target.value)}
                        placeholder={lang === 'bn' ? 'প্রজেক্টের নাম' : 'Project name'}
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <input
                        type="number"
                        min="0"
                        value={kwVolume}
                        onChange={(e) => setKwVolume(e.target.value)}
                        placeholder={lang === 'bn' ? 'সার্চ ভলিউম' : 'Search volume'}
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white font-mono-tabular placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <select
                          value={kwCompetition}
                          onChange={(e) =>
                            setKwCompetition(e.target.value as 'Low' | 'Medium' | 'High')
                          }
                          className="flex-1 rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={kwDifficulty}
                          onChange={(e) => setKwDifficulty(e.target.value)}
                          placeholder="KD"
                          className="w-20 rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-xs text-white font-mono-tabular focus:border-rose-500 focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={kwIntent}
                        onChange={(e) => setKwIntent(e.target.value)}
                        placeholder={lang === 'bn' ? 'সার্চ উদ্দেশ্য (Intent)' : 'Search intent'}
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={kwRelated}
                        onChange={(e) => setKwRelated(e.target.value)}
                        placeholder={
                          lang === 'bn' ? 'সম্পর্কিত কিওয়ার্ড (কমা দিয়ে)' : 'Related keywords (comma-separated)'
                        }
                        className="rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={kwNotes}
                        onChange={(e) => setKwNotes(e.target.value)}
                        placeholder={lang === 'bn' ? 'নোট' : 'Notes'}
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingCloudKey === 'manual_kw'}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        {t.common.save}
                      </button>
                    </div>
                  </form>
                )}

                {keywordProjects.length === 0 ? (
                  <p className="text-xs text-slate-400">{t.common.noDataYet}</p>
                ) : (
                  <ul className="divide-y divide-slate-800/70">
                    {keywordProjects.map((kp) => (
                      <li key={kp.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">{kp.keyword}</p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {kp.project_name || '—'} ·{' '}
                            <span
                              className={
                                kp.competition === 'Low'
                                  ? 'text-emerald-400'
                                  : kp.competition === 'High'
                                    ? 'text-rose-400'
                                    : 'text-amber-400'
                              }
                            >
                              {kp.competition || 'Medium'}
                            </span>
                            {kp.search_volume != null
                              ? ` · Vol ${kp.search_volume.toLocaleString('en-US')}`
                              : ''}
                            {kp.keyword_difficulty != null ? ` · KD ${kp.keyword_difficulty}` : ''}
                            {kp.search_intent ? ` · ${kp.search_intent}` : ''}
                          </p>
                          {kp.notes && (
                            <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">{kp.notes}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={kp.competition || 'Medium'}
                            onChange={(e) => {
                              void onUpdateKeywordProject(kp.id, {
                                competition: e.target.value,
                              }).catch((err) => {
                                setThumbToast({
                                  type: 'error',
                                  message:
                                    err instanceof Error
                                      ? err.message
                                      : 'Failed to update keyword competition.',
                                });
                              });
                            }}
                            className="rounded-md border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200 focus:border-rose-500 focus:outline-none"
                            aria-label="Keyword Competition"
                          >
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteKeywordProject(kp.id).catch((err) => {
                                setThumbToast({
                                  type: 'error',
                                  message:
                                    err instanceof Error
                                      ? err.message
                                      : 'Failed to delete keyword research.',
                                });
                              });
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 shrink-0 cursor-pointer"
                            aria-label={t.common.delete}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {thumbToast && (
        <div
          role={thumbToast.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-xl border px-4 py-3 text-xs shadow-2xl backdrop-blur-md flex items-start gap-2.5 ${
            thumbToast.type === 'error'
              ? 'border-rose-500/50 bg-rose-950/95 text-rose-100'
              : 'border-emerald-500/50 bg-emerald-950/95 text-emerald-100'
          }`}
        >
          {thumbToast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <p className="leading-relaxed break-words flex-1">{thumbToast.message}</p>
          <button
            type="button"
            onClick={() => setThumbToast(null)}
            className="text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label={t.common.close}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
