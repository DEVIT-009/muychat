-- =====================================================================
-- Photos, videos, voice messages and files in chats.
--
-- The file itself lives in Cloudflare R2 (the Worker's FILES bucket), not in
-- the database. A message only keeps a note about it:
--   kind       text | photo | sticker | video | voice | audio | file
--   text       the message text, or the caption of a file (may be empty)
--   file_key   where the file is in R2 (null = could not be saved, e.g. over
--              20 MB, which a Telegram bot cannot download)
--   file_name, file_mime, file_size
--
-- Only the Worker writes messages (service role). The app gets a file through
-- the Worker, which first checks that the user can see that message (RLS).
-- =====================================================================

create type public.message_kind as enum ('text', 'photo', 'sticker', 'video', 'voice', 'audio', 'file');

alter table public.messages
  add column kind      public.message_kind not null default 'text',
  add column file_key  text,
  add column file_name text check (char_length(file_name) <= 255),
  add column file_mime text check (char_length(file_mime) <= 255),
  add column file_size bigint check (file_size >= 0);

-- A file message may have no text (a photo without a caption).
alter table public.messages alter column text drop not null;
alter table public.messages
  add constraint messages_text_or_file check (kind <> 'text' or text is not null),
  add constraint messages_file_only_on_files check (kind <> 'text' or file_key is null);

-- ---------------------------------------------------------------------
-- Short text for the chat list: "📷 Photo: caption", "🎤 Voice message"…
-- ---------------------------------------------------------------------

create function public.message_preview(p_kind public.message_kind, p_text text, p_file_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'text'    then p_text
    when 'photo'   then '📷 Photo'
    when 'sticker' then coalesce(p_text, '') || ' Sticker'
    when 'video'   then '🎬 Video'
    when 'voice'   then '🎤 Voice message'
    when 'audio'   then '🎵 ' || coalesce(p_file_name, 'Audio')
    when 'file'    then '📎 ' || coalesce(p_file_name, 'File')
  end
  || case when p_kind not in ('text', 'sticker') and p_text is not null then ': ' || p_text else '' end;
$$;

create or replace function public.handle_new_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set
    last_message_text   = left(trim(public.message_preview(new.kind, new.text, new.file_name)), 4096),
    last_message_sender = new.sender,
    last_message_at     = new.created_at,
    -- A customer message adds 1 unread; a shop reply means the chat was read.
    unread_count        = case when new.sender = 'customer' then unread_count + 1 else 0 end
  where id = new.conversation_id
    and (last_message_at is null or last_message_at <= new.created_at);
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- receive_customer_message: now also takes the file details.
-- ---------------------------------------------------------------------

drop function public.receive_customer_message(public.channel_type, text, text, text, text, text);

create function public.receive_customer_message(
  p_channel_type          public.channel_type,
  p_channel_external_id   text,
  p_customer_external_id  text,
  p_customer_name         text,
  p_text                  text,
  p_message_external_id   text,
  p_kind                  public.message_kind default 'text',
  p_file_key              text default null,
  p_file_name             text default null,
  p_file_mime             text default null,
  p_file_size             bigint default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel       public.channels;
  v_customer_id   uuid;
  v_conversation  uuid;
  v_message_id    uuid;
  v_name          text := left(coalesce(nullif(trim(p_customer_name), ''), 'Customer'), 200);
  v_text          text := left(nullif(trim(p_text), ''), 4096);
begin
  select * into v_channel
  from public.channels
  where type = p_channel_type and external_id = p_channel_external_id;

  if not found then
    return null;
  end if;

  if p_kind = 'text' then
    v_text := coalesce(v_text, '[empty message]');
  end if;

  -- Customer: create once; keep their name up to date.
  insert into public.customers (shop_id, channel_id, external_id, name)
  values (v_channel.shop_id, v_channel.id, p_customer_external_id, v_name)
  on conflict (channel_id, external_id) do update set name = excluded.name
  returning id into v_customer_id;

  -- Conversation: one per customer.
  insert into public.conversations (shop_id, channel_id, customer_id)
  values (v_channel.shop_id, v_channel.id, v_customer_id)
  on conflict (customer_id) do nothing;

  select id into v_conversation
  from public.conversations
  where customer_id = v_customer_id;

  -- Message: skip if this platform message was already saved.
  insert into public.messages (
    shop_id, conversation_id, sender, text, external_id,
    kind, file_key, file_name, file_mime, file_size
  )
  values (
    v_channel.shop_id, v_conversation, 'customer', v_text, p_message_external_id,
    p_kind,
    case when p_kind = 'text' then null else p_file_key end,
    left(p_file_name, 255), left(p_file_mime, 255), p_file_size
  )
  on conflict (conversation_id, external_id) do nothing
  returning id into v_message_id;

  return v_message_id;
end;
$$;

revoke execute on function public.receive_customer_message(
  public.channel_type, text, text, text, text, text, public.message_kind, text, text, text, bigint
) from public, anon, authenticated;
grant execute on function public.receive_customer_message(
  public.channel_type, text, text, text, text, text, public.message_kind, text, text, text, bigint
) to service_role;
