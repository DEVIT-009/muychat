-- =====================================================================
-- Invite staff to a shop by email.
--
-- shop_invites   a pending (or accepted) invite: shop + email + role.
--
-- Flow:
--   1. Owner/admin calls create_shop_invite() (through the Worker, which also
--      emails a sign-up link to people who have no account yet).
--   2. The invited person logs in with that email and sees get_my_invites().
--   3. They call accept_shop_invite() → they become a shop member.
--
-- shop_members has no email, so get_shop_members() returns members with
-- their email for the Team page.
-- =====================================================================

create table public.shop_invites (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references public.shops (id) on delete cascade,
  email        text not null check (
                 email = lower(trim(email))
                 and char_length(email) <= 254
                 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
               ),
  role         public.shop_role not null default 'staff' check (role in ('admin', 'staff')),
  invited_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz
);

-- One pending invite per email per shop.
create unique index shop_invites_pending_key on public.shop_invites (shop_id, email) where accepted_at is null;
create index shop_invites_email_idx on public.shop_invites (email) where accepted_at is null;

-- The logged-in user's email (lowercase), from their login token.
create function public.current_user_email()
returns text
language sql
stable
set search_path = ''
as $$
  select lower((select auth.jwt()) ->> 'email');
$$;

-- ---------------------------------------------------------------------
-- Create (or refresh) an invite. Owners/admins only.
-- Returns the invite id.
-- ---------------------------------------------------------------------
create function public.create_shop_invite(p_shop_id uuid, p_email text, p_role public.shop_role)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email  text := lower(trim(p_email));
  v_id     uuid;
begin
  if not public.has_shop_role(p_shop_id, array['owner', 'admin']::public.shop_role[]) then
    raise exception 'Only the shop owner or an admin can invite people.';
  end if;

  if p_role not in ('admin', 'staff') then
    raise exception 'You can invite people as admin or staff.';
  end if;

  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'Please enter a valid email address.';
  end if;

  if exists (
    select 1
    from public.shop_members m
    join auth.users u on u.id = m.user_id
    where m.shop_id = p_shop_id and lower(u.email) = v_email
  ) then
    raise exception 'This person is already in your team.';
  end if;

  insert into public.shop_invites (shop_id, email, role, invited_by)
  values (p_shop_id, v_email, p_role, (select auth.uid()))
  on conflict (shop_id, email) where accepted_at is null
  do update set role = excluded.role, invited_by = excluded.invited_by, created_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Invites waiting for ME (matched by my login email).
-- SECURITY DEFINER so I can see the shop name before I'm a member.
-- ---------------------------------------------------------------------
create function public.get_my_invites()
returns table (id uuid, shop_id uuid, shop_name text, role public.shop_role, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.shop_id, s.name, i.role, i.created_at
  from public.shop_invites i
  join public.shops s on s.id = i.shop_id
  where i.email = public.current_user_email()
    and i.accepted_at is null
  order by i.created_at desc;
$$;

-- Accept an invite sent to my email → I join the shop. Returns the shop id.
create function public.accept_shop_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.shop_invites;
begin
  select * into v_invite
  from public.shop_invites
  where id = p_invite_id
    and email = public.current_user_email()
    and accepted_at is null;

  if not found then
    raise exception 'This invite is no longer valid.';
  end if;

  insert into public.shop_members (shop_id, user_id, role)
  values (v_invite.shop_id, (select auth.uid()), v_invite.role)
  on conflict (shop_id, user_id) do nothing;

  update public.shop_invites set accepted_at = now() where id = v_invite.id;

  return v_invite.shop_id;
end;
$$;

-- Decline an invite sent to my email (deletes it).
create function public.decline_shop_invite(p_invite_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.shop_invites
  where id = p_invite_id
    and email = public.current_user_email()
    and accepted_at is null;
$$;

-- ---------------------------------------------------------------------
-- Team list with emails. Members of the shop only.
-- ---------------------------------------------------------------------
create function public.get_shop_members(p_shop_id uuid)
returns table (user_id uuid, email text, role public.shop_role, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from public.shop_members m
  join auth.users u on u.id = m.user_id
  where m.shop_id = p_shop_id
    and public.is_shop_member(p_shop_id)
  order by
    case m.role when 'owner' then 0 when 'admin' then 1 else 2 end,
    m.created_at;
$$;

-- Only logged-in users may call these.
revoke execute on function public.current_user_email() from public, anon;
revoke execute on function public.create_shop_invite(uuid, text, public.shop_role) from public, anon;
revoke execute on function public.get_my_invites() from public, anon;
revoke execute on function public.accept_shop_invite(uuid) from public, anon;
revoke execute on function public.decline_shop_invite(uuid) from public, anon;
revoke execute on function public.get_shop_members(uuid) from public, anon;
grant execute on function public.current_user_email() to authenticated;
grant execute on function public.create_shop_invite(uuid, text, public.shop_role) to authenticated;
grant execute on function public.get_my_invites() to authenticated;
grant execute on function public.accept_shop_invite(uuid) to authenticated;
grant execute on function public.decline_shop_invite(uuid) to authenticated;
grant execute on function public.get_shop_members(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Table access: members see their shop's invites; owners/admins cancel them.
-- Creating/accepting only through the functions above.
-- ---------------------------------------------------------------------
revoke all on public.shop_invites from anon, authenticated;
grant select, delete on public.shop_invites to authenticated;

alter table public.shop_invites enable row level security;

create policy "Members can view their shop's invites"
  on public.shop_invites for select
  to authenticated
  using ( public.is_shop_member(shop_id) );

create policy "Owners and admins can cancel invites"
  on public.shop_invites for delete
  to authenticated
  using ( public.has_shop_role(shop_id, array['owner', 'admin']::public.shop_role[]) );
