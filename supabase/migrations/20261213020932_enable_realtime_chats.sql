-- =====================================================================
-- Realtime: send live changes of chats to the app.
--
-- Supabase Realtime checks RLS for every listener, so each user only
-- receives changes of their own shops' conversations and messages.
-- =====================================================================

alter publication supabase_realtime add table public.conversations, public.messages;
