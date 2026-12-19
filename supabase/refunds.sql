-- 7-day money-back guarantee. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to run again. Run payments.sql first if you have not.
alter table public.payments
  add column if not exists refund_status text check (refund_status in ('pending', 'done')),
  add column if not exists refund_started_at timestamptz,
  add column if not exists refund_id text,
  add column if not exists refunded_at timestamptz;

-- Reserves a refund. Locks the purchase row, so two clicks can never refund twice.
create or replace function public.begin_refund(uid uuid, order_ref text, window_days int, max_refunds int) returns text
language plpgsql as $$
declare p public.payments;
begin
  select * into p from public.payments where ref = order_ref and user_id = uid for update;
  if not found then return 'not_found'; end if;
  if p.refund_status = 'done' then return 'already'; end if;
  -- A refund that started but never finished (server crashed) can be retried after 5 minutes.
  if p.refund_status = 'pending' and p.refund_started_at > now() - interval '5 minutes' then return 'already'; end if;
  if p.created_at < now() - make_interval(days => window_days) then return 'expired'; end if;
  if (select count(*) from public.payments where user_id = uid and refund_status = 'done') >= max_refunds then return 'limit'; end if;
  update public.payments set refund_status = 'pending', refund_started_at = now() where ref = order_ref;
  return 'ok';
end $$;

-- Called after Razorpay accepted the refund: records it and takes this purchase's resumes back.
create or replace function public.finish_refund(uid uuid, order_ref text, refund text) returns void
language plpgsql as $$
declare p public.payments;
begin
  update public.payments set refund_status = 'done', refund_id = refund, refunded_at = now()
    where ref = order_ref and user_id = uid and refund_status = 'pending' returning * into p;
  if not found then return; end if;
  update public.credits set balance = greatest(balance - p.credits, 0) where user_id = uid;
end $$;

-- Called when Razorpay could not refund: releases the reservation so the customer can try again.
create or replace function public.abort_refund(uid uuid, order_ref text) returns void
language sql as $$
  update public.payments set refund_status = null, refund_started_at = null
    where ref = order_ref and user_id = uid and refund_status = 'pending';
$$;

revoke execute on function public.begin_refund(uuid, text, int, int), public.finish_refund(uuid, text, text), public.abort_refund(uuid, text) from public, anon, authenticated;
grant execute on function public.begin_refund(uuid, text, int, int), public.finish_refund(uuid, text, text), public.abort_refund(uuid, text) to service_role;
