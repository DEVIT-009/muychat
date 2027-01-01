-- =====================================================================
-- Local test data. Runs after migrations on `supabase db reset`.
-- LOCAL ONLY: never run this on the real (hosted) database.
--
-- Users (password: password123)
--   owner@muychat.test  owner of "Demo Shop"  (6 chats)
--   other@muychat.test  owner of "Other Shop" (1 chat) — for testing that
--                       shops can't see each other's chats
--
-- Safe to run more than once: rows with the same ids are skipped.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'owner@muychat.test',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'other@muychat.test',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',
   '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@muychat.test"}', 'email', now(), now(), now()),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222',
   '{"sub":"22222222-2222-2222-2222-222222222222","email":"other@muychat.test"}', 'email', now(), now(), now())
on conflict (provider_id, provider) do nothing;

-- ---------------------------------------------------------------------
-- Shops + members
-- ---------------------------------------------------------------------

insert into public.shops (id, name, created_at)
values
  ('a0000000-0000-0000-0000-000000000001', 'Demo Shop',  now() - interval '30 days'),
  ('a0000000-0000-0000-0000-000000000002', 'Other Shop', now() - interval '30 days')
on conflict (id) do nothing;

insert into public.shop_members (shop_id, user_id, role)
values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('a0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'owner')
on conflict (shop_id, user_id) do nothing;

-- Demo Shop's owner has a plan. Other Shop's owner has none (to test the plan pages).
insert into public.subscriptions (user_id, plan)
values ('11111111-1111-1111-1111-111111111111', 'pro')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Channels
-- ---------------------------------------------------------------------

insert into public.channels (id, shop_id, type, name, external_id)
values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'telegram',  'Demo Shop Bot',  'demo-tg-bot'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'facebook',  'Demo Shop Page', 'demo-fb-page'),
  ('c0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'instagram', '@demoshop',      'demo-ig'),
  ('c0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'telegram',  'Other Shop Bot', 'other-tg-bot')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Customers + conversations
-- (conversation id ends with the same number as its customer)
-- ---------------------------------------------------------------------

insert into public.customers (id, shop_id, channel_id, external_id, name)
values
  ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'tg-1001', 'Sokha Chan'),
  ('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'fb-2001', 'Dara Kim'),
  ('d0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', 'ig-3001', 'Srey Pich'),
  ('d0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'tg-1002', 'Visal Heng'),
  ('d0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'fb-2002', 'Malis Sok'),
  ('d0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', 'ig-3002', 'Rathana Ly'),
  ('d0000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', 'tg-9001', 'Secret Customer')
on conflict (id) do nothing;

insert into public.conversations (id, shop_id, channel_id, customer_id)
select
  replace(c.id::text, 'd0000000', 'e0000000')::uuid, c.shop_id, c.channel_id, c.id
from public.customers c
where c.id::text like 'd0000000-%'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Messages (inserted oldest first; the trigger fills in each
-- conversation's last message and unread count)
-- ---------------------------------------------------------------------

insert into public.messages (shop_id, conversation_id, sender, sender_user_id, text, created_at)
select m.shop_id::uuid, m.conversation_id::uuid, m.sender::public.message_sender,
       case when m.sender = 'shop' then m.staff::uuid end, m.text, m.created_at
from (values
  -- Rathana Ly (Instagram), 6 days ago
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000006', 'shop',     '11111111-1111-1111-1111-111111111111', 'Your order has been delivered. Thank you!', now() - interval '6 days 2 hours'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000006', 'customer', null, 'Got it, thanks 🙏', now() - interval '6 days 1 hour'),
  -- Malis Sok (Facebook), 3 days ago, 3 unread
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000005', 'customer', null, 'Hi', now() - interval '3 days 30 minutes'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000005', 'customer', null, 'Do you deliver to Siem Reap?', now() - interval '3 days 29 minutes'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000005', 'customer', null, 'Hello?', now() - interval '3 days'),
  -- Visal Heng (Telegram), yesterday
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000004', 'customer', null, 'Where is my order? I paid 2 days ago.', now() - interval '1 day 3 hours'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000004', 'shop',     '11111111-1111-1111-1111-111111111111', 'Sorry for the wait! It is with the delivery driver now.', now() - interval '1 day 2 hours'),
  -- Srey Pich (Instagram), yesterday
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003', 'customer', null, 'I love the new lipstick colors 😍', now() - interval '1 day 1 hour'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003', 'shop',     '11111111-1111-1111-1111-111111111111', 'Thank you! Shade 05 is our best seller.', now() - interval '1 day 50 minutes'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003', 'customer', null, 'OK I will order 2 tomorrow', now() - interval '1 day 40 minutes'),
  -- Dara Kim (Facebook), 1 unread
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 'customer', null, 'Is this phone case for iPhone 16?', now() - interval '2 hours'),
  -- Sokha Chan (Telegram), newest, 2 unread
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'customer', null, 'Hello, do you still have the black dress in size M?', now() - interval '40 minutes'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'shop',     '11111111-1111-1111-1111-111111111111', 'Hi Sokha! Yes, we still have 2 left.', now() - interval '35 minutes'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'customer', null, 'How much with delivery to Toul Kork?', now() - interval '20 minutes'),
  ('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'customer', null, 'Can I pay by ABA?', now() - interval '19 minutes'),
  -- Other Shop: must never be visible to Demo Shop
  ('a0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000007', 'customer', null, 'This is a secret message for Other Shop only.', now() - interval '10 minutes')
) as m(shop_id, conversation_id, sender, staff, text, created_at)
-- Skip if this seed already ran.
where not exists (select 1 from public.messages where conversation_id = m.conversation_id::uuid);
