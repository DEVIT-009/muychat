-- =====================================================================
-- Facebook Page channels.
--
-- channel_secrets is shared by all channel types:
--   telegram  bot_token = bot token, webhook_secret = our random secret,
--             bot_info = Telegram getMe result
--   facebook  bot_token = Page access token, webhook_secret = null (Meta
--             signs every webhook with the app secret instead),
--             bot_info = { id, name } of the Page
-- =====================================================================

alter table public.channel_secrets alter column webhook_secret drop not null;

comment on column public.channel_secrets.bot_token is
  'Telegram: bot token. Facebook: Page access token.';
comment on column public.channel_secrets.webhook_secret is
  'Telegram only: secret Telegram sends back in a header. Null for Facebook (Meta signs with the app secret).';
comment on column public.channel_secrets.bot_info is
  'Telegram: getMe result. Facebook: { id, name } of the Page.';
