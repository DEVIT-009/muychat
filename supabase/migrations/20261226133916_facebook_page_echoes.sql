-- =====================================================================
-- Replies the shop sends OUTSIDE MuyChat (e.g. from the Facebook Page inbox
-- or Business Suite). Meta tells us about them as "echo" messages, so the
-- whole conversation stays in MuyChat.
--
-- They are saved as shop messages with sender_user_id = null. (Replies sent
-- from MuyChat always have the staff member's id.) The app shows them as
-- "Sent from Facebook".
--
-- receive_page_echo(...) has the same parameters as receive_customer_message:
--   p_customer_external_id = the customer the Page wrote to.
-- It never renames an existing customer, and skips messages already saved
-- (e.g. a reply MuyChat sent itself).
-- Only service_role can call it (the Worker).
-- =====================================================================

create function public.receive_page_echo(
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

  -- Customer: create if new (the chat may have started before the Page was
  -- connected). Keep the name we already have.
  insert into public.customers (shop_id, channel_id, external_id, name)
  values (v_channel.shop_id, v_channel.id, p_customer_external_id, v_name)
  on conflict (channel_id, external_id) do nothing;

  select id into v_customer_id
  from public.customers
  where channel_id = v_channel.id and external_id = p_customer_external_id;

  insert into public.conversations (shop_id, channel_id, customer_id)
  values (v_channel.shop_id, v_channel.id, v_customer_id)
  on conflict (customer_id) do nothing;

  select id into v_conversation
  from public.conversations
  where customer_id = v_customer_id;

  insert into public.messages (
    shop_id, conversation_id, sender, sender_user_id, text, external_id,
    kind, file_key, file_name, file_mime, file_size
  )
  values (
    v_channel.shop_id, v_conversation, 'shop', null, v_text, p_message_external_id,
    p_kind,
    case when p_kind = 'text' then null else p_file_key end,
    left(p_file_name, 255), left(p_file_mime, 255), p_file_size
  )
  on conflict (conversation_id, external_id) do nothing
  returning id into v_message_id;

  return v_message_id;
end;
$$;

revoke execute on function public.receive_page_echo(
  public.channel_type, text, text, text, text, text, public.message_kind, text, text, text, bigint
) from public, anon, authenticated;
grant execute on function public.receive_page_echo(
  public.channel_type, text, text, text, text, text, public.message_kind, text, text, text, bigint
) to service_role;
