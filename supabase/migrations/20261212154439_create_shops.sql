-- =====================================================================
-- Shops and shop members (staff)
--
-- shops         one row per shop
-- shop_members  which user works in which shop, and their role
--
-- Rules (RLS):
--   - You only see shops you are a member of.
--   - You only see the members of your own shops.
--   - Owners/admins manage members; only owners can add/remove owners.
--   - Owners/admins can rename the shop; only owners can delete it.
--   - New shops are created with create_shop(), which makes you the owner.
-- =====================================================================

create type public.shop_role as enum ('owner', 'admin', 'staff');

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table public.shops (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(trim(name)) between 1 and 100),
  created_at  timestamptz not null default now()
);

create table public.shop_members (
  shop_id     uuid not null references public.shops (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.shop_role not null default 'staff',
  created_at  timestamptz not null default now(),
  primary key (shop_id, user_id)
);

-- Fast lookup of "which shops is this user in?"
create index shop_members_user_id_idx on public.shop_members (user_id);

-- ---------------------------------------------------------------------
-- Helper functions
-- SECURITY DEFINER so they can read shop_members without triggering
-- the shop_members RLS policies again (avoids infinite recursion).
-- ---------------------------------------------------------------------

-- Is the current user a member of this shop (any role)?
create function public.is_shop_member(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shop_members
    where shop_id = p_shop_id
      and user_id = (select auth.uid())
  );
$$;

-- Does the current user have one of these roles in this shop?
create function public.has_shop_role(p_shop_id uuid, p_roles public.shop_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shop_members
    where shop_id = p_shop_id
      and user_id = (select auth.uid())
      and role = any (p_roles)
  );
$$;

-- Create a shop and make the current user its owner, in one step.
create function public.create_shop(p_name text)
returns public.shops
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop public.shops;
begin
  if (select auth.uid()) is null then
    raise exception 'You must be logged in to create a shop';
  end if;

  insert into public.shops (name)
  values (trim(p_name))
  returning * into v_shop;

  insert into public.shop_members (shop_id, user_id, role)
  values (v_shop.id, (select auth.uid()), 'owner');

  return v_shop;
end;
$$;

-- Only logged-in users may call these functions.
revoke execute on function public.is_shop_member(uuid) from public, anon;
revoke execute on function public.has_shop_role(uuid, public.shop_role[]) from public, anon;
revoke execute on function public.create_shop(text) from public, anon;
grant execute on function public.is_shop_member(uuid) to authenticated;
grant execute on function public.has_shop_role(uuid, public.shop_role[]) to authenticated;
grant execute on function public.create_shop(text) to authenticated;

-- ---------------------------------------------------------------------
-- Table access: logged-in users only (RLS below decides which rows)
-- ---------------------------------------------------------------------

revoke all on public.shops from anon;
revoke all on public.shop_members from anon;
grant select, update, delete on public.shops to authenticated;          -- insert only via create_shop()
grant select, insert, update, delete on public.shop_members to authenticated;

alter table public.shops enable row level security;
alter table public.shop_members enable row level security;

-- ---------------------------------------------------------------------
-- RLS: shops
-- ---------------------------------------------------------------------

create policy "Members can view their shops"
  on public.shops for select
  to authenticated
  using ( public.is_shop_member(id) );

create policy "Owners and admins can rename their shop"
  on public.shops for update
  to authenticated
  using ( public.has_shop_role(id, array['owner', 'admin']::public.shop_role[]) )
  with check ( public.has_shop_role(id, array['owner', 'admin']::public.shop_role[]) );

create policy "Owners can delete their shop"
  on public.shops for delete
  to authenticated
  using ( public.has_shop_role(id, array['owner']::public.shop_role[]) );

-- ---------------------------------------------------------------------
-- RLS: shop_members
-- ---------------------------------------------------------------------

create policy "Members can view members of their shops"
  on public.shop_members for select
  to authenticated
  using ( public.is_shop_member(shop_id) );

-- Owners can add anyone (any role). Admins can add admins/staff, not owners.
create policy "Owners and admins can add members"
  on public.shop_members for insert
  to authenticated
  with check (
    public.has_shop_role(shop_id, array['owner']::public.shop_role[])
    or (
      public.has_shop_role(shop_id, array['admin']::public.shop_role[])
      and role <> 'owner'
    )
  );

-- Same rule for changing roles: admins can never touch or create owners.
create policy "Owners and admins can change member roles"
  on public.shop_members for update
  to authenticated
  using (
    public.has_shop_role(shop_id, array['owner']::public.shop_role[])
    or (
      public.has_shop_role(shop_id, array['admin']::public.shop_role[])
      and role <> 'owner'
    )
  )
  with check (
    public.has_shop_role(shop_id, array['owner']::public.shop_role[])
    or (
      public.has_shop_role(shop_id, array['admin']::public.shop_role[])
      and role <> 'owner'
    )
  );

-- Owners/admins remove members (admins cannot remove owners).
-- Anyone can leave a shop by removing themselves.
create policy "Owners and admins can remove members; anyone can leave"
  on public.shop_members for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_shop_role(shop_id, array['owner']::public.shop_role[])
    or (
      public.has_shop_role(shop_id, array['admin']::public.shop_role[])
      and role <> 'owner'
    )
  );
