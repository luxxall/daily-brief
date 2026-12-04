-- ============================================================================
-- 001_initial_schema.sql
-- Initial schema for Daily Brief (digests & digest_items) with indexes and RLS
-- ============================================================================

-- 1. Table: digests (one record per calendar day)
create table if not exists public.digests (
  id uuid primary key default gen_random_uuid(),
  digest_date date not null unique,
  summary_intro text not null,
  items_count integer not null default 0 check (items_count >= 0),
  sources_processed integer not null default 0 check (sources_processed >= 0),
  model_used text not null,
  created_at timestamptz not null default now()
);

comment on table public.digests is 'Dzienne wydania podsumowań wiadomości (jedno wydanie na dzień).';

-- 2. Table: digest_items (individual news cards belonging to a digest)
create table if not exists public.digest_items (
  id uuid primary key default gen_random_uuid(),
  digest_id uuid not null references public.digests(id) on delete cascade,
  category text not null,
  title text not null,
  lead text not null,
  key_points jsonb not null default '[]'::jsonb check (jsonb_typeof(key_points) = 'array'),
  priority integer not null check (priority between 1 and 5),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  created_at timestamptz not null default now()
);

comment on table public.digest_items is 'Karty wiadomości należące do konkretnego wydania dziennego.';
comment on column public.digest_items.key_points is 'Tablica JSON 3-4 krótkich punktów kluczowych.';
comment on column public.digest_items.sources is 'Tablica JSON obiektów {title, url, source_name, type}.';

-- 3. Indexes
create index if not exists idx_digests_digest_date_desc
  on public.digests (digest_date desc);

create index if not exists idx_digest_items_digest_id_priority_desc
  on public.digest_items (digest_id, priority desc);

-- 4. Row Level Security (RLS)
-- With RLS enabled, Postgres denies all operations by default unless allowed by a policy.
alter table public.digests enable row level security;
alter table public.digest_items enable row level security;

-- Public read access for anon and authenticated roles
create policy "Public read access for digests"
  on public.digests
  for select
  to anon, authenticated
  using (true);

create policy "Public read access for digest_items"
  on public.digest_items
  for select
  to anon, authenticated
  using (true);

-- Explicit write policies restricted strictly to service_role
create policy "Service role insert digests"
  on public.digests
  for insert
  to service_role
  with check (true);

create policy "Service role update digests"
  on public.digests
  for update
  to service_role
  using (true)
  with check (true);

create policy "Service role delete digests"
  on public.digests
  for delete
  to service_role
  using (true);

create policy "Service role insert digest_items"
  on public.digest_items
  for insert
  to service_role
  with check (true);

create policy "Service role update digest_items"
  on public.digest_items
  for update
  to service_role
  using (true)
  with check (true);

create policy "Service role delete digest_items"
  on public.digest_items
  for delete
  to service_role
  using (true);
