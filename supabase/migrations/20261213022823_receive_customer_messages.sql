-- =====================================================================
-- Receive a customer message from a channel (Telegram now; Facebook and
-- Instagram later). Called ONLY by the bot server (service role).
--
-- messages.external_id  the message id on the platform, so the same message
--                       is never saved twice (Telegram retries webhooks).
-- =====================================================================

alter table public.messages add column external_id text;
alter table public.messages
  add constraint messages_conversation_external_id_key unique (conversation_id, external_id);
-- (Staff can't set external_id: their insert grant lists only the other columns.)

-- Finds the channel, creates the customer + conversation the first time, then
-- saves the message. Returns the new message id, or null when the channel is
-- unknown or the message was already saved.
create function public.receive_customer_message(
  p_channel_type          public.channel_type,
  p_channel_external_id   text,
  p_customer_external_id  text,
  p_customer_name         text,
  p_text                  text,
  p_message_external_id   text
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
  v_text          text := left(coalesce(nullif(trim(p_text), ''), '[empty message]'), 4096);
begin
  select * into v_channel
  from public.channels
  where type = p_channel_type and external_id = p_channel_external_id;

  if not found then
    return null;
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
  insert into public.messages (shop_id, conversation_id, sender, text, external_id)
  values (v_channel.shop_id, v_conversation, 'customer', v_text, p_message_external_id)
  on conflict (conversation_id, external_id) do nothing
  returning id into v_message_id;

  return v_message_id;
end;
$$;

revoke execute on function public.receive_customer_message(public.channel_type, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.receive_customer_message(public.channel_type, text, text, text, text, text)
  to service_role;
