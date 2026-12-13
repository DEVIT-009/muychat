-- =====================================================================
-- Chats: channels, customers, conversations, messages
--
-- channels       a shop's connected account (Telegram bot, Facebook Page, Instagram)
-- customers      a person who messages the shop on one channel
-- conversations  one chat between the shop and a customer
-- messages       each message in a conversation
--
-- Every table has shop_id. Composite foreign keys make sure a row can only
-- point at rows of the SAME shop (e.g. a message can't land in another
-- shop's conversation).
--
-- Rules (RLS):
--   - Shop members see only their own shop's chats.
--   - Members can send messages (as 'shop', as themselves) and mark chats read.
--   - Owners/admins manage channels.
--   - Customer messages are written by the webhook server (service role,
--     bypasses RLS), not by the app.
-- =====================================================================

create type public.channel_type as enum ('telegram', 'facebook', 'instagram');
create type public.message_sender as enum ('customer', 'shop');

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table public.channels (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references public.shops (id) on delete cascade,
  type         public.channel_type not null,
  name         text not null check (char_length(trim(name)) between 1 and 100),
  external_id  text,                       -- bot id / page id on that platform
  created_at   timestamptz not null default now(),
  unique (id, shop_id),
  unique (type, external_id)              -- one platform account → one shop
);

create table public.customers (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null,
  channel_id   uuid not null,
  external_id  text not null,              -- the customer's id on that platform
  name         text not null check (char_length(name) between 1 and 200),
  created_at   timestamptz not null default now(),
  unique (id, shop_id),
  unique (channel_id, external_id),
  foreign key (channel_id, shop_id) references public.channels (id, shop_id) on delete cascade
);

create table public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  shop_id              uuid not null,
  channel_id           uuid not null,
  customer_id          uuid not null unique,   -- one chat per customer
  unread_count         integer not null default 0 check (unread_count >= 0),
  last_message_text    text,
  last_message_sender  public.message_sender,
  last_message_at      timestamptz,
  created_at           timestamptz not null default now(),
  unique (id, shop_id),
  foreign key (channel_id, shop_id) references public.channels (id, shop_id) on delete cascade,
  foreign key (customer_id, shop_id) references public.customers (id, shop_id) on delete cascade
);

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  shop_id          uuid not null,
  conversation_id  uuid not null,
  sender           public.message_sender not null,
  sender_user_id   uuid references auth.users (id) on delete set null,  -- staff who sent it
  text             text not null check (char_length(trim(text)) between 1 and 4096),
  created_at       timestamptz not null default now(),
  foreign key (conversation_id, shop_id) references public.conversations (id, shop_id) on delete cascade
);

create index channels_shop_id_idx on public.channels (shop_id);
create index customers_shop_id_idx on public.customers (shop_id);
create index conversations_shop_last_idx on public.conversations (shop_id, last_message_at desc);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at);

-- ---------------------------------------------------------------------
-- Keep the conversation's "last message" and unread count up to date.
-- SECURITY DEFINER: staff can't update these columns directly.
-- ---------------------------------------------------------------------

create function public.handle_new_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set
    last_message_text   = new.text,
    last_message_sender = new.sender,
    last_message_at     = new.created_at,
    -- A customer message adds 1 unread; a shop reply means the chat was read.
    unread_count        = case when new.sender = 'customer' then unread_count + 1 else 0 end
  where id = new.conversation_id
    and (last_message_at is null or last_message_at <= new.created_at);
  return null;
end;
$$;

revoke execute on function public.handle_new_message() from public, anon, authenticated;

create trigger on_message_inserted
  after insert on public.messages
  for each row execute function public.handle_new_message();

-- ---------------------------------------------------------------------
-- Table access: logged-in users only (RLS below decides which rows)
-- ---------------------------------------------------------------------

revoke all on public.channels, public.customers, public.conversations, public.messages from anon;
revoke all on public.channels, public.customers, public.conversations, public.messages from authenticated;

grant select, insert, update, delete on public.channels to authenticated;
grant select on public.customers to authenticated;
grant update (name) on public.customers to authenticated;            -- staff can rename a customer
grant select on public.conversations to authenticated;
grant update (unread_count) on public.conversations to authenticated; -- mark as read
grant select on public.messages to authenticated;
grant insert (conversation_id, shop_id, sender, sender_user_id, text) on public.messages to authenticated;

alter table public.channels enable row level security;
alter table public.customers enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- ---------------------------------------------------------------------
-- RLS: channels
-- ---------------------------------------------------------------------

create policy "Members can view their shop's channels"
  on public.channels for select
  to authenticated
  using ( public.is_shop_member(shop_id) );

create policy "Owners and admins can add channels"
  on public.channels for insert
  to authenticated
  with check ( public.has_shop_role(shop_id, array['owner', 'admin']::public.shop_role[]) );

create policy "Owners and admins can edit channels"
  on public.channels for update
  to authenticated
  using ( public.has_shop_role(shop_id, array['owner', 'admin']::public.shop_role[]) )
  with check ( public.has_shop_role(shop_id, array['owner', 'admin']::public.shop_role[]) );

create policy "Owners and admins can remove channels"
  on public.channels for delete
  to authenticated
  using ( public.has_shop_role(shop_id, array['owner', 'admin']::public.shop_role[]) );

-- ---------------------------------------------------------------------
-- RLS: customers
-- ---------------------------------------------------------------------

create policy "Members can view their shop's customers"
  on public.customers for select
  to authenticated
  using ( public.is_shop_member(shop_id) );

create policy "Members can rename their shop's customers"
  on public.customers for update
  to authenticated
  using ( public.is_shop_member(shop_id) )
  with check ( public.is_shop_member(shop_id) );

-- ---------------------------------------------------------------------
-- RLS: conversations
-- ---------------------------------------------------------------------

create policy "Members can view their shop's conversations"
  on public.conversations for select
  to authenticated
  using ( public.is_shop_member(shop_id) );

create policy "Members can mark their shop's conversations read"
  on public.conversations for update
  to authenticated
  using ( public.is_shop_member(shop_id) )
  with check ( public.is_shop_member(shop_id) );

-- ---------------------------------------------------------------------
-- RLS: messages
-- ---------------------------------------------------------------------

create policy "Members can view their shop's messages"
  on public.messages for select
  to authenticated
  using ( public.is_shop_member(shop_id) );

-- Staff send only as 'shop' and only as themselves.
create policy "Members can send messages as the shop"
  on public.messages for insert
  to authenticated
  with check (
    public.is_shop_member(shop_id)
    and sender = 'shop'
    and sender_user_id = (select auth.uid())
  );
