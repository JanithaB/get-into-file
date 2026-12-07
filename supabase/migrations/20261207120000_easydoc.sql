-- Contract for a new Easy.Doc project. Apply with the Supabase CLI.
-- An existing project may already have these tables; compare before running.

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz,
  updated_by uuid
);

create table if not exists public.pdf_tools (
  slug text primary key,
  enabled boolean not null default true
);

create table if not exists public.ad_slots (
  id text primary key,
  label text,
  enabled boolean not null default false,
  provider text not null default 'adsense',
  publisher_id text,
  ad_slot_id text,
  image_url text,
  destination_url text,
  alt_text text,
  updated_at timestamptz,
  updated_by uuid
);

create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  name text,
  message text not null,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  visitor_id text,
  page_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.conversion_jobs (
  id uuid primary key,
  status text not null default 'queued',
  source_key text,
  output_key text,
  error text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

insert into public.app_settings (key, value)
values ('site_name', '"Easy.Doc"'::jsonb), ('maintenance_mode', 'false'::jsonb)
on conflict (key) do nothing;

insert into public.pdf_tools (slug, enabled)
values ('merge-pdf', true)
on conflict (slug) do nothing;

insert into public.ad_slots (id, label)
values
  ('sidebar-1', 'Desktop placement 1'),
  ('sidebar-2', 'Desktop placement 2'),
  ('sidebar-3', 'Desktop placement 3'),
  ('sidebar-4', 'Desktop placement 4'),
  ('mobile-1', 'Mobile advertisement')
on conflict (id) do nothing;

alter table public.app_settings enable row level security;
alter table public.pdf_tools enable row level security;
alter table public.ad_slots enable row level security;
alter table public.user_feedback enable row level security;
alter table public.analytics_events enable row level security;
alter table public.conversion_jobs enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

create policy "public read settings" on public.app_settings for select using (true);
create policy "admin write settings" on public.app_settings for all using (public.is_admin()) with check (public.is_admin());

create policy "public read tools" on public.pdf_tools for select using (true);
create policy "admin write tools" on public.pdf_tools for all using (public.is_admin()) with check (public.is_admin());

create policy "public read enabled ads" on public.ad_slots for select using (enabled = true or public.is_admin());
create policy "admin write ads" on public.ad_slots for all using (public.is_admin()) with check (public.is_admin());

create policy "public insert feedback" on public.user_feedback for insert with check (true);
create policy "admin read feedback" on public.user_feedback for select using (public.is_admin());
create policy "admin update feedback" on public.user_feedback for update using (public.is_admin()) with check (public.is_admin());
create policy "admin delete feedback" on public.user_feedback for delete using (public.is_admin());

create policy "public insert analytics" on public.analytics_events for insert with check (true);
create policy "admin read analytics" on public.analytics_events for select using (public.is_admin());

-- conversion_jobs has no anon or user policies. The service role bypasses RLS.

create or replace function public.claim_conversion_job()
returns setof public.conversion_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  job public.conversion_jobs;
begin
  select * into job
  from public.conversion_jobs
  where status = 'queued' and expires_at > now()
  order by created_at
  for update skip locked
  limit 1;

  if not found then
    return;
  end if;

  update public.conversion_jobs
  set status = 'running', attempts = attempts + 1, updated_at = now()
  where id = job.id
  returning * into job;

  return next job;
end;
$$;

revoke all on function public.claim_conversion_job() from public;
revoke all on function public.claim_conversion_job() from anon, authenticated;
grant execute on function public.claim_conversion_job() to service_role;
