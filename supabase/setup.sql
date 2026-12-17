-- Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  cv jsonb not null check (pg_column_size(cv) < 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.resumes enable row level security;

revoke all on public.resumes from anon;
grant select, insert, update, delete on public.resumes to authenticated;

drop policy if exists "Users manage their own resumes" on public.resumes;
create policy "Users manage their own resumes" on public.resumes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists resumes_user_updated on public.resumes (user_id, updated_at desc);
