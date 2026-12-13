-- =====================================================================
-- Staff replies now go through the Worker: it sends them to Telegram (etc.)
-- first, then saves them with the service role. So the app may no longer
-- insert messages directly (that would save a reply the customer never gets).
-- =====================================================================

drop policy "Members can send messages as the shop" on public.messages;
revoke insert on public.messages from authenticated;
