-- YouTube Growth Assistant: Full Workspace Persistence & RLS Policies
-- All tables enforce strict row-level security with user_id = auth.uid().
-- Run this migration in your Supabase SQL Editor if you want dedicated normalized tables
-- in addition to the built-in live workspace sync (user_activity + content_calendar).

-- 1. Manage Channels
create table if not exists public.channels (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_active boolean not null default false,
  youtube_channel_id text,
  name text not null,
  handle text default '',
  niche text default '',
  language text default 'Bengali',
  description text default '',
  avatar_url text,
  channel_icon_url text,
  total_views bigint,
  video_count integer,
  last_synced_at timestamptz,
  data_source text not null default 'manual',
  stats jsonb not null default '{}'::jsonb,
  performance_series jsonb not null default '{"7d":[],"28d":[],"90d":[]}'::jsonb,
  recent_videos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_channels_user_id on public.channels (user_id);

alter table public.channels enable row level security;

drop policy if exists "Users can manage own channels" on public.channels;
create policy "Users can manage own channels"
  on public.channels
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 2. Smart Task Manager
create table if not exists public.tasks (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  title text not null,
  notes text,
  cadence text not null default 'daily',
  category text not null default 'general',
  due_date text not null,
  due_time text,
  reminder_time text,
  priority text not null default 'medium',
  completed boolean not null default false,
  source text not null default 'manual',
  source_tag text,
  ai_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_tasks_user_channel on public.tasks (user_id, channel_id);

alter table public.tasks enable row level security;

drop policy if exists "Users can manage own tasks" on public.tasks;
create policy "Users can manage own tasks"
  on public.tasks
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 3. Smart Reminders
create table if not exists public.reminders (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  title text not null,
  note text default '',
  scheduled_at timestamptz not null,
  category text not null default 'upload',
  repeat text not null default 'none',
  completed boolean not null default false,
  notified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_reminders_user_channel on public.reminders (user_id, channel_id);

alter table public.reminders enable row level security;

drop policy if exists "Users can manage own reminders" on public.reminders;
create policy "Users can manage own reminders"
  on public.reminders
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 4. Monetization Tracker Strategies
create table if not exists public.monetization_strategies (
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  strategy jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, channel_id)
);

alter table public.monetization_strategies enable row level security;

drop policy if exists "Users can manage own monetization strategies" on public.monetization_strategies;
create policy "Users can manage own monetization strategies"
  on public.monetization_strategies
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 5. AI Growth Coach Reports & Chat History
create table if not exists public.growth_coach_reports (
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  report jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, channel_id)
);

alter table public.growth_coach_reports enable row level security;

drop policy if exists "Users can manage own growth coach reports" on public.growth_coach_reports;
create policy "Users can manage own growth coach reports"
  on public.growth_coach_reports
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.growth_coach_messages (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  role text not null check (role in ('user', 'coach')),
  text text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_growth_coach_messages_user_channel
  on public.growth_coach_messages (user_id, channel_id, created_at);

alter table public.growth_coach_messages enable row level security;

drop policy if exists "Users can manage own growth coach messages" on public.growth_coach_messages;
create policy "Users can manage own growth coach messages"
  on public.growth_coach_messages
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 6. AI Content Planner Saved Scripts
create table if not exists public.saved_scripts (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  calendar_item_id text,
  title text not null,
  format text not null default 'short',
  estimated_duration text not null default '',
  hooks jsonb not null default '[]'::jsonb,
  sections jsonb not null default '[]'::jsonb,
  ctas jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_saved_scripts_user_channel
  on public.saved_scripts (user_id, channel_id, created_at desc);

alter table public.saved_scripts enable row level security;

drop policy if exists "Users can manage own saved scripts" on public.saved_scripts;
create policy "Users can manage own saved scripts"
  on public.saved_scripts
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Ensure RLS on existing core tables allows full owner CRUD (user_id = auth.uid())
alter table if exists public.content_calendar enable row level security;
drop policy if exists "Users can manage own content_calendar" on public.content_calendar;
create policy "Users can manage own content_calendar"
  on public.content_calendar
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table if exists public.user_activity enable row level security;
drop policy if exists "Users can manage own user_activity" on public.user_activity;
create policy "Users can manage own user_activity"
  on public.user_activity
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
