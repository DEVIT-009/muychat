-- =====================================================================
-- Plans (Plus / Pro), DEMO payments
--
-- A plan belongs to a person and covers the shops they OWN. Staff and admins
-- don't pay: they can work in a shop when its owner has a plan.
--
-- There is no real payment yet. activate_demo_plan() lets anyone switch on a
-- plan for free, and the app (not RLS) blocks the chats without one.
-- Before going live: replace it with a plan saved by the Worker after a real
-- payment, delete rows with is_demo = true, and check plans in RLS too.
-- =====================================================================

create type public.plan_name as enum ('plus', 'pro');

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan public.plan_name not null,
  is_demo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

-- People see only their own plan. Nobody writes to the table directly.
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
grant all on public.subscriptions to service_role;

create policy "People can see their own plan"
  on public.subscriptions for select
  to authenticated
  using (user_id = (select auth.uid()));

-- DEMO: choose or change my plan without paying.
create function public.activate_demo_plan(p_plan public.plan_name)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then
    raise exception 'Please log in first.';
  end if;

  insert into public.subscriptions (user_id, plan)
  values (v_me, p_plan)
  on conflict (user_id) do update
    set plan = excluded.plan, is_demo = true, updated_at = now();
end;
$$;

revoke execute on function public.activate_demo_plan(public.plan_name) from public, anon;
grant execute on function public.activate_demo_plan(public.plan_name) to authenticated;

-- The plan of each shop I'm in (= its owner's plan). Shops without one are left out.
create function public.get_my_shop_plans()
returns table (shop_id uuid, plan public.plan_name)
language sql
stable
security definer
set search_path = ''
as $$
  select me.shop_id, s.plan
  from public.shop_members me
  join public.shop_members o on o.shop_id = me.shop_id and o.role = 'owner'
  join public.subscriptions s on s.user_id = o.user_id
  where me.user_id = (select auth.uid());
$$;

revoke execute on function public.get_my_shop_plans() from public, anon;
grant execute on function public.get_my_shop_plans() to authenticated;
