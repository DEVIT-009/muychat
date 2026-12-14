-- =====================================================================
-- Changing member roles safely
--
-- 1. App users may only change a member's ROLE (not move rows to another
--    user or shop). The existing RLS update policy still decides who:
--    owners change anyone; admins change admins/staff, never owners.
-- 2. App users can no longer insert into shop_members directly. People join
--    only through create_shop() or accept_shop_invite() (both SECURITY
--    DEFINER), so nobody is added to a shop without accepting an invite.
-- 3. Every shop keeps at least one owner: the last owner can't be demoted,
--    removed, or leave. (Deleting the whole shop, or deleting the user's
--    account, is still allowed.)
-- =====================================================================

revoke insert, update on public.shop_members from authenticated;
grant update (role) on public.shop_members to authenticated;

create function public.keep_one_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only matters when an owner stops being an owner.
  if old.role <> 'owner' or (tg_op = 'UPDATE' and new.role = 'owner') then
    return coalesce(new, old);
  end if;

  -- The shop or the user's account is being deleted: allow it.
  if not exists (select 1 from public.shops where id = old.shop_id)
     or not exists (select 1 from auth.users where id = old.user_id) then
    return coalesce(new, old);
  end if;

  if not exists (
    select 1 from public.shop_members
    where shop_id = old.shop_id
      and role = 'owner'
      and user_id <> old.user_id
  ) then
    raise exception 'A shop needs at least one owner. Make someone else an owner first.';
  end if;

  return coalesce(new, old);
end;
$$;

revoke execute on function public.keep_one_owner() from public, anon, authenticated;

create trigger keep_one_owner
  before update of role or delete on public.shop_members
  for each row execute function public.keep_one_owner();
