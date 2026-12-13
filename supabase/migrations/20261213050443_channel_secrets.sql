-- =====================================================================
-- Connect channels from the app (Telegram first).
--
-- channel_secrets   bot token + webhook secret per channel. NO access for
--                   app users at all (not even owners): only the Worker
--                   (service role) reads it.
-- channels.connected_at  when the Worker last connected it (null = demo /
--                   not connected). Shown in the app.
--
-- Channels are now created only by the Worker (after it checks the token with
-- Telegram), so app users can't claim a bot id they don't own.
-- =====================================================================

alter table public.channels add column connected_at timestamptz;

create table public.channel_secrets (
  channel_id      uuid primary key references public.channels (id) on delete cascade,
  bot_token       text not null,
  webhook_secret  text not null,
  bot_info        jsonb not null,           -- Telegram getMe result
  updated_at      timestamptz not null default now()
);

alter table public.channel_secrets enable row level security;
-- No policies on purpose: anon/authenticated can never read or write it.
revoke all on public.channel_secrets from anon, authenticated;
grant all on public.channel_secrets to service_role;

-- App users: no more creating channels or changing connection data.
-- Owners/admins can still rename and remove channels.
drop policy "Owners and admins can add channels" on public.channels;
revoke insert, update on public.channels from authenticated;
grant update (name) on public.channels to authenticated;
