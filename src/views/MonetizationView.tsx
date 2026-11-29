import React, {useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {Channel, Language, MonetizationStrategy, NavSection} from '../types';
import {translations} from '../i18n';
import {api} from '../lib/api';

interface MonetizationViewProps {
  lang: Language;
  channel: Channel;
  strategy?: MonetizationStrategy;
  onSaveStrategy: (strategy: MonetizationStrategy) => Promise<void> | void;
  onNavigate: (section: NavSection) => void;
}

function ProgressRow({
  label,
  current,
  target,
  unit = '',
  barClass,
  reachedLabel,
  remainingLabel,
}: {
  label: string;
  current: number;
  target: number;
  unit?: string;
  barClass: string;
  reachedLabel: string;
  remainingLabel: string;
}) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  const rem = Math.max(0, target - current);
  const done = current >= target;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-slate-200">{label}</span>
        <span className="font-mono-tabular text-xs text-slate-300">
          {current.toLocaleString('en-US')}
          {unit} / {target.toLocaleString('en-US')}
          {unit} ({pct}%)
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
        <div className={`h-full rounded-full transition-all ${barClass}`} style={{width: `${pct}%`}} />
      </div>
      <p className={`text-xs font-mono-tabular ${done ? 'text-emerald-400' : 'text-slate-400'}`}>
        {done
          ? `✓ ${reachedLabel}`
          : `${rem.toLocaleString('en-US')}${unit} ${remainingLabel}`}
      </p>
    </div>
  );
}

export const MonetizationView: React.FC<MonetizationViewProps> = ({
  lang,
  channel,
  strategy,
  onSaveStrategy,
  onNavigate,
}) => {
  const t = translations[lang];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {stats} = channel;

  const handleGenerateStrategy = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.generateMonetizationStrategy({
        channel,
        uiLanguage: lang,
      });
      await onSaveStrategy({
        ...res.strategy,
        channelId: channel.id,
        generatedAt: new Date().toISOString(),
        isSample: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate monetization strategy.');
    } finally {
      setLoading(false);
    }
  };

  const rules =
    lang === 'bn'
      ? [
          {
            title: '১. বৈধ পাবলিক ওয়াচ আওয়ার (৩৬৫ দিনের রোলিং হিসাব)',
            body: 'শুধুমাত্র পাবলিক লং ভিডিওর ওয়াচ আওয়ার এই ৪,০০০ ঘণ্টার হিসেবে যুক্ত হয়। প্রাইভেট, আনলিস্টেড, ডিলিট করা বা শর্টস ফিডের ভিউ এখানে গণনা হয় না।',
          },
          {
            title: '২. শর্টস ভিউ বিকল্প পথ (৯০ দিন)',
            body: 'আপনি যদি মূলত শর্টস বানান, তবে গত ৯০ দিনে ৩০ লক্ষ (ধাপ ১) অথবা ১ কোটি (ধাপ ২) পাবলিক শর্টস ভিউ পূরণ করলেই ওয়াচ আওয়ার ছাড়াও মনিটাইজেশন সম্ভব।',
          },
          {
            title: '৩. কমিউনিটি গাইডলাইন ও ২-স্টেপ ভেরিফিকেশন',
            body: 'চ্যানেলে কোনো সক্রিয় Community Guidelines Strike থাকা যাবে না এবং Google অ্যাকাউন্টে ২-স্টেপ ভেরিফিকেশন চালু থাকতে হবে।',
          },
          {
            title: '৪. আসল ও মৌলিক কনটেন্ট (Reused Content এড়িয়ে চলুন)',
            body: 'অন্যের ভিডিও কপি না করে নিজের ভয়েস, ফেস বা নিজস্ব ব্যাখ্যা যোগ করুন যাতে প্রথমবার আবেদনেই YPP অনুমোদন মেলে।',
          },
        ]
      : [
          {
            title: '1. Valid Public Watch Hours (Rolling 365-Day Window)',
            body: 'Only public long-form videos count toward the 4,000-hour threshold. Private, unlisted, deleted videos, and Shorts feed views do not count toward watch hours.',
          },
          {
            title: '2. Eligible Shorts Views Path (Rolling 90-Day Window)',
            body: 'Creators focused on Shorts can qualify via 3M public Shorts views (Tier 1) or 10M public Shorts views (Tier 2) in the last 90 days instead of watch hours.',
          },
          {
            title: '3. Account Standing & 2-Step Verification',
            body: 'Your channel must have zero active Community Guidelines strikes, 2-Step Verification enabled on Google, and an active AdSense for YouTube account.',
          },
          {
            title: '4. Original Content Policy',
            body: 'Avoid re-uploading unedited clips. Add original commentary, filming, or educational value so your channel passes YPP human review on the first try.',
          },
        ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.monetization.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.monetization.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('channels')}
          className="rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          {t.common.updateStats}
        </button>
      </div>

      {/* Two YPP Tiers */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Tier 1: Early Access */}
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">{t.monetization.tier1Title}</h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">{t.monetization.tier1Desc}</p>
          </div>
          <div className="space-y-5 pt-2">
            <ProgressRow
              label={t.monetization.subscribersReq}
              current={stats.subscribers}
              target={500}
              barClass="bg-rose-500"
              reachedLabel={t.monetization.reached}
              remainingLabel={t.monetization.remaining}
            />
            <ProgressRow
              label={t.monetization.uploadsReq}
              current={stats.uploads90d}
              target={3}
              barClass="bg-sky-500"
              reachedLabel={t.monetization.reached}
              remainingLabel={t.monetization.remaining}
            />
            <ProgressRow
              label={t.monetization.watchHoursReq}
              current={stats.watchHours365d}
              target={3000}
              unit="h"
              barClass="bg-emerald-500"
              reachedLabel={t.monetization.reached}
              remainingLabel={t.monetization.remaining}
            />
            <ProgressRow
              label={t.monetization.shortsReq}
              current={stats.shortsViews90d}
              target={3_000_000}
              barClass="bg-amber-500"
              reachedLabel={t.monetization.reached}
              remainingLabel={t.monetization.remaining}
            />
          </div>
        </div>

        {/* Tier 2: Full Ad Revenue */}
        <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">{t.monetization.tier2Title}</h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">{t.monetization.tier2Desc}</p>
          </div>
          <div className="space-y-5 pt-2">
            <ProgressRow
              label={t.monetization.subscribersReq}
              current={stats.subscribers}
              target={1000}
              barClass="bg-rose-500"
              reachedLabel={t.monetization.reached}
              remainingLabel={t.monetization.remaining}
            />
            <ProgressRow
              label={t.monetization.watchHoursReq}
              current={stats.watchHours365d}
              target={4000}
              unit="h"
              barClass="bg-emerald-500"
              reachedLabel={t.monetization.reached}
              remainingLabel={t.monetization.remaining}
            />
            <ProgressRow
              label={t.monetization.shortsReq}
              current={stats.shortsViews90d}
              target={10_000_000}
              barClass="bg-amber-500"
              reachedLabel={t.monetization.reached}
              remainingLabel={t.monetization.remaining}
            />
          </div>
        </div>
      </div>

      {/* Personalized AI Monetization Strategy */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4.5 w-4.5 text-rose-400" />
              <h2 className="text-base font-semibold text-white">{t.monetization.strategyTitle}</h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {channel.name} ·{' '}
              {channel.dataSource === 'demo' ? t.common.demoData : t.common.manualData}
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerateStrategy}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{loading ? t.common.generating : t.monetization.generateStrategyBtn}</span>
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {strategy ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span>
                {t.monetization.recommendedPath}:{' '}
                <strong className="text-white">
                  {t.monetization.paths[strategy.recommendedPath]}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t.monetization.estimatedTimeline}:{' '}
                <strong className="font-mono-tabular text-emerald-400">
                  ~{strategy.estimatedMonthsToYpp} {lang === 'bn' ? 'মাস' : 'months'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className={strategy.isSample ? 'text-amber-400' : 'text-emerald-400'}>
                {strategy.isSample ? t.common.samplePreviewTag : t.common.liveAiTag}
              </span>
            </div>

            <p className="text-sm text-slate-200 leading-relaxed">{strategy.summary}</p>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 pt-2">
              <div className="lg:col-span-2 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  {t.monetization.weeklyActionPlan}
                </h3>
                <div className="divide-y divide-slate-800/70 border-t border-slate-800/80">
                  {strategy.weeklyPlan.map((plan, idx) => (
                    <div key={idx} className="py-3.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-white">{plan.step}</p>
                        <span className="text-xs font-mono-tabular text-rose-400">
                          {plan.target}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{plan.whyItWorks}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-emerald-400">
                  {t.monetization.quickWins}
                </h3>
                <ul className="space-y-2.5 border-t border-slate-800/80 pt-3">
                  {strategy.quickWins.map((win, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{win}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-400">
            {lang === 'bn'
              ? 'উপরের বাটনে ক্লিক করে আপনার চ্যানেলের বর্তমান সাবস্ক্রাইবার ও ওয়াচ আওয়ারের ওপর ভিত্তি করে পার্সোনাল স্ট্র্যাটেজি তৈরি করুন।'
              : 'Click the button above to generate a personalized monetization roadmap based on this channel’s metrics.'}
          </p>
        )}
      </div>

      {/* Beginner Requirements Guide */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111827] p-6">
        <div className="flex items-center gap-2 pb-4 border-b border-slate-800/80">
          <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
          <h2 className="text-base font-semibold text-white">{t.monetization.requirementsTitle}</h2>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 pt-5">
          {rules.map((r, i) => (
            <div key={i} className="space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-100">{r.title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{r.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
