# MuyChat

One inbox for Cambodian online sellers. Shop staff answer customer messages from
Facebook Page Messenger, Instagram and Telegram in one screen, with several staff
per shop. Later: KHQR payment links (ABA PayWay / Bakong) sent inside the chat.

"MuyChat" is a working name (*muy* = one in Khmer). Note: a similar product called
**MuChat** already exists, so the final name may change (ideas: MuyInbox, PhsarChat).

## How the user likes to work

- Explain in **simple English**, short and in **small steps**.
- When asked "what's next", **only describe** the next step. Do not edit, install or
  add anything until the user says to do it (e.g. "set it").
- The user handles **git commits and pushes** themselves unless they ask otherwise.
- After making changes, say what changed and how to check it in the browser.
- Do not leave dev servers running in the background.

## Decisions already made (don't re-discuss unless the user asks)

- **Business inbox only.** No personal Messenger: Meta has no allowed API for it.
  Facebook Page + Instagram use the official Messenger Platform / Graph API.
  Telegram: bot first, Telegram Business later.
- **Near-$0 running cost.** Free tiers: Supabase, Cloudflare Pages/Workers/R2.
  Do not use the Vercel free plan (no commercial use).
- **PWA** instead of App Store / Play Store apps.
- **Supabase Auth**, not Next.js + Better Auth, because Supabase Realtime and
  row-level security (RLS) work together with it.
- WhatsApp, AI, Shopify and payments come **later**, not now.

## Tech stack

Current (installed):
- TypeScript 7, React 19, Vite 8, pnpm
- Tailwind CSS 4 (via `@tailwindcss/vite`)
- shadcn/ui (style `base-nova`, built on Base UI), lucide-react icons, Geist font
- simple-icons (CC0) for brand logos (lucide has none); import single icons
  like `siTelegram` so only those are bundled
- React Router (`react-router`, `createBrowserRouter` in `src/main.tsx`)
- oxlint for linting
- Supabase, running locally in Docker via Supabase CLI 3.6. Email/password login
  via Supabase Auth (`@supabase/supabase-js`). Realtime for live chats.
- `worker/`: Cloudflare Worker (wrangler) with Hono + grammY for the Telegram
  bot. Separate package with its own `package.json` (run pnpm inside `worker/`).

Planned:
- Supabase Storage, more tables
- TanStack Query, Zustand, React Hook Form + Zod
- Meta (Facebook / Instagram) webhooks in the same Worker
- Cloudflare Pages for hosting

## Project layout

```
src/
  main.tsx              AuthProvider + routes: / → /inbox, /login,
                        /inbox, /channels, /create-shop (protected), * → /inbox
  index.css             Tailwind + shadcn theme
  vite-env.d.ts         types for VITE_SUPABASE_* and VITE_WORKER_URL env values
  pages/
    LoginPage.tsx       real login with Supabase (signInWithPassword), shows errors
    CreateShopPage.tsx  "Create your shop" form (calls createShop)
    ChannelsPage.tsx    lists the shop's channels (Connected / Not connected);
                        owners/admins paste a Telegram bot token to connect
    InboxPage.tsx       loads shops; no shop → /create-shop; header shows shop name,
                        user email, Channels, Log out (uses the first shop for now);
                        chat list + chat panel from the database (phone: one at a time)
  components/
    AuthProvider.tsx    tracks the Supabase session (getSession + onAuthStateChange)
    ProtectedRoute.tsx  sends logged-out users to /login
    ConversationList.tsx  left list: channel logo, name, last message, unread
    ChatPanel.tsx       loads + shows messages, send box (sends via the Worker,
                        shows its error if sending fails); render with key=id
    ChannelBadge.tsx    Telegram / Facebook / Instagram logo in brand color
                        (size-4 by default; pass className to resize)
    ui/                 shadcn components: button, input, label, card
  lib/
    supabase.ts         Supabase client
    auth-context.ts     AuthContext + useAuth() hook
    shop.ts             getMyShops(), createShop(name), getMyRole(shopId, userId)
    channels.ts         getChannels(shopId), connectTelegram(shopId, token)
    worker.ts           callWorker(path, body): POST to VITE_WORKER_URL with the
                        user's token; throws the Worker's {error} text
    inbox.ts            getConversations, getMessages, sendMessage (POST to
                        VITE_WORKER_URL/messages/send with the user's token),
                        markConversationRead, time formatting, CHANNEL_INFO,
                        Realtime: listenToConversations, listenToMessages
    utils.ts            cn() helper
supabase/
  config.jsonc          local Supabase config (auth site_url = http://localhost:5173)
  migrations/           SQL migrations (database tables, RLS, functions)
  seed.sql              local test data, loaded by `supabase db reset`
.env.local              VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY,
                        VITE_WORKER_URL=http://localhost:8787 (git-ignored)
worker/
  src/index.ts          Hono app:
                        POST /telegram/webhook/:channelId → loads that channel's
                          token + secret from channel_secrets, checks the secret
                          header, saves via receive_customer_message
                          (private chats only)
                        POST /channels/telegram/connect {shopId, token} → owner/
                          admin only; getMe, find/create channel (one bot = one
                          shop), save secret, setWebhook, set connected_at
                        POST /messages/send {conversationId, text} + Bearer token
                          → checks login, loads the chat AS the user (RLS =
                          membership check), sends with the bot, then saves with
                          the service role (external_id = Telegram message id).
                          Uses the channel's token from channel_secrets.
                        CORS: only APP_ORIGIN. Errors come back as {error}.
  src/env.ts, supabase.ts, telegram.ts  Env type, Supabase helpers, bot helpers
  scripts/set-public-url.mjs  `pnpm tunnel <https-url>`: saves
                        WORKER_PUBLIC_URL in .dev.vars and re-points every
                        connected bot's webhook to it (bot tokens live in the DB)
  wrangler.jsonc        Worker config
  .dev.vars             local secrets (git-ignored); template: .dev.vars.example
  worker-configuration.d.ts  generated by `pnpm types`
```

Import alias: `@/` → `src/`.

Local Supabase URLs: API http://127.0.0.1:54321, Studio http://127.0.0.1:54323,
Mailpit (test emails) http://127.0.0.1:54324. Get keys with `supabase status`.
Test users are created in Studio → Authentication → Users (tick Auto Confirm,
password 6+ characters). `supabase db reset` erases all users and data, then
loads `supabase/seed.sql`, which creates (password `password123`):
- `owner@muychat.test`: owner of "Demo Shop" with 6 demo chats
- `other@muychat.test`: owner of "Other Shop" with 1 chat (to test that shops
  can't see each other's chats)

## Database

Migration `20261212154439_create_shops.sql`:
- `shops` (id, name 1–100 chars, created_at)
- `shop_members` (shop_id, user_id, role `owner | admin | staff`, created_at)
- `create_shop(p_name)`: creates a shop and makes the caller its owner. This is
  the only way to insert a shop (no direct INSERT grant on `shops`).
- Helpers `is_shop_member(shop_id)`, `has_shop_role(shop_id, roles[])`
  (SECURITY DEFINER, used inside RLS policies to avoid recursion).
- RLS: members see only their shops and those shops' members; owners/admins
  manage members (admins can't touch owners); owners/admins rename; owners delete;
  anyone can leave; `anon` has no access.

Migration `20261213001110_create_chats.sql`:
- `channels` (shop's Telegram bot / Facebook Page / Instagram; type, name,
  external_id unique per type)
- `customers` (per channel; external_id = their id on that platform)
- `conversations` (one per customer; unread_count, last_message_text/sender/at)
- `messages` (sender `customer | shop`, sender_user_id = staff, text 1–4096)
- Every table has `shop_id`; composite foreign keys keep rows inside one shop.
- Trigger `handle_new_message`: after a message insert, updates the
  conversation's last message; customer message → unread + 1, shop reply → 0.
- RLS: members see their shop's rows; members may update only
  `conversations.unread_count` and `customers.name`. (Staff inserts into
  `messages` and channel inserts were removed by later migrations: the Worker
  writes those with the service role.)

Migration `20261213020932_enable_realtime_chats.sql`: adds `conversations` and
`messages` to the `supabase_realtime` publication. Realtime checks RLS, so each
user only gets their own shops' changes. The app reloads the full list each time
the live connection (re)starts, so nothing is missed after a phone sleeps.

To fake a customer message locally (Studio SQL editor or psql), e.g. for Dara Kim:
`insert into messages (shop_id, conversation_id, sender, text) values
('a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 'customer', 'Hi!');`

Migration `20261213022823_receive_customer_messages.sql`:
- `messages.external_id` (platform message id), unique per conversation, so
  Telegram retries never save a message twice. Staff can't set it.
- `receive_customer_message(channel_type, channel_external_id,
  customer_external_id, customer_name, text, message_external_id)`: finds the
  channel, creates customer + conversation the first time, saves the message.
  Returns null if the channel is unknown or the message is a duplicate.
  Only `service_role` can call it (the Worker uses the secret key).

Migration `20261213044749_send_messages_via_worker.sql`: removes the staff
insert policy/grant on `messages`. All staff replies must go through the Worker
so nothing is saved that the customer never received. Demo chats (fake
channels like `demo-tg-bot`) therefore can't send: the Worker answers "not
connected".

Migration `20261213050443_channel_secrets.sql`:
- `channel_secrets` (channel_id, bot_token, webhook_secret, bot_info): RLS on,
  no policies, no grants to anon/authenticated. Only the Worker reads it.
- `channels.connected_at` (null = not connected).
- App users can no longer insert channels or update anything but `name`;
  channels are created by the Worker after checking the token.

Known gaps (fix before real shops use it):
- The last owner can leave a shop, leaving it without an owner.
- Deleting a user does not delete their shops (shops with no members remain).

## Conventions

- shadcn Button uses Base UI: to render it as a link use
  `<Button nativeButton={false} render={<Link to="..." />}>`.
- Add shadcn components with `pnpm dlx shadcn@latest add <name>`.
- The oxlint warning `only-export-components` in `button.tsx` is expected.
- Keep React context objects/hooks in `src/lib/*.ts` and components in
  `src/components/*.tsx` (avoids fast-refresh lint warnings).
- Never commit `.env.local`, `worker/.dev.vars`, bot tokens, or Supabase
  secret/service-role keys. The Worker's secret key must never reach the browser.

## Commands

```bash
pnpm dev          # start dev server at http://localhost:5173
pnpm build        # type-check + production build
pnpm lint         # oxlint
supabase start    # start local Supabase (Docker Desktop must be running)
supabase stop     # stop local Supabase (data is kept)
supabase status   # show local URLs and keys
supabase migration new <name> < /dev/null   # create a new SQL migration file
                  # (without `< /dev/null` it may wait for SQL on stdin)
supabase db reset # re-apply all migrations (ERASES local data and users)
supabase migration up  # apply new migrations only (keeps data)

# in worker/
pnpm dev          # run the Worker at http://localhost:8787
pnpm typecheck    # type-check the Worker
pnpm types        # regenerate worker-configuration.d.ts after changing wrangler.jsonc
pnpm tunnel <public-url>   # new tunnel address → .dev.vars + all bot webhooks
```

Testing the Telegram bot locally: Telegram needs a public HTTPS URL. Run
`cloudflared tunnel --url http://localhost:8787` (install: `brew install
cloudflared`), then `pnpm tunnel <the trycloudflare URL>` in `worker/`, then
`pnpm dev` in `worker/` (restart it if it was running). Connect a bot in the
app: Inbox → Channels → paste token. The tunnel URL changes each time
cloudflared restarts: run `pnpm tunnel <new URL>` again (no need to reconnect).

## Progress

Done:
1. Vite + React + TypeScript project
2. Tailwind CSS
3. shadcn/ui setup + Button, Input, Label, Card
4. React Router with Login and Inbox pages
5. Local Supabase + real email/password login; `/inbox` protected
6. Database tables: `shops` + `shop_members` with roles and RLS (tested)
7. "Create your shop" screen after login; Inbox header shows shop name
8. Inbox layout (chat list + chat panel), works on phones
9. Chat tables (channels, customers, conversations, messages) with RLS + seed;
   Inbox reads and saves real data
10. Realtime: new messages and chat list changes appear live (no reload)
11. Telegram bot Part A: Worker receives customer messages and saves them
    (tested end to end with a real bot)
12. Telegram bot Part B: staff replies are sent to Telegram via the Worker
13. Telegram bot Part C: Channels page; owners/admins connect their own bot
    (token in channel_secrets); each shop can have its own bots

Next step (in progress): invite staff to a shop by email, so a team can answer
together.

After that (not decided):
- Put it online: hosted Supabase + deploy the Worker + Cloudflare Pages
- Disconnect a channel (deleteWebhook + remove secret)

Later:
- Facebook Page + Instagram channels (Meta webhooks in the Worker)
- Team features (assign chats, notes, tags), then KHQR payments

Repository: https://github.com/DEVIT-009/muychat
