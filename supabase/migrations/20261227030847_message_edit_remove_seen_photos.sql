-- =====================================================================
-- Profile photos, edit / remove a sent message, and "seen".
--
-- All new columns are written by the Worker only (service role). App users
-- can read them (RLS: their own shops), but have no update grant on them.
-- =====================================================================

-- Profile photo: a copy in R2 (links from Facebook expire).
-- avatar_checked_at: when we last asked the platform (null = never).
alter table public.customers
  add column avatar_key        text,
  add column avatar_checked_at timestamptz;

-- The customer has seen every shop message sent up to this moment.
-- Facebook tells us (message_reads). Telegram has nothing like it for bots.
alter table public.conversations
  add column customer_seen_at timestamptz;

-- A removed message keeps its row, so staff see that something was removed.
-- Its text and file are erased.
--   removed_for_everyone  true = also deleted in the customer's chat
--                         false = only in MuyChat, the customer still has it
alter table public.messages
  add column edited_at            timestamptz,
  add column removed_at           timestamptz,
  add column removed_by           uuid references auth.users (id) on delete set null,
  add column removed_for_everyone boolean not null default false,
  drop constraint messages_text_or_file,
  add constraint messages_text_or_file
    check (kind <> 'text' or text is not null or removed_at is not null),
  add constraint messages_removed_is_empty
    check (removed_at is null or (text is null and file_key is null and file_name is null));

-- ---------------------------------------------------------------------
-- When the newest message of a chat is edited or removed (or its time is
-- corrected), the chat list must show that too.
-- ---------------------------------------------------------------------

create function public.handle_changed_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set
    last_message_text = case
      when new.removed_at is not null then '🚫 Message removed'
      else left(trim(public.message_preview(new.kind, new.text, new.file_name)), 4096)
    end,
    last_message_at = new.created_at
  where id = new.conversation_id
    and last_message_at = old.created_at
    and last_message_sender = new.sender;
  return null;
end;
$$;

revoke execute on function public.handle_changed_message() from public, anon, authenticated;

create trigger on_message_changed
  after update of text, removed_at, created_at on public.messages
  for each row execute function public.handle_changed_message();
