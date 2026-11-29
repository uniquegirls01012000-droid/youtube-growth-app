import type {Language} from './types';

export interface Translations {
  appName: string;
  nav: {
    dashboard: string;
    seo: string;
    planner: string;
    tasks: string;
    reminders: string;
    monetization: string;
    coach: string;
    channels: string;
  };
  common: {
    demoData: string;
    manualData: string;
    connectedData: string;
    demoNoticeShort: string;
    switchChannel: string;
    addChannel: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    copy: string;
    copied: string;
    generateAi: string;
    generating: string;
    loadSample: string;
    samplePreviewTag: string;
    liveAiTag: string;
    search: string;
    all: string;
    short: string;
    long: string;
    pending: string;
    completed: string;
    noDataYet: string;
    updateStats: string;
    close: string;
    account: string;
    signIn: string;
    signOut: string;
    guestMode: string;
    savedToAccount: string;
    saving: string;
    installApp: string;
    installIos: string;
    offlineBanner: string;
  };
  dashboard: {
    title: string;
    subtitle: string;
    demoBannerTitle: string;
    demoBannerDesc: string;
    enterRealStats: string;
    subscribers: string;
    watchHours: string;
    shortsViews: string;
    videoPerf: string;
    last28Days: string;
    last365Days: string;
    last90Days: string;
    avgCtrLabel: string;
    avgDurationLabel: string;
    performanceTrend: string;
    metricViews: string;
    metricWatchHours: string;
    metricSubscribers: string;
    recentVideos: string;
    colVideo: string;
    colFormat: string;
    colViews: string;
    colCtr: string;
    colAvd: string;
    colHours: string;
    monetizationSummary: string;
    openTracker: string;
    dailyTasks: string;
    openTasks: string;
    upcomingReminders: string;
    openReminders: string;
    noTasksToday: string;
    noReminders: string;
    allDone: string;
  };
  seo: {
    title: string;
    subtitle: string;
    topicLabel: string;
    topicPlaceholder: string;
    nicheLabel: string;
    nichePlaceholder: string;
    audienceLabel: string;
    audiencePlaceholder: string;
    formatLabel: string;
    outputLangLabel: string;
    draftTitleLabel: string;
    draftTitlePlaceholder: string;
    generateBtn: string;
    seoScore: string;
    checklistTitle: string;
    titlesTitle: string;
    descTitle: string;
    tagsTitle: string;
    hashtagsTitle: string;
    copyAllTags: string;
    copyHashtags: string;
    copyFullPack: string;
    keywordsTitle: string;
    colKeyword: string;
    colIntent: string;
    colCompetition: string;
    colTip: string;
    thumbnailsTitle: string;
    savedHistory: string;
    emptyTitle: string;
    emptyDesc: string;
    successGenerated: string;
    aiNotConfigured: string;
  };
  planner: {
    title: string;
    subtitle: string;
    tabCalendar: string;
    tabScript: string;
    tabNiche: string;
    nicheSelectLabel: string;
    customNicheLabel: string;
    customNichePlaceholder: string;
    goalLabel: string;
    goalPlaceholder: string;
    generateCalendarBtn: string;
    dayPrefix: string;
    dailyShortsCount: string;
    weeklyLongCount: string;
    addToTasks: string;
    addedToTasks: string;
    writeScript: string;
    topicLabel: string;
    hookLabel: string;
    ctaLabel: string;
    keywordLabel: string;
    statusLabel: string;
    statuses: {
      planned: string;
      in_progress: string;
      published: string;
    };
    scriptTopicLabel: string;
    scriptTopicPlaceholder: string;
    toneLabel: string;
    generateScriptBtn: string;
    hooksHeading: string;
    sectionsHeading: string;
    ctasHeading: string;
    visualCue: string;
    nicheTitle: string;
    nicheDesc: string;
    copyScript: string;
    successCalendar: string;
    successScript: string;
  };
  tasks: {
    title: string;
    subtitle: string;
    addTaskBtn: string;
    cadenceAll: string;
    daily: string;
    weekly: string;
    monthly: string;
    overdue: string;
    categories: {
      all: string;
      long_upload: string;
      shorts_upload: string;
      thumbnail: string;
      seo: string;
      scripting: string;
      general: string;
    };
    priorities: {
      high: string;
      medium: string;
      low: string;
    };
    pendingCount: string;
    overdueCount: string;
    completedCount: string;
    uploadScheduleTitle: string;
    formTitle: string;
    editFormTitle: string;
    taskTitleLabel: string;
    taskTitlePlaceholder: string;
    notesLabel: string;
    descriptionPlaceholder: string;
    cadenceLabel: string;
    categoryLabel: string;
    dueDateLabel: string;
    dueTimeLabel: string;
    priorityLabel: string;
    emptyTitle: string;
    emptyDesc: string;
    savedLocallyNotice: string;
    successAdded: string;
    successUpdated: string;
    successDeleted: string;
  };
  reminders: {
    title: string;
    subtitle: string;
    notifHeading: string;
    notifGranted: string;
    notifDefault: string;
    notifDenied: string;
    notifUnsupported: string;
    enableNotifBtn: string;
    testNotifBtn: string;
    addReminderBtn: string;
    formTitle: string;
    remTitleLabel: string;
    remTitlePlaceholder: string;
    remNoteLabel: string;
    remDateLabel: string;
    remTimeLabel: string;
    remRepeatLabel: string;
    remCatLabel: string;
    repeats: {
      none: string;
      daily: string;
      weekly: string;
    };
    categories: {
      upload: string;
      thumbnail: string;
      seo: string;
      analytics: string;
      general: string;
    };
    upcomingHeading: string;
    dailyChecklistHeading: string;
    snooze15: string;
    markDone: string;
    dueNow: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  monetization: {
    title: string;
    subtitle: string;
    tier1Title: string;
    tier1Desc: string;
    tier2Title: string;
    tier2Desc: string;
    subscribersReq: string;
    watchHoursReq: string;
    shortsReq: string;
    uploadsReq: string;
    remaining: string;
    reached: string;
    requirementsTitle: string;
    strategyTitle: string;
    generateStrategyBtn: string;
    estimatedTimeline: string;
    recommendedPath: string;
    weeklyActionPlan: string;
    quickWins: string;
    paths: {
      watch_hours: string;
      shorts_views: string;
      hybrid: string;
    };
  };
  coach: {
    title: string;
    subtitle: string;
    demoContextWarning: string;
    focusLabel: string;
    focusPlaceholder: string;
    runAuditBtn: string;
    nextBestActions: string;
    contentGaps: string;
    improvements: string;
    beginnerGuidance: string;
    addActionToTasks: string;
    chatTitle: string;
    chatPlaceholder: string;
    sendBtn: string;
    quickPrompts: string[];
  };
  channels: {
    title: string;
    subtitle: string;
    addChannelBtn: string;
    activeLabel: string;
    switchBtn: string;
    editStatsBtn: string;
    deleteBtn: string;
    deleteConfirm: string;
    formAddTitle: string;
    formEditTitle: string;
    nameLabel: string;
    handleLabel: string;
    nicheLabel: string;
    langLabel: string;
    descLabel: string;
    sourceLabel: string;
    sourceDemo: string;
    sourceManual: string;
    subsLabel: string;
    watchHoursLabel: string;
    shortsViewsLabel: string;
    uploads90Label: string;
    ctrLabel: string;
    avdLabel: string;
    isolatedNotice: string;
  };
  auth: {
    modalTitle: string;
    modalSubtitle: string;
    loginTab: string;
    registerTab: string;
    nameLabel: string;
    emailLabel: string;
    passwordLabel: string;
    loginBtn: string;
    registerBtn: string;
    signedInAs: string;
    syncNote: string;
    guestNote: string;
  };
  supabase: {
    signInPrompt: string;
    signInAction: string;
    cloudConnected: string;
    syncingCloud: string;
    profileHeading: string;
    channelNameLabel: string;
    channelNamePlaceholder: string;
    profilePhotoLabel: string;
    uploadPhotoBtn: string;
    uploadingPhoto: string;
    photoHint: string;
    photoUploaded: string;
    invalidPhotoType: string;
    invalidPhotoSize: string;
    saveProfileBtn: string;
    profileSaved: string;
    confirmEmailNotice: string;
    savedSeoProjects: string;
    thumbnailProjectsTitle: string;
    saveThumbnailBtn: string;
    addThumbnailBtn: string;
    savedKeywordsTitle: string;
    saveKeywordBtn: string;
    addKeywordBtn: string;
    videoIdeasTab: string;
    videoIdeasTitle: string;
    addIdeaBtn: string;
    saveAsIdeaBtn: string;
    competitorTitle: string;
    addCompetitorBtn: string;
    recentActivityTitle: string;
    noActivityYet: string;
    refreshBtn: string;
    saveToCloud: string;
    savedToCloud: string;
  };
}

export const translations: Record<Language, Translations> = {
  bn: {
    appName: 'YouTube Growth Assistant',
    nav: {
      dashboard: 'ড্যাশবোর্ড',
      seo: 'AI এসইও অ্যাসিস্ট্যান্ট',
      planner: 'AI কনটেন্ট প্ল্যানার',
      tasks: 'স্মার্ট টাস্ক ম্যানেজার',
      reminders: 'স্মার্ট রিমাইন্ডার',
      monetization: 'মনিটাইজেশন ট্র্যাকার',
      coach: 'AI গ্রোথ কোচ',
      channels: 'চ্যানেল ম্যানেজমেন্ট',
    },
    common: {
      demoData: 'ডেমো ডেটা',
      manualData: 'কাস্টম ডেটা',
      connectedData: 'লাইভ কানেক্টেড',
      demoNoticeShort: 'পরীক্ষার জন্য নমুনা ডেটা দেখানো হচ্ছে',
      switchChannel: 'চ্যানেল বদলান',
      addChannel: 'নতুন চ্যানেল যোগ করুন',
      save: 'সংরক্ষণ করুন',
      cancel: 'বাতিল',
      delete: 'মুছুন',
      edit: 'সম্পাদনা',
      copy: 'কপি',
      copied: 'কপি হয়েছে',
      generateAi: 'AI দিয়ে তৈরি করুন',
      generating: 'তৈরি হচ্ছে...',
      loadSample: 'নমুনা দেখুন',
      samplePreviewTag: 'নমুনা প্রিভিউ',
      liveAiTag: 'AI দ্বারা তৈরি',
      search: 'খুঁজুন...',
      all: 'সবগুলো',
      short: 'শর্টস',
      long: 'লং ভিডিও',
      pending: 'বাকি আছে',
      completed: 'সম্পন্ন',
      noDataYet: 'এখনো কোনো তথ্য নেই',
      updateStats: 'নিজের চ্যানেলের তথ্য দিন',
      close: 'বন্ধ করুন',
      account: 'অ্যাকাউন্ট',
      signIn: 'সাইন ইন / রেজিস্টার',
      signOut: 'সাইন আউট',
      guestMode: 'লোকাল ওয়ার্কস্পেস',
      savedToAccount: 'অ্যাকাউন্টে সংরক্ষিত',
      saving: 'সংরক্ষণ হচ্ছে...',
      installApp: 'অ্যাপ ইনস্টল করুন',
      installIos: 'iPhone-এ ইনস্টল করুন',
      offlineBanner: 'অফলাইন মোড — সংরক্ষিত ডেটা দেখানো হচ্ছে।',
    },
    dashboard: {
      title: 'চ্যানেল ওভারভিউ',
      subtitle: 'আপনার চ্যানেলের গ্রোথ, মনিটাইজেশন এবং আজকের কাজের সারসংক্ষেপ',
      demoBannerTitle: 'এটি ডেমো ডেটা — লাইভ YouTube Analytics এখনো সংযুক্ত নয়',
      demoBannerDesc:
        'অ্যাপটি সহজে পরীক্ষা করার জন্য বাস্তবসম্মত নমুনা সংখ্যা দেখানো হচ্ছে। আপনি চাইলে যেকোনো সময় নিজের চ্যানেলের আসল সংখ্যা যুক্ত করে পার্সোনাল গ্রোথ প্ল্যান তৈরি করতে পারেন।',
      enterRealStats: 'নিজের চ্যানেলের সংখ্যা আপডেট করুন',
      subscribers: 'মোট সাবস্ক্রাইবার',
      watchHours: 'পাবলিক ওয়াচ আওয়ার',
      shortsViews: 'শর্টস ভিউ',
      videoPerf: 'ভিডিও পারফরম্যান্স',
      last28Days: 'গত ২৮ দিনে',
      last365Days: 'গত ৩৬৫ দিনে',
      last90Days: 'গত ৯০ দিনে',
      avgCtrLabel: 'গড় CTR',
      avgDurationLabel: 'গড় ভিউ সময়',
      performanceTrend: 'চ্যানেল পারফরম্যান্স ট্রেন্ড',
      metricViews: 'ভিউ',
      metricWatchHours: 'ওয়াচ আওয়ার',
      metricSubscribers: 'নতুন সাবস্ক্রাইবার',
      recentVideos: 'সাম্প্রতিক ভিডিও পারফরম্যান্স',
      colVideo: 'ভিডিও শিরোনাম',
      colFormat: 'ধরন',
      colViews: 'ভিউ',
      colCtr: 'CTR',
      colAvd: 'গড় সময়',
      colHours: 'ওয়াচ আওয়ার',
      monetizationSummary: 'মনিটাইজেশন অগ্রগতি',
      openTracker: 'বিস্তারিত দেখুন',
      dailyTasks: 'আজকের কাজের তালিকা',
      openTasks: 'সব টাস্ক দেখুন',
      upcomingReminders: 'আসন্ন রিমাইন্ডার',
      openReminders: 'সব রিমাইন্ডার',
      noTasksToday: 'আজকের জন্য কোনো বাকি কাজ নেই।',
      noReminders: 'আসন্ন কোনো রিমাইন্ডার সেট করা নেই।',
      allDone: 'সব কাজ সম্পন্ন হয়েছে!',
    },
    seo: {
      title: 'AI ইউটিউব এসইও অ্যাসিস্ট্যান্ট',
      subtitle: 'ক্লিকযোগ্য ৫টি টাইটেল, বিস্তারিত ডেসক্রিপশন, ট্যাগ, হ্যাশট্যাগ, কিওয়ার্ড ও থাম্বনেইল টেক্সট তৈরি করুন',
      topicLabel: 'ভিডিওর বিষয় বা আইডিয়া',
      topicPlaceholder: 'আপনার ভিডিওর মূল বিষয় বা আইডিয়া লিখুন...',
      nicheLabel: 'চ্যানেলের নিশ / ক্যাটাগরি',
      nichePlaceholder: 'আপনার চ্যানেলের নিশ লিখুন (যেমন: শিক্ষা, ভ্লগ, রান্না, বিজনেস)',
      audienceLabel: 'টার্গেট দর্শক কারা?',
      audiencePlaceholder: 'যেমন: নতুন শিক্ষার্থী, গৃহিণী, ফ্রিল্যান্সার বা সাধারণ দর্শক',
      formatLabel: 'ভিডিওর ধরন',
      outputLangLabel: 'ভিডিওর ভাষা',
      draftTitleLabel: 'আপনার বর্তমান খসড়া টাইটেল (ঐচ্ছিক)',
      draftTitlePlaceholder: 'যদি আগে থেকে কোনো টাইটেল ভেবে থাকেন, এখানে লিখুন',
      generateBtn: 'AI এসইও তৈরি করুন',
      seoScore: 'এসইও রেডিনেস স্কোর',
      checklistTitle: 'সম্পূর্ণ এসইও অপটিমাইজেশন চেকলিস্ট',
      titlesTitle: '৫টি এসইও-ফ্রেন্ডলি ভিডিও টাইটেল',
      descTitle: 'বিস্তারিত অপটিমাইজড ডেসক্রিপশন',
      tagsTitle: 'প্রাসঙ্গিক ট্যাগসমূহ',
      hashtagsTitle: 'হ্যাশট্যাগ',
      copyAllTags: 'সব ট্যাগ কপি করুন',
      copyHashtags: 'হ্যাশট্যাগ কপি করুন',
      copyFullPack: 'সম্পূর্ণ এসইও প্যাক কপি করুন',
      keywordsTitle: 'কিওয়ার্ড রিসার্চ',
      colKeyword: 'কিওয়ার্ড',
      colIntent: 'সার্চ উদ্দেশ্য',
      colCompetition: 'প্রতিযোগিতা',
      colTip: 'ব্যবহারের টিপস',
      thumbnailsTitle: 'থাম্বনেইল টেক্সট ও ভিজ্যুয়াল আইডিয়া',
      savedHistory: 'এই চ্যানেলের পূর্ববর্তী এসইও প্যাক',
      emptyTitle: 'আপনার ভিডিওর জন্য এসইও প্যাক তৈরি করুন',
      emptyDesc: 'উপরের ফর্মে ভিডিওর বিষয়, ভাষা, দর্শক ও নিশ লিখে AI দিয়ে সম্পূর্ণ টাইটেল, ডেসক্রিপশন ও ট্যাগ জেনারেট করুন।',
      successGenerated: 'AI এসইও প্যাক সফলভাবে তৈরি ও সংরক্ষণ করা হয়েছে!',
      aiNotConfigured:
        'লাইভ AI জেনারেশনের জন্য সার্ভারে Gemini API Key কনফিগার করা প্রয়োজন। Settings > Secrets প্যানেলে GEMINI_API_KEY যুক্ত করুন।',
    },
    planner: {
      title: 'AI কনটেন্ট প্ল্যানার',
      subtitle: '৩০ দিনের কনটেন্ট ক্যালেন্ডার, দৈনিক শর্টস, সাপ্তাহিক লং ভিডিও এবং সম্পূর্ণ স্ক্রিপ্ট',
      tabCalendar: '৩০ দিনের ক্যালেন্ডার',
      tabScript: 'স্ক্রিপ্ট ও হুক স্টুডিও',
      tabNiche: 'নিশ সাজেশন',
      nicheSelectLabel: 'কনটেন্ট নিশ নির্বাচন করুন',
      customNicheLabel: 'কাস্টম নিশ লিখুন',
      customNichePlaceholder: 'যেমন: ফ্রিল্যান্সিং টিপস, কৃষি বা ট্রাভেল ভ্লগ',
      goalLabel: 'আগামী ৩০ দিনের লক্ষ্য (ঐচ্ছিক)',
      goalPlaceholder: 'যেমন: ১,০০০ সাবস্ক্রাইবার পূরণ করা বা ওয়াচ আওয়ার বাড়ানো',
      generateCalendarBtn: '৩০ দিনের ক্যালেন্ডার তৈরি করুন',
      dayPrefix: 'দিন',
      dailyShortsCount: 'শর্টস',
      weeklyLongCount: 'লং ভিডিও',
      addToTasks: 'টাস্কে যোগ করুন',
      addedToTasks: 'টাস্কে যুক্ত হয়েছে',
      writeScript: 'স্ক্রিপ্ট লিখুন',
      topicLabel: 'মূল বিষয় (Topic)',
      hookLabel: 'শুরুর হুক (প্রথম ৫ সেকেন্ড)',
      ctaLabel: 'কল টু অ্যাকশন (CTA)',
      keywordLabel: 'টার্গেট কিওয়ার্ড',
      statusLabel: 'কনটেন্টের অবস্থা',
      statuses: {
        planned: 'পরিকল্পিত',
        in_progress: 'চলমান',
        published: 'প্রকাশিত',
      },
      scriptTopicLabel: 'কোন বিষয়ের স্ক্রিপ্ট লিখবেন?',
      scriptTopicPlaceholder: 'ভিডিওর বিষয় লিখুন অথবা ক্যালেন্ডার থেকে বেছে নিন',
      toneLabel: 'উপস্থাপনার ধরন',
      generateScriptBtn: 'AI স্ক্রিপ্ট তৈরি করুন',
      hooksHeading: 'ভাইরাল হুক অপশন (প্রথম ৩–৫ সেকেন্ড)',
      sectionsHeading: 'ভিডিওর মূল স্ক্রিপ্ট ও টাইমস্ট্যাম্প',
      ctasHeading: 'কল টু অ্যাকশন (CTA) সাজেশন',
      visualCue: 'ভিজ্যুয়াল নির্দেশনা',
      nicheTitle: 'আপনার নিশ অনুযায়ী কনটেন্ট ফর্মুলা',
      nicheDesc: 'নতুন ক্রিয়েটরদের জন্য পরীক্ষিত কনটেন্ট মিক্স এবং দর্শক ধরে রাখার সহজ কাঠামো।',
      copyScript: 'সম্পূর্ণ স্ক্রিপ্ট কপি করুন',
      successCalendar: '৩০ দিনের কনটেন্ট ক্যালেন্ডার সফলভাবে তৈরি হয়েছে!',
      successScript: 'AI ভিডিও স্ক্রিপ্ট সফলভাবে তৈরি হয়েছে!',
    },
    tasks: {
      title: 'স্মার্ট টাস্ক ম্যানেজার',
      subtitle: 'দৈনিক, সাপ্তাহিক ও মাসিক আপলোড, থাম্বনেইল এবং এসইও কাজ নিয়মিত ট্র্যাক করুন',
      addTaskBtn: 'নতুন টাস্ক যোগ করুন',
      cadenceAll: 'সব সময়সূচি',
      daily: 'দৈনিক',
      weekly: 'সাপ্তাহিক',
      monthly: 'মাসিক',
      overdue: 'মেয়াদোত্তীর্ণ',
      categories: {
        all: 'সব ক্যাটাগরি',
        long_upload: 'লং ভিডিও আপলোড',
        shorts_upload: 'শর্টস আপলোড',
        thumbnail: 'থাম্বনেইল তৈরি',
        seo: 'এসইও অপটিমাইজেশন',
        scripting: 'স্ক্রিপ্ট ও প্ল্যানিং',
        general: 'সাধারণ কাজ',
      },
      priorities: {
        high: 'জরুরি',
        medium: 'মাঝারি',
        low: 'সাধারণ',
      },
      pendingCount: 'বাকি টাস্ক',
      overdueCount: 'মেয়াদোত্তীর্ণ',
      completedCount: 'সম্পন্ন টাস্ক',
      uploadScheduleTitle: 'আসন্ন আপলোড ও প্রোডাকশন শিডিউল',
      formTitle: 'নতুন কাস্টম টাস্ক যুক্ত করুন',
      editFormTitle: 'টাস্ক সম্পাদনা করুন',
      taskTitleLabel: 'টাস্কের শিরোনাম',
      taskTitlePlaceholder: 'যেমন: শুক্রবারের লং ভিডিওর থাম্বনেইল ডিজাইন',
      notesLabel: 'বিস্তারিত বিবরণ (Description)',
      descriptionPlaceholder: 'কাজের ধাপ, ভিডিও লিংক বা গুরুত্বপূর্ণ নির্দেশনা লিখুন...',
      cadenceLabel: 'সময়সূচি',
      categoryLabel: 'ক্যাটাগরি',
      dueDateLabel: 'তারিখ',
      dueTimeLabel: 'সময়',
      priorityLabel: 'গুরুত্ব (Priority)',
      emptyTitle: 'এই ফিল্টারে কোনো টাস্ক নেই',
      emptyDesc: 'আপনার পরবর্তী আপলোড, থাম্বনেইল বা এসইও কাজের জন্য একটি নতুন টাস্ক যোগ করুন।',
      savedLocallyNotice: 'আপনার সব টাস্ক ব্রাউজারের localStorage-এ স্বয়ংক্রিয়ভাবে সংরক্ষিত থাকে — পেজ রিফ্রেশ করলেও হারাবে না।',
      successAdded: 'নতুন টাস্ক সফলভাবে যোগ ও সংরক্ষণ করা হয়েছে!',
      successUpdated: 'টাস্ক সফলভাবে আপডেট করা হয়েছে!',
      successDeleted: 'টাস্কটি তালিকা থেকে মুছে ফেলা হয়েছে।',
    },
    reminders: {
      title: 'স্মার্ট রিমাইন্ডার সিস্টেম',
      subtitle: 'আপলোড, থাম্বনেইল ও এসইওর জন্য কাস্টম তারিখ-সময় রিমাইন্ডার এবং ব্রাউজার নোটিফিকেশন',
      notifHeading: 'ব্রাউজার নোটিফিকেশন অনুমতি',
      notifGranted: 'চালু আছে — সময় হলেই আপনি ব্রাউজার নোটিফিকেশন পাবেন।',
      notifDefault: 'সময়মতো অ্যালার্ট পেতে ব্রাউজার নোটিফিকেশন চালু করুন।',
      notifDenied: 'ব্রাউজারে নোটিফিকেশন ব্লক করা আছে। অ্যাপের ভেতরে অ্যালার্ট দেখানো হবে।',
      notifUnsupported: 'এই ব্রাউজারে নেটিভ নোটিফিকেশন সাপোর্ট করে না; ইন-অ্যাপ অ্যালার্ট চালু আছে।',
      enableNotifBtn: 'নোটিফিকেশন চালু করুন',
      testNotifBtn: 'টেস্ট নোটিফিকেশন পাঠান',
      addReminderBtn: 'নতুন রিমাইন্ডার সেট করুন',
      formTitle: 'নতুন রিমাইন্ডার তৈরি করুন',
      remTitleLabel: 'রিমাইন্ডার শিরোনাম',
      remTitlePlaceholder: 'যেমন: সন্ধ্যা ৭টায় শর্টস আপলোড ও এসইও চেক',
      remNoteLabel: 'বিস্তারিত নোট',
      remDateLabel: 'তারিখ',
      remTimeLabel: 'সময়',
      remRepeatLabel: 'পুনরাবৃত্তি',
      remCatLabel: 'ধরন',
      repeats: {
        none: 'একবার',
        daily: 'প্রতিদিন',
        weekly: 'প্রতি সপ্তাহে',
      },
      categories: {
        upload: 'ভিডিও আপলোড',
        thumbnail: 'থাম্বনেইল',
        seo: 'এসইও চেক',
        analytics: 'অ্যানালিটিক্স রিভিউ',
        general: 'সাধারণ',
      },
      upcomingHeading: 'আসন্ন রিমাইন্ডারসমূহ',
      dailyChecklistHeading: 'দৈনিক ক্রিয়েটর চেকলিস্ট',
      snooze15: '+১৫ মিঃ পরে',
      markDone: 'সম্পন্ন',
      dueNow: 'সময় হয়েছে',
      emptyTitle: 'কোনো রিমাইন্ডার সেট করা নেই',
      emptyDesc: 'নিয়মিত আপলোড ধরে রাখতে একটি কাস্টম তারিখ ও সময়ের রিমাইন্ডার যোগ করুন।',
    },
    monetization: {
      title: 'ইউটিউব মনিটাইজেশন ট্র্যাকার',
      subtitle: 'YouTube Partner Program (YPP) যোগ্যতা, অগ্রগতি এবং দ্রুত মনিটাইজেশনের পার্সোনাল রোডম্যাপ',
      tier1Title: 'ধাপ ১: ফ্যান ফান্ডিং ও শপিং অ্যাক্সেস',
      tier1Desc: '৫০০ সাবস্ক্রাইবার + ৯০ দিনে ৩টি ভিডিও এবং (৩,০০০ ওয়াচ আওয়ার অথবা ৩০ লক্ষ শর্টস ভিউ)',
      tier2Title: 'ধাপ ২: পূর্ণ বিজ্ঞাপন আয় (Ad Revenue YPP)',
      tier2Desc: '১,০০০ সাবস্ক্রাইবার এবং (৩৬৫ দিনে ৪,০০০ ওয়াচ আওয়ার অথবা ৯০ দিনে ১ কোটি শর্টস ভিউ)',
      subscribersReq: 'সাবস্ক্রাইবার',
      watchHoursReq: 'পাবলিক ওয়াচ আওয়ার (৩৬৫ দিন)',
      shortsReq: 'যোগ্য শর্টস ভিউ (৯০ দিন)',
      uploadsReq: 'পাবলিক আপলোড (৯০ দিন)',
      remaining: 'বাকি আছে',
      reached: 'লক্ষ্য পূরণ হয়েছে',
      requirementsTitle: 'নতুনদের জন্য মনিটাইজেশন শর্তাবলি (সহজ ব্যাখ্যা)',
      strategyTitle: 'AI পার্সোনালাইজড মনিটাইজেশন স্ট্র্যাটেজি',
      generateStrategyBtn: 'আমার চ্যানেলের জন্য স্ট্র্যাটেজি তৈরি করুন',
      estimatedTimeline: 'সম্ভাব্য সময়সীমা',
      recommendedPath: 'সেরা পথ',
      weeklyActionPlan: 'সাপ্তাহিক অ্যাকশন প্ল্যান',
      quickWins: 'দ্রুত ফলাফলের সহজ উপায়',
      paths: {
        watch_hours: 'লং ভিডিও ওয়াচ আওয়ার ফোকাস',
        shorts_views: 'শর্টস গ্রোথ ফোকাস',
        hybrid: 'শর্টস + লং ভিডিও হাইব্রিড কৌশল',
      },
    },
    coach: {
      title: 'AI ইউটিউব গ্রোথ কোচ',
      subtitle: 'আপনার চ্যানেলের পরবর্তী সেরা পদক্ষেপ, কনটেন্ট গ্যাপ এবং ধাপে ধাপে সহজ গাইডলাইন',
      demoContextWarning:
        'বর্তমানে ডেমো ডেটার ওপর ভিত্তি করে বিশ্লেষণ দেখানো হচ্ছে। আসল পরামর্শ পেতে চ্যানেল ম্যানেজমেন্ট থেকে আপনার চ্যানেলের বর্তমান সংখ্যা আপডেট করুন।',
      focusLabel: 'কোচকে বিশেষ কিছু জিজ্ঞাসা করতে চান? (ঐচ্ছিক)',
      focusPlaceholder: 'যেমন: আমার ভিডিওতে ক্লিক কম হচ্ছে, CTR কীভাবে বাড়াবো?',
      runAuditBtn: 'AI গ্রোথ অডিট চালান',
      nextBestActions: 'এখনই করণীয় সেরা পদক্ষেপ',
      contentGaps: 'আপনার নিশের কনটেন্ট গ্যাপ ও সুযোগ',
      improvements: 'পারফরম্যান্স উন্নতির জায়গা',
      beginnerGuidance: 'নতুন ক্রিয়েটরদের ধাপে ধাপে গাইড',
      addActionToTasks: 'টাস্কে যোগ করুন',
      chatTitle: 'গ্রোথ কোচকে সরাসরি প্রশ্ন করুন',
      chatPlaceholder: 'আপনার চ্যানেল নিয়ে যেকোনো প্রশ্ন লিখুন...',
      sendBtn: 'পাঠান',
      quickPrompts: [
        'আমার প্রথম ১,০০০ সাবস্ক্রাইবার দ্রুত কীভাবে পাবো?',
        'শর্টস থেকে লং ভিডিওতে দর্শক আনার উপায় কী?',
        'থাম্বনেইলে CTR বাড়ানোর ৩টি সহজ নিয়ম বলুন',
      ],
    },
    channels: {
      title: 'একাধিক চ্যানেল ম্যানেজমেন্ট',
      subtitle: 'একই অ্যাকাউন্ট থেকে একাধিক ইউটিউব চ্যানেল পরিচালনা করুন — প্রতিটি চ্যানেলের অ্যানালিটিক্স, এসইও, টাস্ক, রিমাইন্ডার ও ক্যালেন্ডার সম্পূর্ণ আলাদা',
      addChannelBtn: 'নতুন চ্যানেল যোগ করুন',
      activeLabel: 'সক্রিয় চ্যানেল',
      switchBtn: 'এই চ্যানেলে যান',
      editStatsBtn: 'তথ্য ও সংখ্যা আপডেট',
      deleteBtn: 'মুছে ফেলুন',
      deleteConfirm: 'আপনি কি নিশ্চিতভাবে এই চ্যানেলটি মুছে ফেলতে চান?',
      formAddTitle: 'নতুন ইউটিউব চ্যানেল যুক্ত করুন',
      formEditTitle: 'চ্যানেলের তথ্য ও অ্যানালিটিক্স সম্পাদনা',
      nameLabel: 'চ্যানেলের নাম',
      handleLabel: 'চ্যানেল হ্যান্ডেল (যেমন @MyChannel)',
      nicheLabel: 'চ্যানেলের নিশ / বিষয়',
      langLabel: 'ভিডিওর ভাষা',
      descLabel: 'সংক্ষিপ্ত পরিচিতি',
      sourceLabel: 'ডেটার ধরন',
      sourceDemo: 'ডেমো স্যাম্পল ডেটা (টেস্ট করার জন্য)',
      sourceManual: 'আমার নিজের চ্যানেলের আসল সংখ্যা',
      subsLabel: 'সাবস্ক্রাইবার সংখ্যা',
      watchHoursLabel: 'পাবলিক ওয়াচ আওয়ার (৩৬৫ দিন)',
      shortsViewsLabel: 'শর্টস ভিউ (৯০ দিন)',
      uploads90Label: 'গত ৯০ দিনে পাবলিক ভিডিও',
      ctrLabel: 'গড় CTR (%)',
      avdLabel: 'গড় ভিউ ডিউরেশন (যেমন 4:15)',
      isolatedNotice: 'প্রতিটি চ্যানেলের ডেটা, এসইও হিস্ট্রি, ক্যালেন্ডার ও রিমাইন্ডার আলাদাভাবে সংরক্ষিত থাকে।',
    },
    auth: {
      modalTitle: 'ক্রিয়েটর অ্যাকাউন্ট',
      modalSubtitle: 'আপনার সব চ্যানেল, টাস্ক ও ক্যালেন্ডার নিরাপদে সংরক্ষণ করতে সাইন ইন বা ফ্রি অ্যাকাউন্ট তৈরি করুন।',
      loginTab: 'সাইন ইন',
      registerTab: 'নতুন অ্যাকাউন্ট',
      nameLabel: 'আপনার নাম',
      emailLabel: 'ইমেইল ঠিকানা',
      passwordLabel: 'পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)',
      loginBtn: 'সাইন ইন করুন',
      registerBtn: 'অ্যাকাউন্ট তৈরি করুন',
      signedInAs: 'সাইন ইন করা আছে',
      syncNote: 'আপনার সকল প্রজেক্ট, ক্যালেন্ডার, আইডিয়া ও অ্যাক্টিভিটি Supabase ডাটাবেসে নিরাপদে সংরক্ষিত হচ্ছে।',
      guestNote: 'আপনার সব ডেটা ক্লাউডে স্থায়ীভাবে সংরক্ষণ করতে Supabase অ্যাকাউন্টে সাইন ইন করুন।',
    },
    supabase: {
      signInPrompt: 'Supabase ডাটাবেসে সংরক্ষণ করতে আপনার অ্যাকাউন্টে সাইন ইন করুন।',
      signInAction: 'সাইন ইন করুন',
      cloudConnected: 'Supabase কানেক্টেড',
      syncingCloud: 'Supabase সিঙ্ক হচ্ছে...',
      profileHeading: 'প্রোফাইল তথ্য (Supabase Profiles)',
      channelNameLabel: 'মূল চ্যানেলের নাম',
      channelNamePlaceholder: 'আপনার ইউটিউব চ্যানেলের নাম লিখুন',
      profilePhotoLabel: 'প্রোফাইল ছবি',
      uploadPhotoBtn: 'ডিভাইস থেকে ছবি আপলোড করুন',
      uploadingPhoto: 'আপলোড হচ্ছে...',
      photoHint: 'JPG, PNG, WEBP বা GIF · সর্বোচ্চ 2MB',
      photoUploaded: 'প্রোফাইল ছবি সফলভাবে আপলোড ও সংরক্ষিত হয়েছে!',
      invalidPhotoType: 'শুধুমাত্র JPG, PNG, WEBP অথবা GIF ছবি আপলোড করা যাবে।',
      invalidPhotoSize: 'ছবির সাইজ 2MB-এর বেশি হওয়া যাবে না। অনুগ্রহ করে ছোট ছবি নির্বাচন করুন।',
      saveProfileBtn: 'প্রোফাইল সংরক্ষণ করুন',
      profileSaved: 'প্রোফাইল সফলভাবে Supabase-এ আপডেট হয়েছে!',
      confirmEmailNotice:
        'অ্যাকাউন্ট তৈরি হয়েছে! সাইন ইন করার আগে আপনার ইমেইল ইনবক্সে যাওয়া কনফার্মেশন লিংকে ক্লিক করুন।',
      savedSeoProjects: 'সংরক্ষিত SEO প্রজেক্ট (Supabase)',
      thumbnailProjectsTitle: 'থাম্বনেইল প্রজেক্টস (Supabase)',
      saveThumbnailBtn: 'প্রজেক্টে সেভ',
      addThumbnailBtn: 'নতুন থাম্বনেইল প্রজেক্ট',
      savedKeywordsTitle: 'সংরক্ষিত কিওয়ার্ড রিসার্চ (Supabase)',
      saveKeywordBtn: 'সেভ করুন',
      addKeywordBtn: 'নতুন কিওয়ার্ড যোগ করুন',
      videoIdeasTab: 'ভিডিও আইডিয়া',
      videoIdeasTitle: 'ভিডিও আইডিয়া ব্যাংক (Supabase)',
      addIdeaBtn: 'নতুন ভিডিও আইডিয়া',
      saveAsIdeaBtn: 'আইডিয়ায় সেভ',
      competitorTitle: 'কম্পিটিটর অ্যানালাইসিস (Supabase)',
      addCompetitorBtn: 'কম্পিটিটর যোগ করুন',
      recentActivityTitle: 'সাম্প্রতিক অ্যাক্টিভিটি লগ (Supabase)',
      noActivityYet: 'এখনো কোনো অ্যাক্টিভিটি রেকর্ড হয়নি।',
      refreshBtn: 'রিফ্রেশ',
      saveToCloud: 'ক্লাউডে সেভ করুন',
      savedToCloud: 'সেভ হয়েছে',
    },
  },
  en: {
    appName: 'YouTube Growth Assistant',
    nav: {
      dashboard: 'Dashboard',
      seo: 'AI SEO Assistant',
      planner: 'AI Content Planner',
      tasks: 'Smart Task Manager',
      reminders: 'Smart Reminders',
      monetization: 'Monetization Tracker',
      coach: 'AI Growth Coach',
      channels: 'Manage Channels',
    },
    common: {
      demoData: 'Demo Data',
      manualData: 'Custom Data',
      connectedData: 'Live Connected',
      demoNoticeShort: 'Showing sample data for testing',
      switchChannel: 'Switch Channel',
      addChannel: 'Add Channel',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      copy: 'Copy',
      copied: 'Copied',
      generateAi: 'Generate with AI',
      generating: 'Generating...',
      loadSample: 'Load Sample',
      samplePreviewTag: 'Sample Preview',
      liveAiTag: 'AI Generated',
      search: 'Search...',
      all: 'All',
      short: 'Shorts',
      long: 'Long-form',
      pending: 'Pending',
      completed: 'Completed',
      noDataYet: 'No data yet',
      updateStats: 'Enter My Real Stats',
      close: 'Close',
      account: 'Account',
      signIn: 'Sign In / Register',
      signOut: 'Sign Out',
      guestMode: 'Local Workspace',
      savedToAccount: 'Saved to account',
      saving: 'Saving...',
      installApp: 'Install App',
      installIos: 'Install on iOS',
      offlineBanner: 'Offline Mode — Showing cached workspace data.',
    },
    dashboard: {
      title: 'Channel Overview',
      subtitle: 'Track subscribers, watch hours, monetization readiness, and daily creator priorities',
      demoBannerTitle: 'Demo Data Active — Live YouTube Analytics Not Connected Yet',
      demoBannerDesc:
        'Sample numbers are loaded so you can explore every workflow immediately. Update your real channel metrics anytime to get accurate monetization timelines and coaching.',
      enterRealStats: 'Update My Real Channel Stats',
      subscribers: 'Subscribers',
      watchHours: 'Public Watch Hours',
      shortsViews: 'Shorts Views',
      videoPerf: 'Video Performance',
      last28Days: 'Last 28 days',
      last365Days: 'Rolling 365 days',
      last90Days: 'Rolling 90 days',
      avgCtrLabel: 'Avg CTR',
      avgDurationLabel: 'Avg View Duration',
      performanceTrend: 'Channel Performance Trend',
      metricViews: 'Views',
      metricWatchHours: 'Watch Hours',
      metricSubscribers: 'New Subscribers',
      recentVideos: 'Recent Video Performance',
      colVideo: 'Video Title',
      colFormat: 'Format',
      colViews: 'Views',
      colCtr: 'CTR',
      colAvd: 'Avg Duration',
      colHours: 'Watch Hours',
      monetizationSummary: 'Monetization Progress',
      openTracker: 'Open Tracker',
      dailyTasks: 'Daily Task Summary',
      openTasks: 'All Tasks',
      upcomingReminders: 'Upcoming Reminders',
      openReminders: 'All Reminders',
      noTasksToday: 'No pending tasks scheduled for today.',
      noReminders: 'No upcoming reminders scheduled.',
      allDone: 'All daily tasks completed!',
    },
    seo: {
      title: 'AI YouTube SEO Assistant',
      subtitle: 'Generate 5 high-CTR titles, detailed descriptions, tags, hashtags, keywords, and thumbnail copy',
      topicLabel: 'Video Topic or Idea',
      topicPlaceholder: 'Enter your video topic or idea...',
      nicheLabel: 'Channel Niche',
      nichePlaceholder: 'Enter your channel niche (e.g. Education, Vlogs, Cooking, Business)',
      audienceLabel: 'Target Audience',
      audiencePlaceholder: 'e.g. Beginners, students, small business owners, general viewers',
      formatLabel: 'Video Format',
      outputLangLabel: 'Video Language',
      draftTitleLabel: 'Current Draft Title (Optional)',
      draftTitlePlaceholder: 'Paste your working title to evaluate and improve it',
      generateBtn: 'Generate SEO',
      seoScore: 'SEO Readiness Score',
      checklistTitle: 'Complete SEO Checklist',
      titlesTitle: '5 SEO-Friendly Video Titles',
      descTitle: 'Detailed Optimized Description',
      tagsTitle: 'Relevant Tags',
      hashtagsTitle: 'Hashtags',
      copyAllTags: 'Copy All Tags',
      copyHashtags: 'Copy Hashtags',
      copyFullPack: 'Copy Full SEO Pack',
      keywordsTitle: 'Keyword Research',
      colKeyword: 'Keyword',
      colIntent: 'Search Intent',
      colCompetition: 'Competition',
      colTip: 'Usage Tip',
      thumbnailsTitle: 'Thumbnail Text & Visual Ideas',
      savedHistory: 'Saved SEO Packs for This Channel',
      emptyTitle: 'Create an SEO Pack for Your Next Video',
      emptyDesc: 'Enter your video topic, language, audience, and niche above to generate titles, description, tags, and checklist.',
      successGenerated: 'AI SEO pack generated and saved successfully!',
      aiNotConfigured:
        'Live AI generation requires GEMINI_API_KEY to be configured on the server (Settings > Secrets).',
    },
    planner: {
      title: 'AI Content Planner',
      subtitle: '30-day upload calendars, daily Shorts, weekly long-form videos, and full spoken scripts',
      tabCalendar: '30-Day Calendar',
      tabScript: 'Script & Hook Studio',
      tabNiche: 'Niche Formula',
      nicheSelectLabel: 'Select Content Niche',
      customNicheLabel: 'Custom Content Niche',
      customNichePlaceholder: 'e.g. Freelancing Tips, Travel Vlogs, Fitness',
      goalLabel: 'Next 30-Day Goal (Optional)',
      goalPlaceholder: 'e.g. Reach 1,000 subscribers or grow watch hours consistently',
      generateCalendarBtn: 'Generate 30-Day Calendar',
      dayPrefix: 'Day',
      dailyShortsCount: 'Shorts',
      weeklyLongCount: 'Long-form',
      addToTasks: 'Add to Tasks',
      addedToTasks: 'Added to Tasks',
      writeScript: 'Write Script',
      topicLabel: 'Topic',
      hookLabel: 'Opening Hook (First 5s)',
      ctaLabel: 'Call to Action (CTA)',
      keywordLabel: 'Target Keyword',
      statusLabel: 'Content Status',
      statuses: {
        planned: 'Planned',
        in_progress: 'In Progress',
        published: 'Published',
      },
      scriptTopicLabel: 'What is your video about?',
      scriptTopicPlaceholder: 'Enter a topic or pick a day from your 30-day calendar',
      toneLabel: 'Delivery Tone',
      generateScriptBtn: 'Generate AI Script',
      hooksHeading: 'Viral Hook Options (First 3–5 Seconds)',
      sectionsHeading: 'Structured Spoken Script & Timestamps',
      ctasHeading: 'Call-to-Action Options',
      visualCue: 'Visual Cue',
      nicheTitle: 'Recommended Content Mix for Your Niche',
      nicheDesc: 'Proven content pillars designed for beginners to grow consistently without burnout.',
      copyScript: 'Copy Full Script',
      successCalendar: '30-day content calendar generated successfully!',
      successScript: 'AI video script generated successfully!',
    },
    tasks: {
      title: 'Smart Task Manager',
      subtitle: 'Organize daily, weekly, and monthly uploads, thumbnails, and SEO optimization tasks',
      addTaskBtn: 'Add New Task',
      cadenceAll: 'All Cadences',
      daily: 'Daily',
      weekly: 'Weekly',
      monthly: 'Monthly',
      overdue: 'Overdue',
      categories: {
        all: 'All Categories',
        long_upload: 'Long Video Upload',
        shorts_upload: 'Shorts Upload',
        thumbnail: 'Thumbnail Creation',
        seo: 'SEO Optimization',
        scripting: 'Scripting & Planning',
        general: 'General',
      },
      priorities: {
        high: 'High',
        medium: 'Medium',
        low: 'Low',
      },
      pendingCount: 'Pending',
      overdueCount: 'Overdue',
      completedCount: 'Completed',
      uploadScheduleTitle: 'Upcoming Upload & Production Schedule',
      formTitle: 'Create Custom Task',
      editFormTitle: 'Edit Task',
      taskTitleLabel: 'Task Title',
      taskTitlePlaceholder: 'e.g. Design high-contrast thumbnail for Friday video',
      notesLabel: 'Description',
      descriptionPlaceholder: 'Add step details, reference links, or checklist notes...',
      cadenceLabel: 'Cadence',
      categoryLabel: 'Category',
      dueDateLabel: 'Date',
      dueTimeLabel: 'Time',
      priorityLabel: 'Priority',
      emptyTitle: 'No tasks match this filter',
      emptyDesc: 'Add your next Shorts upload, long video shoot, thumbnail design, or SEO check.',
      savedLocallyNotice: 'All tasks are saved persistently in browser localStorage and stay intact after page refreshes.',
      successAdded: 'Task created and saved to browser storage!',
      successUpdated: 'Task updated successfully!',
      successDeleted: 'Task removed from your list.',
    },
    reminders: {
      title: 'Smart Reminder System',
      subtitle: 'Schedule custom date & time creator alerts with browser notifications and daily checklists',
      notifHeading: 'Browser Notification Permission',
      notifGranted: 'Enabled — You will receive browser alerts when reminders are due.',
      notifDefault: 'Enable browser notifications to get alerted right on time.',
      notifDenied: 'Browser notifications are blocked. In-app reminder banners will still alert you.',
      notifUnsupported: 'Native browser notifications are unavailable here; in-app alerts remain active.',
      enableNotifBtn: 'Enable Notifications',
      testNotifBtn: 'Send Test Alert',
      addReminderBtn: 'New Reminder',
      formTitle: 'Schedule Custom Reminder',
      remTitleLabel: 'Reminder Title',
      remTitlePlaceholder: 'e.g. Publish evening Short and pin top comment',
      remNoteLabel: 'Reminder Note',
      remDateLabel: 'Date',
      remTimeLabel: 'Time',
      remRepeatLabel: 'Repeat',
      remCatLabel: 'Category',
      repeats: {
        none: 'One-time',
        daily: 'Daily',
        weekly: 'Weekly',
      },
      categories: {
        upload: 'Video Upload',
        thumbnail: 'Thumbnail',
        seo: 'SEO Check',
        analytics: 'Analytics Review',
        general: 'General',
      },
      upcomingHeading: 'Scheduled Reminders',
      dailyChecklistHeading: 'Daily Creator Checklist',
      snooze15: 'Snooze 15m',
      markDone: 'Done',
      dueNow: 'Due now',
      emptyTitle: 'No reminders scheduled',
      emptyDesc: 'Create a custom date & time reminder to stay consistent with your upload rhythm.',
    },
    monetization: {
      title: 'Monetization Tracker',
      subtitle: 'Monitor YouTube Partner Program (YPP) eligibility, progress milestones, and tailored growth strategy',
      tier1Title: 'Tier 1: Fan Funding & Shopping Access',
      tier1Desc: '500 subscribers + 3 public uploads in 90 days and (3,000 watch hours OR 3M Shorts views)',
      tier2Title: 'Tier 2: Full Ad Revenue (YouTube Partner Program)',
      tier2Desc: '1,000 subscribers and (4,000 public watch hours in 365 days OR 10M Shorts views in 90 days)',
      subscribersReq: 'Subscribers',
      watchHoursReq: 'Public Watch Hours (365d)',
      shortsReq: 'Eligible Shorts Views (90d)',
      uploadsReq: 'Public Uploads (90d)',
      remaining: 'remaining',
      reached: 'Goal reached',
      requirementsTitle: 'Beginner Guide to YouTube Monetization Requirements',
      strategyTitle: 'Personalized AI Monetization Strategy',
      generateStrategyBtn: 'Generate Strategy for This Channel',
      estimatedTimeline: 'Estimated Timeline',
      recommendedPath: 'Recommended Path',
      weeklyActionPlan: 'Weekly Action Plan',
      quickWins: 'Fastest Quick Wins',
      paths: {
        watch_hours: 'Long-Form Watch Hours Path',
        shorts_views: 'Shorts Discovery Path',
        hybrid: 'Hybrid Shorts + Long-Form Path',
      },
    },
    coach: {
      title: 'AI Growth Coach',
      subtitle: 'Analyze your channel, uncover content gaps, and follow beginner-friendly weekly actions',
      demoContextWarning:
        'Currently analyzing Demo Data. Update your real channel metrics in Manage Channels for personalized advice based on live numbers.',
      focusLabel: 'Specific question or challenge (Optional)',
      focusPlaceholder: 'e.g. My impressions are growing but CTR is stuck around 4% — what should I fix?',
      runAuditBtn: 'Run AI Channel Audit',
      nextBestActions: 'Next Best Actions',
      contentGaps: 'Content Gaps in Your Niche',
      improvements: 'Targeted Improvements',
      beginnerGuidance: 'Beginner Step-by-Step Guidance',
      addActionToTasks: 'Add to Tasks',
      chatTitle: 'Ask Your AI Growth Coach',
      chatPlaceholder: 'Ask any question about growing your channel...',
      sendBtn: 'Send',
      quickPrompts: [
        'How can I reach my first 1,000 subscribers fastest?',
        'How do I convert Shorts viewers into long-form watch hours?',
        'Give me 3 simple rules to raise thumbnail CTR',
      ],
    },
    channels: {
      title: 'Multi-Channel Management',
      subtitle: 'Manage multiple YouTube channels in one workspace — each with isolated analytics, SEO history, tasks, reminders, and calendars',
      addChannelBtn: 'Add New Channel',
      activeLabel: 'Active Channel',
      switchBtn: 'Switch to Channel',
      editStatsBtn: 'Edit Channel & Stats',
      deleteBtn: 'Delete',
      deleteConfirm: 'Are you sure you want to delete this channel and its data?',
      formAddTitle: 'Add a YouTube Channel',
      formEditTitle: 'Edit Channel Details & Metrics',
      nameLabel: 'Channel Name',
      handleLabel: 'Channel Handle (e.g. @MyChannel)',
      nicheLabel: 'Channel Niche',
      langLabel: 'Content Language',
      descLabel: 'Short Description',
      sourceLabel: 'Data Source Mode',
      sourceDemo: 'Demo Sample Data (for testing)',
      sourceManual: 'My Real Channel Metrics (manual entry)',
      subsLabel: 'Subscribers',
      watchHoursLabel: 'Public Watch Hours (365d)',
      shortsViewsLabel: 'Shorts Views (90d)',
      uploads90Label: 'Public Uploads (last 90d)',
      ctrLabel: 'Average CTR (%)',
      avdLabel: 'Avg View Duration (e.g. 4:15)',
      isolatedNotice: 'Each channel maintains completely separate analytics, SEO results, reminders, tasks, and 30-day calendars.',
    },
    auth: {
      modalTitle: 'Creator Account',
      modalSubtitle: 'Sign in or create a free account to securely persist all your channels, tasks, and calendars.',
      loginTab: 'Sign In',
      registerTab: 'Create Account',
      nameLabel: 'Full Name',
      emailLabel: 'Email Address',
      passwordLabel: 'Password (min 8 characters)',
      loginBtn: 'Sign In',
      registerBtn: 'Create Account',
      signedInAs: 'Signed in as',
      syncNote: 'Your projects, content calendar, video ideas, and activity sync securely to Supabase.',
      guestNote: 'Sign in with Supabase Auth to sync and persist your workspace data in the cloud.',
    },
    supabase: {
      signInPrompt: 'Sign in with your account to save and sync records to Supabase.',
      signInAction: 'Sign In',
      cloudConnected: 'Supabase Connected',
      syncingCloud: 'Syncing Supabase...',
      profileHeading: 'Creator Profile (Supabase)',
      channelNameLabel: 'Primary Channel Name',
      channelNamePlaceholder: 'Enter your YouTube channel name',
      profilePhotoLabel: 'Profile Photo',
      uploadPhotoBtn: 'Upload Photo from Device',
      uploadingPhoto: 'Uploading...',
      photoHint: 'JPG, PNG, WEBP, or GIF · Max 2MB',
      photoUploaded: 'Profile photo uploaded and saved!',
      invalidPhotoType: 'Only JPG, PNG, WEBP, or GIF images are allowed.',
      invalidPhotoSize: 'Image must be 2MB or smaller. Please choose a smaller photo.',
      saveProfileBtn: 'Save Profile',
      profileSaved: 'Profile updated in Supabase successfully!',
      confirmEmailNotice:
        'Account created! Please check your email inbox and click the confirmation link before signing in.',
      savedSeoProjects: 'Saved SEO Projects (Supabase)',
      thumbnailProjectsTitle: 'Thumbnail Projects (Supabase)',
      saveThumbnailBtn: 'Save Project',
      addThumbnailBtn: 'New Thumbnail Project',
      savedKeywordsTitle: 'Saved Keyword Research (Supabase)',
      saveKeywordBtn: 'Save',
      addKeywordBtn: 'Add Keyword',
      videoIdeasTab: 'Video Ideas',
      videoIdeasTitle: 'Video Ideas Bank (Supabase)',
      addIdeaBtn: 'New Video Idea',
      saveAsIdeaBtn: 'Save as Idea',
      competitorTitle: 'Competitor Analysis (Supabase)',
      addCompetitorBtn: 'Add Competitor',
      recentActivityTitle: 'Recent Activity Log (Supabase)',
      noActivityYet: 'No activity recorded yet.',
      refreshBtn: 'Refresh',
      saveToCloud: 'Save to Cloud',
      savedToCloud: 'Saved',
    },
  },
};
