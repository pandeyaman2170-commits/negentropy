-- Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.credits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance int not null default 1 check (balance >= 0),   -- 1 free resume
  analyses_day date not null default current_date,
  analyses int not null default 0
);

create table if not exists public.payments (
  ref text primary key,                                   -- provider order id; makes granting idempotent
  user_id uuid references auth.users (id) on delete set null,
  provider text not null,
  pack text not null,
  credits int not null,
  created_at timestamptz not null default now()
);

alter table public.credits enable row level security;
alter table public.payments enable row level security;
-- No policies on purpose: only the server (secret key) may touch these tables.
revoke all on public.credits, public.payments from anon, authenticated;
grant all on public.credits, public.payments to service_role;

create or replace function public.get_credits(uid uuid) returns int
language sql as $$
  insert into public.credits (user_id) values (uid) on conflict do nothing;
  select balance from public.credits where user_id = uid;
$$;

create or replace function public.use_credit(uid uuid) returns boolean
language plpgsql as $$
begin
  insert into public.credits (user_id) values (uid) on conflict do nothing;
  update public.credits set balance = balance - 1 where user_id = uid and balance > 0;
  return found;
end $$;

create or replace function public.return_credit(uid uuid) returns void
language sql as $$
  update public.credits set balance = balance + 1 where user_id = uid;
$$;

create or replace function public.use_analysis(uid uuid, daily_limit int) returns boolean
language plpgsql as $$
begin
  insert into public.credits (user_id) values (uid) on conflict do nothing;
  update public.credits
    set analyses = case when analyses_day = current_date then analyses + 1 else 1 end,
        analyses_day = current_date
    where user_id = uid and (analyses_day <> current_date or analyses < daily_limit);
  return found;
end $$;

create or replace function public.grant_credits(uid uuid, order_ref text, pay_provider text, pack_id text, amount int) returns boolean
language plpgsql as $$
begin
  insert into public.payments (ref, user_id, provider, pack, credits)
    values (order_ref, uid, pay_provider, pack_id, amount) on conflict do nothing;
  if not found then return false; end if;                 -- this payment was already credited
  insert into public.credits (user_id) values (uid) on conflict do nothing;
  update public.credits set balance = balance + amount where user_id = uid;
  return true;
end $$;

revoke execute on function public.get_credits(uuid), public.use_credit(uuid), public.return_credit(uuid),
  public.use_analysis(uuid, int), public.grant_credits(uuid, text, text, text, int) from public, anon, authenticated;
grant execute on function public.get_credits(uuid), public.use_credit(uuid), public.return_credit(uuid),
  public.use_analysis(uuid, int), public.grant_credits(uuid, text, text, text, int) to service_role;
