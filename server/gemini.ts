import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';
import type {
  AiAutoScheduleResponse,
  AiScheduledTaskSuggestion,
  AutoSchedulePreferences,
  CalendarItem,
  Channel,
  GeneratedScript,
  GrowthCoachReport,
  Language,
  MonetizationStrategy,
  PreferredTimeWindow,
  SeoResult,
  TaskCadence,
  TaskCategory,
  TaskSourceTag,
} from '../src/types.ts';

const MODEL_NAME = 'gemini-4-hydrogen';
const AI_CALL_TIMEOUT_MS = 90_000;

interface TaggedAiError extends Error {
  status?: number;
  code?: string;
}

function createTaggedError(message: string, status: number, code: string): TaggedAiError {
  const err = new Error(message) as TaggedAiError;
  err.status = status;
  err.code = code;
  return err;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw createTaggedError(
      'GEMINI_API_KEY is not configured on the server.',
      503,
      'MISSING_API_KEY',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function langInstruction(lang: Language | string): string {
  if (lang === 'en' || lang === 'English') {
    return 'Write all generated content in clear, beginner-friendly English.';
  }
  if (lang === 'Banglish') {
    return 'Write titles, hooks, and descriptions in natural conversational Banglish (Bengali + English mix popular with Bangladeshi & West Bengal YouTube viewers), while keeping labels easy to read.';
  }
  return 'Write all generated content in natural, beginner-friendly Bengali (বাংলা), using standard YouTube creator terms clearly.';
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            createTaggedError(
              `AI generation timed out after ${Math.round(timeoutMs / 1000)} seconds. Please try again.`,
              504,
              'AI_TIMEOUT',
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseJsonStrict<T>(rawText: string, finishReason?: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw createTaggedError(
      'The AI model returned an empty response. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch (parseErr) {
    const detail = parseErr instanceof Error ? parseErr.message : 'Invalid JSON syntax';
    const truncatedHint =
      finishReason === 'MAX_TOKENS' ? ' Response was truncated at token limit.' : '';
    throw createTaggedError(
      `The AI model returned an invalid JSON response (${detail}).${truncatedHint} Please try again.`,
      502,
      'INVALID_AI_RESPONSE',
    );
  }
}

async function callJsonModel<T>(params: {
  systemInstruction: string;
  prompt: string;
  responseSchema: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<T> {
  const ai = getAiClient();
  let lastError: unknown;
  const timeoutMs = params.timeoutMs ?? AI_CALL_TIMEOUT_MS;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: params.prompt,
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        }),
        timeoutMs,
      );
      const finishReason = response.candidates?.[0]?.finishReason;
      const rawText = (response.text ?? '').trim();
      return parseJsonStrict<T>(rawText, finishReason);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const code = (err as TaggedAiError)?.code;
      const isTransient =
        code !== 'MISSING_API_KEY' &&
        code !== 'AI_TIMEOUT' &&
        (code === 'INVALID_AI_RESPONSE' ||
          msg.includes('503') ||
          msg.includes('500') ||
          msg.includes('UNAVAILABLE'));
      if (!isTransient || attempt === 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  throw lastError;
}

export async function generateSeoPack(input: {
  channel: Channel;
  topic: string;
  channelNiche?: string;
  audience: string;
  format: 'long' | 'short';
  outputLanguage: string;
  draftTitle?: string;
}): Promise<Omit<SeoResult, 'id' | 'channelId' | 'createdAt'>> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      seoScore: {type: Type.INTEGER, description: 'SEO readiness score between 55 and 98'},
      titles: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: {type: Type.STRING},
            reason: {type: Type.STRING},
          },
          required: ['text', 'reason'],
        },
      },
      description: {type: Type.STRING},
      tags: {type: Type.ARRAY, items: {type: Type.STRING}},
      hashtags: {type: Type.ARRAY, items: {type: Type.STRING}},
      keywords: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            keyword: {type: Type.STRING},
            intent: {type: Type.STRING},
            competition: {type: Type.STRING, description: 'Low, Medium, or High'},
            tip: {type: Type.STRING},
          },
          required: ['keyword', 'intent', 'competition', 'tip'],
        },
      },
      thumbnailTexts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            overlay: {type: Type.STRING},
            visualIdea: {type: Type.STRING},
          },
          required: ['overlay', 'visualIdea'],
        },
      },
      checklist: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: {type: Type.STRING},
            label: {type: Type.STRING},
            passed: {type: Type.BOOLEAN},
            tip: {type: Type.STRING},
          },
          required: ['id', 'label', 'passed', 'tip'],
        },
      },
    },
    required: [
      'seoScore',
      'titles',
      'description',
      'tags',
      'hashtags',
      'keywords',
      'thumbnailTexts',
      'checklist',
    ],
  };

  const effectiveNiche = input.channelNiche?.trim() || input.channel.niche?.trim() || '';
  const cleanChannelName = input.channel.name?.trim() || 'Creator Channel';
  const cleanAudience = input.audience?.trim() || '';
  const recentVideosContext = (Array.isArray(input.channel.recentVideos)
    ? input.channel.recentVideos
    : []
  )
    .slice(0, 6)
    .map((v) => {
      const tagStr = Array.isArray(v.tags) && v.tags.length > 0 ? ` [tags: ${v.tags.slice(0, 6).join(', ')}]` : '';
      return `- ${v.title}${tagStr}`;
    })
    .join('\n');

  const result = await callJsonModel<{
    seoScore: number;
    titles: {text: string; reason: string}[];
    description: string;
    tags: string[];
    hashtags: string[];
    keywords: {keyword: string; intent: string; competition: string; tip: string}[];
    thumbnailTexts: {overlay: string; visualIdea: string}[];
    checklist: {id: string; label: string; passed: boolean; tip: string}[];
  }>({
    systemInstruction: `You are an expert YouTube SEO strategist helping creators grow organically. ${langInstruction(input.outputLanguage)} Strictly tailor every title, description, tag, hashtag, keyword, thumbnail idea, and checklist item to the exact Video Topic, Channel Niche, Target Audience, Video Language, and Video Format provided by the user. If recent channel uploads and tags are provided, align the tone and keyword style naturally with the channel's existing catalog without copying unrelated topics. Keep titles under 68 characters when possible, make thumbnail overlays punchy (2-4 words), provide exactly 5 SEO-friendly titles, a detailed structured description (with hook, bullet summary, chapters template, and CTA), 12 relevant tags, 5 hashtags, 6 keyword rows, 4 thumbnail text ideas, and 6 practical SEO checklist items.`,
    prompt: `Channel Name: ${cleanChannelName}
Channel Niche: ${effectiveNiche || 'Not specified — infer strictly from the Video Topic below'}
Video Format: ${input.format === 'short' ? 'YouTube Shorts (vertical under 60s)' : 'Long-form YouTube Video'}
Video Language: ${input.outputLanguage}
Video Topic: ${input.topic}
Target Audience: ${cleanAudience || (effectiveNiche ? `Viewers interested in ${effectiveNiche}` : `Viewers interested in ${input.topic}`)}
Optional Current Draft Title: ${input.draftTitle || 'None provided'}${recentVideosContext ? `\nRecent Channel Uploads & Tags (for channel style/keyword context):\n${recentVideosContext}` : ''}

Generate a complete YouTube SEO package with 5 SEO-friendly titles, a detailed optimized description, relevant tags, hashtags, keyword research rows, thumbnail text ideas, an honest SEO score, and a complete optimization checklist strictly focused on "${input.topic}".`,
    responseSchema: schema,
  });

  if (
    !result ||
    !Array.isArray(result.titles) ||
    result.titles.length === 0 ||
    typeof result.description !== 'string' ||
    !result.description.trim()
  ) {
    throw createTaggedError(
      'The AI model returned an incomplete SEO response without titles or description. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }

  return {
    topic: input.topic,
    channelNiche: effectiveNiche || undefined,
    audience: cleanAudience || undefined,
    format: input.format,
    outputLanguage: input.outputLanguage,
    seoScore: Math.max(40, Math.min(100, Math.round(Number(result.seoScore) || 75))),
    titles: result.titles.slice(0, 5),
    description: result.description.trim(),
    tags: Array.isArray(result.tags) ? result.tags.slice(0, 15) : [],
    hashtags: Array.isArray(result.hashtags)
      ? result.hashtags.slice(0, 6).map((h) => (h.startsWith('#') ? h : `#${h}`))
      : [],
    keywords: Array.isArray(result.keywords)
      ? result.keywords.slice(0, 8).map((k) => ({
          keyword: k.keyword,
          intent: k.intent,
          competition:
            k.competition === 'Low' || k.competition === 'High' ? k.competition : 'Medium',
          tip: k.tip,
        }))
      : [],
    thumbnailTexts: Array.isArray(result.thumbnailTexts) ? result.thumbnailTexts.slice(0, 5) : [],
    checklist: Array.isArray(result.checklist) ? result.checklist.slice(0, 8) : [],
  };
}

export async function generateContentCalendar(input: {
  channel: Channel;
  niche?: string;
  goal: string;
  uiLanguage: Language;
}): Promise<Omit<CalendarItem, 'id' | 'channelId'>[]> {
  // Concise schema per item so all 30 days fit comfortably within token & latency budgets
  const schema = {
    type: Type.OBJECT,
    properties: {
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            day: {type: Type.INTEGER, description: 'Day number from 1 to 30'},
            title: {type: Type.STRING, description: 'Concise video title (max 65 chars)'},
            content_type: {
              type: Type.STRING,
              enum: ['Shorts', 'Long-form'],
              description: 'Must be either Shorts or Long-form',
            },
            hook: {type: Type.STRING, description: 'Short 1-sentence opening hook (max 90 chars)'},
            notes: {
              type: Type.STRING,
              description: 'Brief topic angle and CTA note (max 100 chars)',
            },
          },
          required: ['day', 'title', 'content_type', 'hook', 'notes'],
        },
      },
    },
    required: ['items'],
  };

  const effectiveNiche = input.niche?.trim() || input.channel.niche?.trim() || 'General YouTube';
  const cleanChannelName = input.channel.name?.trim() || 'Creator Channel';
  const defaultCta =
    input.uiLanguage === 'en'
      ? 'Like, comment your question, and subscribe for the next video!'
      : 'ভিডিওটি ভালো লাগলে লাইক দিন, কমেন্টে আপনার প্রশ্ন জানান এবং চ্যানেলটি সাবস্ক্রাইব করুন!';

  const result = await callJsonModel<{
    items: {
      day: number;
      title: string;
      content_type: 'Shorts' | 'Long-form' | string;
      hook: string;
      notes: string;
    }[];
  }>({
    systemInstruction: `You are a YouTube content strategist designing a high-retention 30-day upload calendar. ${langInstruction(input.uiLanguage)} Produce exactly 30 items (day 1 through day 30): use "Long-form" on days 4, 11, 18, 25 and "Shorts" on all other days. Keep every field very concise (title <= 60 chars, hook <= 85 chars, notes <= 95 chars) so the entire 30-day JSON stays compact, fast, and complete.`,
    prompt: `Channel Name: ${cleanChannelName}
Selected Content Niche: ${effectiveNiche}
Channel Description: ${input.channel.description?.trim() || 'Not specified'}
Current Subscribers: ${input.channel.stats.subscribers}
Creator Goal for next 30 days: ${input.goal || 'Increase consistent views and subscribers'}

Generate a concise 30-day YouTube content calendar tailored strictly to "${effectiveNiche}". For each day, include day, title, content_type ("Shorts" or "Long-form"), hook, and notes (brief topic angle + CTA).`,
    responseSchema: schema,
  });

  if (!result || !Array.isArray(result.items) || result.items.length === 0) {
    throw createTaggedError(
      'The AI model returned an empty 30-day calendar. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }

  const baseDate = new Date();
  return result.items.slice(0, 30).map((item, idx) => {
    const d = new Date(baseDate.getTime() + idx * 86400000);
    const dateLabel = d.toLocaleDateString(input.uiLanguage === 'bn' ? 'bn-BD' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
    const rawType = String(item.content_type || '').toLowerCase();
    const isLong = rawType.includes('long');
    const cleanTitle = (item.title || '').trim() || `Day ${idx + 1} Video`;
    const cleanNotes = (item.notes || '').trim();
    const cleanHook = (item.hook || '').trim() || cleanTitle;
    return {
      day: Number(item.day) || idx + 1,
      dateLabel,
      format: isLong ? 'long' : 'short',
      title: cleanTitle,
      topic: cleanNotes || cleanTitle,
      hook: cleanHook,
      cta: defaultCta,
      targetKeyword: effectiveNiche,
      status: 'planned',
    };
  });
}

export async function generateVideoScript(input: {
  channel: Channel;
  topic: string;
  format: 'short' | 'long';
  tone: string;
  uiLanguage: Language;
}): Promise<GeneratedScript> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      title: {type: Type.STRING},
      estimatedDuration: {type: Type.STRING},
      hooks: {type: Type.ARRAY, items: {type: Type.STRING}},
      sections: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            heading: {type: Type.STRING},
            timestamp: {type: Type.STRING},
            spokenText: {type: Type.STRING},
            visualCue: {type: Type.STRING},
          },
          required: ['heading', 'timestamp', 'spokenText', 'visualCue'],
        },
      },
      ctas: {type: Type.ARRAY, items: {type: Type.STRING}},
    },
    required: ['title', 'estimatedDuration', 'hooks', 'sections', 'ctas'],
  };

  const result = await callJsonModel<Omit<GeneratedScript, 'format'>>({
    systemInstruction: `You are a YouTube scriptwriter who writes natural, conversational spoken scripts that keep retention high. ${langInstruction(input.uiLanguage)} Provide 3 strong opening hook options (first 3-5 seconds), 4-6 concise structured script sections with timestamps and visual cues, and 3 natural calls to action.`,
    prompt: `Channel: ${input.channel.name?.trim() || 'Creator Channel'} (Niche: ${input.channel.niche?.trim() || 'General'})
Video Format: ${input.format === 'short' ? 'YouTube Shorts (45-58 seconds)' : 'Long-form Video (6-10 minutes)'}
Topic: ${input.topic}
Tone: ${input.tone || 'Friendly, helpful, energetic'}

Write a ready-to-record script.`,
    responseSchema: schema,
  });

  if (!result || typeof result.title !== 'string' || !Array.isArray(result.sections)) {
    throw createTaggedError(
      'The AI model returned an incomplete script response. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }

  return {
    title: result.title.trim() || input.topic,
    estimatedDuration: result.estimatedDuration || (input.format === 'short' ? '50s' : '8 min'),
    hooks: Array.isArray(result.hooks) ? result.hooks.slice(0, 4) : [],
    sections: result.sections.slice(0, 8),
    ctas: Array.isArray(result.ctas) ? result.ctas.slice(0, 4) : [],
    format: input.format,
  };
}

export async function generateMonetizationStrategy(input: {
  channel: Channel;
  uiLanguage: Language;
}): Promise<Omit<MonetizationStrategy, 'channelId' | 'generatedAt'>> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      summary: {type: Type.STRING},
      recommendedPath: {
        type: Type.STRING,
        enum: ['watch_hours', 'shorts_views', 'hybrid'],
        description: 'watch_hours, shorts_views, or hybrid',
      },
      estimatedMonthsToYpp: {type: Type.INTEGER},
      weeklyPlan: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            step: {type: Type.STRING},
            target: {type: Type.STRING},
            whyItWorks: {type: Type.STRING},
          },
          required: ['step', 'target', 'whyItWorks'],
        },
      },
      quickWins: {type: Type.ARRAY, items: {type: Type.STRING}},
    },
    required: ['summary', 'recommendedPath', 'estimatedMonthsToYpp', 'weeklyPlan', 'quickWins'],
  };

  const {stats} = input.channel;
  const result = await callJsonModel<{
    summary: string;
    recommendedPath: string;
    estimatedMonthsToYpp: number;
    weeklyPlan: {step: string; target: string; whyItWorks: string}[];
    quickWins: string[];
  }>({
    systemInstruction: `You are a YouTube Partner Program (YPP) monetization advisor for growing creators. ${langInstruction(input.uiLanguage)} Be realistic, encouraging, and mathematically grounded in the channel's exact numbers. Provide 4 weekly plan steps and 4 practical quick wins.`,
    prompt: `Channel: ${input.channel.name?.trim() || 'Creator Channel'} (${input.channel.niche?.trim() || 'General'})
Data Source: ${input.channel.dataSource === 'connected' ? 'Connected channel figures' : 'Creator-entered figures'}
Current Subscribers: ${stats.subscribers} (Target: 500 early access / 1,000 full YPP)
Public Watch Hours (365d): ${stats.watchHours365d} (Target: 3,000 / 4,000)
Eligible Shorts Views (90d): ${stats.shortsViews90d} (Target: 3,000,000 / 10,000,000)
Uploads in last 90d: ${stats.uploads90d}
Average CTR: ${stats.avgCtr}%
Average View Duration: ${stats.avgViewDuration}

Build a personalized growth strategy to reach YouTube monetization cleanly and organically.`,
    responseSchema: schema,
  });

  if (!result || typeof result.summary !== 'string' || !Array.isArray(result.weeklyPlan)) {
    throw createTaggedError(
      'The AI model returned an incomplete monetization strategy. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }

  const pathVal =
    result.recommendedPath === 'watch_hours' || result.recommendedPath === 'shorts_views'
      ? result.recommendedPath
      : 'hybrid';

  return {
    summary: result.summary,
    recommendedPath: pathVal,
    estimatedMonthsToYpp: Math.max(1, Math.min(36, Math.round(Number(result.estimatedMonthsToYpp) || 6))),
    weeklyPlan: result.weeklyPlan.slice(0, 5),
    quickWins: Array.isArray(result.quickWins) ? result.quickWins.slice(0, 5) : [],
  };
}

export async function generateGrowthCoachReport(input: {
  channel: Channel;
  focusQuestion?: string;
  uiLanguage: Language;
}): Promise<Omit<GrowthCoachReport, 'channelId' | 'generatedAt'>> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      headline: {type: Type.STRING},
      dataContextNote: {type: Type.STRING},
      nextBestActions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: {type: Type.STRING},
            impact: {type: Type.STRING, enum: ['High', 'Medium']},
            effort: {type: Type.STRING, enum: ['Quick', 'Moderate']},
            steps: {type: Type.ARRAY, items: {type: Type.STRING}},
          },
          required: ['title', 'impact', 'effort', 'steps'],
        },
      },
      contentGaps: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            topic: {type: Type.STRING},
            format: {type: Type.STRING, enum: ['short', 'long']},
            opportunityReason: {type: Type.STRING},
          },
          required: ['topic', 'format', 'opportunityReason'],
        },
      },
      improvements: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            area: {type: Type.STRING},
            currentIssue: {type: Type.STRING},
            fix: {type: Type.STRING},
          },
          required: ['area', 'currentIssue', 'fix'],
        },
      },
      beginnerRoadmap: {type: Type.ARRAY, items: {type: Type.STRING}},
    },
    required: [
      'headline',
      'dataContextNote',
      'nextBestActions',
      'contentGaps',
      'improvements',
      'beginnerRoadmap',
    ],
  };

  const recentSummary = (Array.isArray(input.channel.recentVideos) ? input.channel.recentVideos : [])
    .slice(0, 5)
    .map((v) => `${v.title} (${v.type}, ${v.views} views, ${v.ctr}% CTR, AVD ${v.avgViewDuration})`)
    .join('; ');

  const result = await callJsonModel<{
    headline: string;
    dataContextNote: string;
    nextBestActions: {title: string; impact: string; effort: string; steps: string[]}[];
    contentGaps: {topic: string; format: string; opportunityReason: string}[];
    improvements: {area: string; currentIssue: string; fix: string}[];
    beginnerRoadmap: string[];
  }>({
    systemInstruction: `You are a supportive, practical YouTube Growth Coach for beginners. ${langInstruction(input.uiLanguage)} Always state clearly in dataContextNote that the analysis is based on the creator's provided channel data. Never invent unseen YouTube analytics. Give 3 nextBestActions, 4 contentGaps, 3 improvements, and 5 beginnerRoadmap steps.`,
    prompt: `Channel: ${input.channel.name?.trim() || 'Creator Channel'} (${input.channel.handle || ''})
Niche: ${input.channel.niche?.trim() || 'General'}
Data Source: ${input.channel.dataSource}
Stats: ${input.channel.stats.subscribers} subscribers, ${input.channel.stats.watchHours365d} watch hours (365d), ${input.channel.stats.shortsViews90d} Shorts views (90d), avg CTR ${input.channel.stats.avgCtr}%, avg view duration ${input.channel.stats.avgViewDuration}.
Recent Videos: ${recentSummary || 'No videos logged yet'}
Creator Question / Focus: ${input.focusQuestion || 'General growth review and next best steps'}

Provide a structured, beginner-friendly coaching audit.`,
    responseSchema: schema,
  });

  if (!result || typeof result.headline !== 'string' || !Array.isArray(result.nextBestActions)) {
    throw createTaggedError(
      'The AI model returned an incomplete growth audit. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }

  return {
    headline: result.headline,
    dataContextNote: result.dataContextNote || '',
    nextBestActions: result.nextBestActions.slice(0, 4).map((a) => ({
      title: a.title,
      impact: a.impact === 'High' ? 'High' : 'Medium',
      effort: a.effort === 'Quick' ? 'Quick' : 'Moderate',
      steps: Array.isArray(a.steps) ? a.steps.slice(0, 4) : [],
    })),
    contentGaps: Array.isArray(result.contentGaps)
      ? result.contentGaps.slice(0, 5).map((g) => ({
          topic: g.topic,
          format: g.format === 'long' ? 'long' : 'short',
          opportunityReason: g.opportunityReason,
        }))
      : [],
    improvements: Array.isArray(result.improvements) ? result.improvements.slice(0, 4) : [],
    beginnerRoadmap: Array.isArray(result.beginnerRoadmap) ? result.beginnerRoadmap.slice(0, 6) : [],
  };
}

export async function askGrowthCoach(input: {
  channel: Channel;
  question: string;
  history: {role: 'user' | 'coach'; text: string}[];
  uiLanguage: Language;
}): Promise<string> {
  const schema = {
    type: Type.OBJECT,
    properties: {
      reply: {
        type: Type.STRING,
        description: 'Concise, structured coaching answer in the requested language.',
      },
    },
    required: ['reply'],
  };

  const recentHistory = input.history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Creator' : 'Coach'}: ${m.text}`)
    .join('\n');

  const result = await callJsonModel<{reply: string}>({
    systemInstruction: `You are a friendly, practical YouTube Growth Coach assisting the channel "${input.channel.name?.trim() || 'Creator Channel'}" in the "${input.channel.niche?.trim() || 'General YouTube'}" niche (${input.channel.stats.subscribers} subscribers, ${input.channel.stats.watchHours365d} public watch hours, data source: ${input.channel.dataSource}). ${langInstruction(input.uiLanguage)} Keep answers concise, structured with clear step numbers or short paragraphs, beginner-friendly, and honest about what data is available.`,
    prompt: `${recentHistory ? `Recent conversation:\n${recentHistory}\n\n` : ''}Creator asks: ${input.question}`,
    responseSchema: schema,
  });

  const text = (result?.reply ?? '').trim();
  if (!text) {
    throw createTaggedError(
      'The AI Growth Coach returned an empty response. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }
  return text;
}

const WEEKDAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIME_WINDOW_BOUNDS: Record<PreferredTimeWindow, {startMin: number; endMin: number; defaultTime: string; label: string}> = {
  morning: {startMin: 7 * 60, endMin: 11 * 60 + 30, defaultTime: '09:30', label: '07:00 - 11:30'},
  afternoon: {startMin: 12 * 60, endMin: 16 * 60 + 30, defaultTime: '14:30', label: '12:00 - 16:30'},
  evening: {startMin: 17 * 60 + 30, endMin: 21 * 60 + 30, defaultTime: '19:00', label: '17:30 - 21:30'},
  night: {startMin: 21 * 60 + 30, endMin: 23 * 60 + 30, defaultTime: '22:00', label: '21:30 - 23:30'},
  flexible: {startMin: 9 * 60, endMin: 21 * 60 + 30, defaultTime: '19:00', label: '09:00 - 21:30'},
};

function parseHhMmToMinutes(hhmm: string | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function minutesToHhMm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function clampTimeToWindow(hhmm: string | undefined, windowKey: PreferredTimeWindow): string {
  const bounds = TIME_WINDOW_BOUNDS[windowKey] ?? TIME_WINDOW_BOUNDS.evening;
  const mins = parseHhMmToMinutes(hhmm);
  if (mins === null) return bounds.defaultTime;
  if (mins < bounds.startMin || mins > bounds.endMin) {
    return bounds.defaultTime;
  }
  return minutesToHhMm(mins);
}

function computeReminderTime(dueTime: string, candidate?: string): string {
  const dueMins = parseHhMmToMinutes(dueTime) ?? 19 * 60;
  const candMins = parseHhMmToMinutes(candidate);
  if (candMins !== null && candMins < dueMins && dueMins - candMins <= 180) {
    return minutesToHhMm(candMins);
  }
  return minutesToHhMm(Math.max(6 * 60, dueMins - 60));
}

function buildAllowedScheduleDates(
  startDate: string,
  horizonDays: number,
  activeDays: number[],
): {date: string; weekdayName: string; weekdayIndex: number}[] {
  const safeActive = activeDays.length > 0 ? new Set(activeDays) : new Set([0, 1, 2, 3, 4, 5, 6]);
  const [y, m, d] = startDate.split('-').map(Number);
  const baseUtc =
    Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)
      ? Date.UTC(y, m - 1, d)
      : Date.now();

  const dates: {date: string; weekdayName: string; weekdayIndex: number}[] = [];
  for (let offset = 0; offset < horizonDays; offset++) {
    const dt = new Date(baseUtc + offset * 86_400_000);
    const weekdayIndex = dt.getUTCDay();
    if (!safeActive.has(weekdayIndex)) continue;
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    dates.push({
      date: `${yyyy}-${mm}-${dd}`,
      weekdayName: WEEKDAY_NAMES_EN[weekdayIndex],
      weekdayIndex,
    });
  }

  // Fallback if activeDays yielded 0 dates in range
  if (dates.length === 0) {
    const dt = new Date(baseUtc);
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    dates.push({
      date: `${yyyy}-${mm}-${dd}`,
      weekdayName: WEEKDAY_NAMES_EN[dt.getUTCDay()],
      weekdayIndex: dt.getUTCDay(),
    });
  }
  return dates;
}

export async function generateSmartAutoSchedule(input: {
  channel: Channel;
  calendarPlans: {
    title: string;
    format: string;
    topic?: string;
    hook?: string;
    status?: string;
    scheduledDate?: string;
  }[];
  videoIdeas: {
    title: string;
    format?: string;
    priority?: string;
    hook?: string;
  }[];
  existingTaskTitles: string[];
  preferences: AutoSchedulePreferences;
  startDate: string;
  timezoneOffsetMinutes?: number;
  uiLanguage: Language;
}): Promise<AiAutoScheduleResponse> {
  const lookbackMonths = input.preferences.lookbackMonths === 1 ? 1 : input.preferences.lookbackMonths === 2 ? 2 : 3;
  const maxTasksPerDay = Math.max(1, Math.min(4, Math.round(input.preferences.maxTasksPerDay || 2)));
  const horizonDays = Math.max(5, Math.min(14, Math.round(input.preferences.horizonDays || 7)));
  const timeWindow: PreferredTimeWindow =
    input.preferences.timeWindow in TIME_WINDOW_BOUNDS
      ? input.preferences.timeWindow
      : 'evening';
  const tzOffsetMs = (Number.isFinite(input.timezoneOffsetMinutes) ? input.timezoneOffsetMinutes! : 0) * 60_000;

  const allowedDates = buildAllowedScheduleDates(
    input.startDate,
    horizonDays,
    input.preferences.activeDays,
  );
  const allowedDateSet = new Set(allowedDates.map((d) => d.date));

  // Analyze last 1-3 months of channel videos (day-of-week, publish hour, views & engagement)
  const cutoffMs = Date.now() - lookbackMonths * 31 * 86_400_000;
  const allVideos = Array.isArray(input.channel.recentVideos) ? input.channel.recentVideos : [];
  const inWindowVideos = allVideos.filter((v) => {
    const rawTs = v.publishedAtIso || v.publishedAt;
    const ms = rawTs ? Date.parse(rawTs) : NaN;
    return !Number.isNaN(ms) && ms >= cutoffMs;
  });
  const videosToAnalyze = inWindowVideos.length > 0 ? inWindowVideos : allVideos;

  const weekdayBuckets = new Map<number, {views: number; likes: number; count: number}>();
  const hourBuckets = new Map<number, {views: number; count: number}>();

  for (const v of videosToAnalyze) {
    const iso = v.publishedAtIso || v.publishedAt;
    const parsedMs = iso ? Date.parse(iso) : NaN;
    if (!Number.isNaN(parsedMs)) {
      // Shift UTC timestamp into creator's local timezone (JS getTimezoneOffset = UTC - local)
      const localDt = new Date(parsedMs - tzOffsetMs);
      const dayIdx = localDt.getUTCDay();
      const b = weekdayBuckets.get(dayIdx) ?? {views: 0, likes: 0, count: 0};
      b.views += Math.max(0, v.views || 0);
      b.likes += Math.max(0, v.likes || 0);
      b.count += 1;
      weekdayBuckets.set(dayIdx, b);

      if (v.publishedAtIso) {
        const hr = localDt.getUTCHours();
        const hb = hourBuckets.get(hr) ?? {views: 0, count: 0};
        hb.views += Math.max(0, v.views || 0);
        hb.count += 1;
        hourBuckets.set(hr, hb);
      }
    }
  }

  const rankedWeekdays = Array.from(weekdayBuckets.entries())
    .map(([dayIdx, stat]) => ({
      day: WEEKDAY_NAMES_EN[dayIdx],
      avgViews: Math.round(stat.views / Math.max(1, stat.count)),
      engagementPct: stat.views > 0 ? Number(((stat.likes / stat.views) * 100).toFixed(2)) : 0,
      posts: stat.count,
    }))
    .sort((a, b) => b.avgViews - a.avgViews);

  const rankedHours = Array.from(hourBuckets.entries())
    .map(([hour, stat]) => ({
      hourLabel: `${String(hour).padStart(2, '0')}:00`,
      avgViews: Math.round(stat.views / Math.max(1, stat.count)),
      posts: stat.count,
    }))
    .sort((a, b) => b.avgViews - a.avgViews);

  const topVideosSummary = [...videosToAnalyze]
    .sort((a, b) => (b.views || 0) - (a.views || 0))
    .slice(0, 10)
    .map((v) => {
      const ts = v.publishedAtIso || v.publishedAt || 'unknown';
      const eng = v.views > 0 ? `${((v.likes / v.views) * 100).toFixed(1)}% likes` : '0% likes';
      return `- "${v.title}" (${v.type}, published ${ts}, ${v.views} views, ${eng})`;
    })
    .join('\n');

  const plannedCalendar = input.calendarPlans
    .filter((c) => (c.status || '').toLowerCase() !== 'published')
    .slice(0, 14);

  const calendarContext =
    plannedCalendar.length > 0
      ? plannedCalendar
          .map(
            (c, idx) =>
              `${idx + 1}. [${c.format}] "${c.title}"${c.topic ? ` (Topic: ${c.topic})` : ''}${c.scheduledDate ? ` [Target: ${c.scheduledDate}]` : ''}`,
          )
          .join('\n')
      : 'No 30-day calendar entries saved yet.';

  const ideasContext =
    input.videoIdeas.length > 0
      ? input.videoIdeas
          .slice(0, 8)
          .map((i) => `- [${i.format || 'long'}, ${i.priority || 'Medium'}] "${i.title}"`)
          .join('\n')
      : 'None';

  const targetTaskCount = Math.min(10, Math.max(5, Math.min(allowedDates.length * maxTasksPerDay, 9)));
  const windowInfo = TIME_WINDOW_BOUNDS[timeWindow];

  const schema = {
    type: Type.OBJECT,
    properties: {
      analysisSummary: {
        type: Type.STRING,
        description:
          '2 concise sentences explaining what publish-timing & engagement patterns were found from recent posts and how they combined with the 30-day calendar.',
      },
      bestPublishDays: {
        type: Type.ARRAY,
        items: {type: Type.STRING},
        description: 'Top 2-3 most engaging days of the week.',
      },
      bestTimeWindow: {
        type: Type.STRING,
        description: 'Best engaging time window inside the creator preference, e.g. "19:00 - 20:30".',
      },
      tasks: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: {type: Type.STRING},
            notes: {type: Type.STRING},
            cadence: {type: Type.STRING, enum: ['daily', 'weekly', 'monthly']},
            category: {
              type: Type.STRING,
              enum: ['shorts_upload', 'long_upload', 'thumbnail', 'seo', 'scripting', 'general'],
            },
            dueDate: {type: Type.STRING, description: 'YYYY-MM-DD from the allowed dates list'},
            dueTime: {type: Type.STRING, description: 'HH:MM (24-hour) inside preferred time window'},
            reminderTime: {type: Type.STRING, description: 'HH:MM (24-hour) 30-90 mins before dueTime'},
            priority: {type: Type.STRING, enum: ['high', 'medium', 'low']},
            sourceTag: {
              type: Type.STRING,
              enum: ['recent_posts', 'content_calendar', 'hybrid'],
            },
            aiReason: {
              type: Type.STRING,
              description: 'Short 1-sentence reason why this task and day/time slot maximizes engagement.',
            },
          },
          required: [
            'title',
            'notes',
            'cadence',
            'category',
            'dueDate',
            'dueTime',
            'reminderTime',
            'priority',
            'sourceTag',
            'aiReason',
          ],
        },
      },
    },
    required: ['analysisSummary', 'bestPublishDays', 'bestTimeWindow', 'tasks'],
  };

  const result = await callJsonModel<{
    analysisSummary: string;
    bestPublishDays: string[];
    bestTimeWindow: string;
    tasks: AiScheduledTaskSuggestion[];
  }>({
    systemInstruction: `You are an expert YouTube production scheduler and audience-engagement strategist. ${langInstruction(input.uiLanguage)} Return strict JSON matching the schema. Schedule realistic, actionable YouTube creator execution tasks (scripting, thumbnail design, SEO optimization, Shorts upload, Long-form upload) grounded in the creator's actual recent video performance and 30-day content calendar.`,
    prompt: `Build an AI Smart Auto-Schedule of ${targetTaskCount} high-impact tasks for this YouTube channel.

Channel Context:
- Name: ${input.channel.name?.trim() || 'Creator Channel'}
- Niche: ${input.channel.niche?.trim() || 'General YouTube'}
- Subscribers: ${input.channel.stats.subscribers}

Recent Channel Video Analysis (last ${lookbackMonths} month(s), ${videosToAnalyze.length} videos analyzed):
- Weekday Performance: ${rankedWeekdays.length > 0 ? JSON.stringify(rankedWeekdays) : 'No timestamped videos synced yet — use strong creator defaults for this niche.'}
- Publish Hour Performance: ${rankedHours.length > 0 ? JSON.stringify(rankedHours.slice(0, 6)) : 'No exact publish hour history yet.'}
- Top Recent Videos:
${topVideosSummary || 'No synced recent videos yet.'}

Upcoming 30-Day Content Calendar / Saved Plans (${plannedCalendar.length} items):
${calendarContext}

Saved Video Ideas:
${ideasContext}

Existing Incomplete Tasks (do NOT duplicate these):
${input.existingTaskTitles.slice(0, 12).join(' | ') || 'None'}

Creator Convenience Preferences (STRICT RULES):
- Preferred Time Window: ${timeWindow} (${windowInfo.label}) — ALL dueTime values MUST be HH:MM inside ${windowInfo.label}.
- Allowed Dates (MUST pick dueDate ONLY from these dates): ${allowedDates.map((d) => `${d.date} (${d.weekdayName})`).join(', ')}
- Max Tasks Per Day: ${maxTasksPerDay} — NEVER exceed ${maxTasksPerDay} tasks on the same dueDate.
- Set reminderTime 30–90 minutes earlier than dueTime (HH:MM).
- Tag sourceTag accurately:
  * "content_calendar" if directly executing a 30-Day Calendar / saved plan item
  * "recent_posts" if driven by recent video engagement/format winners
  * "hybrid" if combining a calendar/idea item with the best engaging day/time from recent posts.`,
    responseSchema: schema,
  });

  if (!result || !Array.isArray(result.tasks) || result.tasks.length === 0) {
    throw createTaggedError(
      'AI Smart Auto-Schedule did not return any scheduled tasks. Please try again.',
      502,
      'INVALID_AI_RESPONSE',
    );
  }

  // Strictly enforce allowed active days, maxTasksPerDay, valid HH:MM times, and enums
  const dayCounts = new Map<string, number>();
  const validCategories = new Set<TaskCategory>([
    'shorts_upload',
    'long_upload',
    'thumbnail',
    'seo',
    'scripting',
    'general',
  ]);
  const validCadences = new Set<TaskCadence>(['daily', 'weekly', 'monthly']);
  const validSources = new Set<TaskSourceTag>(['recent_posts', 'content_calendar', 'hybrid']);

  const pickAvailableDate = (preferredDate: string): string => {
    if (allowedDateSet.has(preferredDate) && (dayCounts.get(preferredDate) ?? 0) < maxTasksPerDay) {
      return preferredDate;
    }
    for (const slot of allowedDates) {
      if ((dayCounts.get(slot.date) ?? 0) < maxTasksPerDay) {
        return slot.date;
      }
    }
    return allowedDates[allowedDates.length - 1].date;
  };

  const sanitizedTasks: AiScheduledTaskSuggestion[] = [];
  for (const raw of result.tasks.slice(0, 12)) {
    const cleanTitle = (raw.title || '').trim();
    if (!cleanTitle) continue;
    const assignedDate = pickAvailableDate((raw.dueDate || '').trim());
    dayCounts.set(assignedDate, (dayCounts.get(assignedDate) ?? 0) + 1);

    const dueTime = clampTimeToWindow(raw.dueTime, timeWindow);
    const reminderTime = computeReminderTime(dueTime, raw.reminderTime);
    const category: TaskCategory = validCategories.has(raw.category) ? raw.category : 'general';
    const cadence: TaskCadence = validCadences.has(raw.cadence) ? raw.cadence : 'weekly';
    const priority: 'high' | 'medium' | 'low' =
      raw.priority === 'high' || raw.priority === 'low' ? raw.priority : 'medium';
    const sourceTag: TaskSourceTag = validSources.has(raw.sourceTag)
      ? raw.sourceTag
      : plannedCalendar.length > 0 && videosToAnalyze.length > 0
        ? 'hybrid'
        : plannedCalendar.length > 0
          ? 'content_calendar'
          : 'recent_posts';

    sanitizedTasks.push({
      title: cleanTitle.slice(0, 140),
      notes: (raw.notes || '').trim().slice(0, 320),
      cadence,
      category,
      dueDate: assignedDate,
      dueTime,
      reminderTime,
      priority,
      sourceTag,
      aiReason: (raw.aiReason || '').trim().slice(0, 220),
    });
  }

  return {
    analysisSummary: (result.analysisSummary || '').trim(),
    bestPublishDays:
      Array.isArray(result.bestPublishDays) && result.bestPublishDays.length > 0
        ? result.bestPublishDays.slice(0, 3)
        : rankedWeekdays.slice(0, 2).map((w) => w.day),
    bestTimeWindow: (result.bestTimeWindow || windowInfo.label).trim(),
    analyzedVideoCount: videosToAnalyze.length,
    calendarItemsUsed: plannedCalendar.length,
    tasks: sanitizedTasks,
  };
}
