-- =====================================================================
-- One owner per shop
--
-- A shop has exactly one owner. To give the shop to someone else, the owner
-- calls transfer_shop_ownership(): the new person becomes owner and the old
-- owner becomes admin, in one step. Nobody can make an owner any other way.
-- (keep_one_owner, from member_roles, still stops the owner from leaving or
-- stepping down without handing over.)
-- =====================================================================

-- 1. Fix shops that have more than one owner today: the earliest owner stays
--    owner, the others become admins.
update public.shop_members m
set role = 'admin'
where m.role = 'owner'
  and exists (
    select 1 from public.shop_members first
    where first.shop_id = m.shop_id
      and first.role = 'owner'
      and (first.created_at, first.user_id) < (m.created_at, m.user_id)
  );

-- 2. At most one owner per shop. Checked at the end of each transaction, so a
--    hand-over can promote the new owner first and demote the old one after.
alter table public.shop_members
  add constraint one_owner_per_shop
  exclude using btree (shop_id with =) where (role = 'owner')
  deferrable initially deferred;

-- 3. Changing roles in the app: never to or from owner.
--    Owners change admins/staff; admins change admins/staff.
drop policy "Owners and admins can change member roles" on public.shop_members;

create policy "Owners and admins can change admin and staff roles"
  on public.shop_members for update
  to authenticated
  using (
    role <> 'owner'
    and public.has_shop_role(shop_id, array['owner', 'admin']::public.shop_role[])
  )
  with check (
    role <> 'owner'
    and public.has_shop_role(shop_id, array['owner', 'admin']::public.shop_role[])
  );

-- 4. Hand the shop over to another member. Only the current owner can do it.
create function public.transfer_shop_ownership(p_shop_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if not public.has_shop_role(p_shop_id, array['owner']::public.shop_role[]) then
    raise exception 'Only the shop owner can hand over the shop.';
  end if;

  if p_new_owner_id = v_me then
    raise exception 'You are already the owner.';
  end if;

  update public.shop_members
  set role = 'owner'
  where shop_id = p_shop_id and user_id = p_new_owner_id;

  if not found then
    raise exception 'This person is not in the team.';
  end if;

  update public.shop_members
  set role = 'admin'
  where shop_id = p_shop_id and user_id = v_me;
end;
$$;

revoke execute on function public.transfer_shop_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_shop_ownership(uuid, uuid) to authenticated;
