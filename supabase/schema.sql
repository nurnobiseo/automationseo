-- AutomationSEO — Supabase schema
-- Run this once in the Supabase SQL editor (project: the shared "All saas"
-- project or a new one). Do NOT run it against a project you do not own.
-- RLS: every row belongs to one user; users can only read/write their own.

create extension if not exists "pgcrypto";

-- Profiles (one row per auth user)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- Connected websites (WordPress in v1)
create table if not exists public.websites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null,
  cms text not null default 'WordPress',
  username text,
  -- Application Password, AES-256-GCM encrypted ("iv:ciphertext:tag").
  -- NEVER store a plain-text password here.
  encrypted_app_password text,
  seo_plugin text not null default 'none',
  connected_at timestamptz not null default now(),
  unique (user_id, url)
);
alter table public.websites enable row level security;
create policy "own websites" on public.websites
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Audits (one row per audit run)
create table if not exists public.audits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  website_id uuid references public.websites(id) on delete set null,
  url text not null,
  score int not null,
  grade text not null,
  pages_crawled int not null default 0,
  issues_count int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.audits enable row level security;
create policy "own audits" on public.audits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Issues found by an audit
create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  audit_id uuid references public.audits(id) on delete cascade,
  page text not null,
  type text not null,
  category text not null,
  severity text not null,
  detail text not null,
  fix_type text not null,
  suggested_fix text,
  status text not null default 'open',
  created_at timestamptz not null default now()
);
alter table public.issues enable row level security;
create policy "own issues" on public.issues
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Fixes applied (and rolled back) — beforeValue enables rollback
create table if not exists public.fixes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  website_id uuid references public.websites(id) on delete set null,
  issue_id uuid references public.issues(id) on delete set null,
  page text not null,
  fix_type text not null,
  before_value text,
  after_value text,
  status text not null default 'applied_unverified',
  verified_at timestamptz,
  rolled_back_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.fixes enable row level security;
create policy "own fixes" on public.fixes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- AI settings (user's own OpenAI key, AES-256-GCM encrypted at rest).
-- The key is stored encrypted; the app never shows it in full.
create table if not exists public.ai_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  provider text not null default 'openai',
  encrypted_key text not null,
  model text not null default 'gpt-4o-mini',
  updated_at timestamptz not null default now()
);
alter table public.ai_settings enable row level security;
create policy "own ai_settings" on public.ai_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Auth redirect URLs to add in Supabase (Authentication → URL Configuration):
--   Site URL: https://<your-vercel-domain>
--   Redirect URLs: https://<your-vercel-domain>/**
