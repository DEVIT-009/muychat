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
  Exception: when the user corrects how we work or sets a new rule, write it
  into this file or the `muychat-dev` skill, then commit and push to `main`.
  Use **one branch only: `main`** (no feature branches).
- **Serious gaps first, small gaps later.** `[must-fix]` items in "Known gaps"
  are fixed before any new feature. `[later]` items don't block; they are fixed
  together before going live. Finish each feature properly so it doesn't leave
  serious gaps behind (no endless fix → feature → fix loop).
- For any work in this repo, follow the `muychat-dev` skill
  (`.claude/skills/muychat-dev/SKILL.md`).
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
  (body text) + Archivo, narrow width (titles)
- simple-icons (CC0) for brand logos (lucide has none); import single icons
  like `siTelegram` so only those are bundled
- React Router (`react-router`, `createBrowserRouter` in `src/main.tsx`)
- oxlint for linting
- Supabase, running locally in Docker via Supabase CLI 3.6. Email/password login
  via Supabase Auth (`@supabase/supabase-js`). Realtime for live chats.
- `worker/`: Cloudflare Worker (wrangler) with Hono + grammY for the Telegram
  bot, plus Facebook Page webhooks (Messenger Platform, Graph API v24.0, plain
  fetch). Separate package with its own `package.json` (run pnpm inside `worker/`).
- Cloudflare R2 (bucket `muychat-files`, binding `FILES`) for chat photos,
  videos, voice and files. `pnpm dev` in `worker/` uses a fake local bucket
  in `worker/.wrangler/` (no account needed).

Planned:
- more tables
- TanStack Query, Zustand, React Hook Form + Zod
- Instagram webhooks in the same Worker
- Cloudflare Pages for hosting

## Project layout

```
.claude/skills/muychat-dev/  how to work on this repo (workflow, gaps-first rule,
                        checks, report); scripts/open-gaps.sh lists open gaps
src/
  main.tsx              AuthProvider + routes: / (public home page), /login,
                        /register, /forgot-password, /privacy, /terms, /contact; logged in: /plans, /checkout, /set-password;
                        logged in + a plan (RequirePlan): /inbox, /team, /channels,
                        /channels/facebook, /create-shop; * → /inbox
  index.css             Tailwind + shadcn theme: brand colors, title font,
                        .brand-bar (navy top bar)
  vite-env.d.ts         types for VITE_SUPABASE_* and VITE_WORKER_URL env values
  pages/
    HomePage.tsx        public front page: hero with "Get Started" (→ /register, or
                        /inbox if logged in), Plus and Pro plans (→ /register or
                        /checkout with ?plan=), Log in, or logged in: Open inbox
                        ("Continue setup" without a shop + plan) + AccountMenu;
                        sections come from HomeSections
    LoginPage.tsx       real login with Supabase (signInWithPassword), shows errors;
                        then always → home page (user's choice); password only,
                        except an account that never typed its email code: sends
                        a new code and shows EmailCodeForm. "Remember me"
                        (ticked by default), see remember-me.ts
    RegisterPage.tsx    new account: name + phone (optional; both saved in the
                        user's metadata), email, password; then the 6-digit
                        email code (EmailCodeForm); "already has an account"
                        → log in. Then → home page (user's
                        choice), not /plans. After the code it saves the
                        password again: Supabase keeps the first password typed
                        for an unconfirmed email, maybe a stranger's
    ForgotPasswordPage.tsx  email → 6-digit code → new password → home page; the
                        code logs the person in, so with a session it shows
                        only the new password step
    PlansPage.tsx       choose Plus / Pro; people without a plan land here; shows
                        my plan, my invites, shops I can open, and "ask the
                        owner" when a shop I work in has no plan
    CheckoutPage.tsx    DEMO payment (Bakong KHQR / ABA PayWay, fake QR): the
                        button switches the plan on; already paid → /inbox
    CreateShopPage.tsx  "Create your shop" form (calls createShop); shows my
                        pending invites above it; the new/joined shop opens in
                        /inbox; "Back to inbox" if you already have a shop, else
                        "Back" (home page)
    TeamPage.tsx        members (with emails + roles), pending invites; owners/
                        admins invite by email (admin/staff), cancel, remove,
                        change roles admin ↔ staff (not your own; admins
                        can't touch the owner); owner picks "Owner" for
                        someone = hand over the shop (they become owner,
                        you become admin)
    PrivacyPage.tsx, TermsPage.tsx, ContactPage.tsx  public; texts are in the
                        pages. Data deletion steps: /privacy#delete-data (for Meta)
    SetPasswordPage.tsx  opened from the invite email link (already logged in
                        by the link); choose a password → /inbox
    ChannelsPage.tsx    lists the shop's channels (Connected / Not connected);
                        owners/admins: "Continue with Facebook" (Page), paste
                        a Telegram bot token, or Disconnect a connected one
    FacebookConnectPage.tsx  /channels/facebook: Facebook sends the person
                        back here (?code&state, or ?error = cancelled); checks
                        the state, lists the shared Pages, Connect one →
                        back to /channels. The code works once (ref guard)
    InboxPage.tsx       no shop → /create-shop; header: Logo, ChatSearch (filters
                        the chat list), ShopSwitcher, SettingsMenu; invite banner (MyInvites)
                        under the header (Join → opens that shop);
                        chat list + chat panel from the database (phone: one at a time)
  components/
    AuthProvider.tsx    tracks the Supabase session (getSession + onAuthStateChange)
    ProtectedRoute.tsx  sends logged-out users to /login
    RequirePlan.tsx     opens a page only with a plan, else → /plans (`own` = needs
                        my own plan, for /create-shop)
    AuthLayout.tsx      two-sided look of login and register
    EmailCodeForm.tsx   "Check your email": type the 6-digit code (register,
                        login, forgot password);
                        "Send a new code" after 60 seconds
    NewPasswordForm.tsx  password typed twice (invite link, forgot password);
                        logs out the person's other devices
    LogoBackdrop.tsx    big ១ from the logo behind login, register, create shop
    PlanCards.tsx       Plus and Pro cards (home page, /plans)
    AccountMenu.tsx     which account am I in: email + shop ("No shop yet"), Log
                        out; on Home, Plans, Checkout, Create shop (the Inbox
                        has SettingsMenu instead)
    PlanHeader.tsx, DemoQr.tsx  top bar of the plan and info pages; QR drawing (no data)
    InfoLayout.tsx      look of Privacy, Terms, Contact (+ InfoSection)
    SiteFooter.tsx      footer with Privacy, Terms, Contact (home + info pages)
    ConversationList.tsx  left list: channel logo, name, last message, unread;
                        minimized = only pictures + logo + unread, name on hover
    ChannelFilter.tsx   All / Telegram / Facebook / Instagram above the chat list;
                        filters that don't fit go into a "…" menu; minimized =
                        one button with all of them
    ChatPanel.tsx       loads + shows messages, send box (sends via the Worker,
                        shows its error if sending fails); paperclip = attach
                        one photo/file (max 20 MB), the text becomes its
                        caption; text limits per channel (CHANNEL_INFO);
                        "Sent from Facebook" on replies sent outside MuyChat;
                        ✓ = sent, ✓✓ = seen (and in words under our newest
                        message); editing a sent message uses the same text box;
                        render with key=id
    MessageAttachment.tsx  photo/sticker (tap = full size in a Dialog), video,
                        voice/audio players, other files = download button;
                        "could not be saved" note when the file is missing
    MyInvites.tsx       "You're invited to join X" rows with Join / Decline
    ShopSwitcher.tsx    shop picker in the Inbox header (DropdownMenu: my shops
                        with role, check on the current one, "Create a new shop")
    SettingsMenu.tsx    gear button in the Inbox header: my email, Team, Channels,
                        Plan, Log out (red)
    ChatSearch.tsx      search box in the Inbox header (phones: its own row)
    HomeSections.tsx    home page sections (static text lists): channels, 3 steps,
                        features, team roles, questions and answers
    StepScenes.tsx/.css our own animated SVG pictures for the 3 steps (shop front,
                        channels → MuyChat, chat on a phone); 8-second loop
    Reveal.tsx          slides its content up when scrolled into view (home page);
                        off for people who turned off animations
    GetStartedButton.tsx  the one special button (chat bubble, moving gradient);
                        only for "Get Started"
    InboxPreview.tsx    still picture of the inbox (example chats) on the home page
    CustomerAvatar.tsx  the customer's profile photo, or the first letter of the name
    MessageMenu.tsx     "⋮" on messages the shop sent: Edit, Remove for everyone
                        (both Telegram only), Remove from MuyChat only
    ChannelBadge.tsx    Telegram / Messenger (for Facebook) / Instagram logo in brand color
                        (size-4 by default; pass className to resize)
    Logo.tsx            logo = symbol + text (files in src/assets/logo/); `light`
                        for navy backgrounds. Tab icon: public/favicon.svg
    TypingText.tsx      types a text once with a blinking cursor (login title)
    ConfirmDialog.tsx   our "Are you sure?" pop-up (shadcn AlertDialog): title,
                        description, confirm label, destructive = red button
    ui/                 shadcn components: button, input, label, card, select, checkbox,
                        dropdown-menu, alert-dialog, dialog, tooltip
  lib/
    supabase.ts         Supabase client
    site-info.ts        public owner name + contact (email, Telegram) and the
                        date of the legal texts
    remember-me.ts      "Remember me" not ticked = log out when the browser
                        closes (a cookie the browser drops on closing; checked
                        in supabase.ts before the saved login is read)
    auth-context.ts     AuthContext + useAuth() hook
    shop.ts             getMyShops(userId) (my shops + my role and plan in each),
                        createShop(name)
    plan.ts             PLANS (names, prices, features), getMyPlan, payDemo,
                        findPlan
    current-shop.ts     useCurrentShop(): my shops + the shop I'm working in
                        (saved per user in localStorage, falls back to the
                        first shop), switchShop, reload; saveCurrentShopId.
                        Inbox, Team and Channels all use it
    chat-list-size.ts   useChatListSize(): chat list minimized or not (desktop:
                        remembered in localStorage; 768–1023px: starts
                        minimized; phone: never)
    channels.ts         getChannels(shopId), connectTelegram(shopId, token),
                        disconnectChannel; Facebook: startFacebookConnect
                        (random state in sessionStorage → Facebook login),
                        readFacebookLogin, clearFacebookLogin,
                        getFacebookPages, connectFacebookPage
    team.ts             getMembers, getPendingInvites, inviteMember (via Worker),
                        cancelInvite, removeMember, changeRole, getMyInvites,
                        acceptInvite,
                        declineInvite
    worker.ts           callWorker(path, body): POST (JSON or FormData) to
                        VITE_WORKER_URL with the user's token; getWorkerFile
                        (GET → Blob); throws the Worker's {error} text
    files.ts            useFileUrl(messageId): fetches a chat file once from
                        the Worker → blob: URL; downloadFile (always a
                        download, never opened as a page); formatFileSize;
                        useCustomerPhoto
    inbox.ts            getConversations, getMessages, sendMessage (POST to
                        VITE_WORKER_URL/messages/send with the user's token),
                        sendFile, messagePreview (chat list text for a message),
                        searchConversations (customer, platform, channel name),
                        filterByChannel, editMessage, removeMessage, seenUntil,
                        markConversationRead, time formatting, CHANNEL_INFO
                        (label + maxText/maxCaption per channel), Realtime:
                        listenToConversations, listenToMessages (new and
                        changed messages)
    utils.ts            cn() helper
supabase/
  config.jsonc          local Supabase config (auth site_url = http://localhost:5173,
                        additional_redirect_urls allow http://localhost:5173/**
                        so email links can open any page; restart Supabase
                        after changing it). Email confirmation is on
  templates/            emails with a 6-digit code ({{ .Token }}):
                        confirmation.html (register), recovery.html (forgot
                        password)
  migrations/           SQL migrations (database tables, RLS, functions)
  seed.sql              local test data, loaded by `supabase db reset`
.env.local              VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY,
                        VITE_WORKER_URL=http://localhost:8787 (git-ignored)
worker/
  src/index.ts          Hono app:
                        POST /telegram/webhook/:channelId → loads that channel's
                          token + secret from channel_secrets, checks the secret
                          header, saves via receive_customer_message
                          (private chats only). Photos/video/voice/files are
                          first copied to R2 (key telegram/<channel>/<file
                          unique id>); over 20 MB or a failed download → saved
                          without the file (never blocks the chat); a failed one
                          is tried again later (pending-files.ts)
                        GET /meta/webhook → Meta's one-time check (hub.verify_token
                          = META_VERIFY_TOKEN, answers hub.challenge)
                        POST /meta/webhook → all Facebook Pages of our Meta app;
                          checks X-Hub-Signature-256 with META_APP_SECRET, finds
                          the channel by Page id (unknown/disconnected → ignored),
                          saves customer messages. Echoes (the Page's own
                          replies): from our Meta app (bot_info.app_id) →
                          skipped (already saved); from Facebook's own apps →
                          receive_page_echo (shop message, no staff). Several
                          photos in one message → one chat message each
                          (external_id mid, mid:1, …); files copied to R2
                          (key facebook/<channel>/<mid>). New customers' names
                          come from the Graph API ("Facebook user" if that fails)
                        POST /channels/telegram/connect {shopId, token} → owner/
                          admin only; getMe, find/create channel (one bot = one
                          shop), save secret, setWebhook, set connected_at
                        POST /channels/facebook/login-url {shopId, state} →
                          owner/admin; Facebook login address (scope list, or
                          config_id if META_LOGIN_CONFIG_ID is set); comes back
                          to APP_ORIGIN/channels/facebook
                        POST /channels/facebook/pages {shopId, code} → owner/
                          admin; code → long-lived user token (app secret),
                          checks permissions, lists /me/accounts. Answers the
                          Pages (no tokens) + a sealed ticket (AES-GCM, key from
                          META_APP_SECRET, 15 min, bound to user + shop)
                        POST /channels/facebook/connect {shopId, ticket, pageId}
                          → owner/admin; opens the ticket, gets the Page token,
                          find/create channel (one Page = one shop), save
                          secret (app_id = META_APP_ID), subscribe messages +
                          message_echoes + message_reads, set connected_at
                        POST /channels/disconnect {channelId} → owner/admin
                          only (channel loaded AS the user); deleteWebhook /
                          Facebook unsubscribe (errors ignored), delete the secret, connected_at =
                          null. Chats stay; reconnect with the same token
                        POST /messages/send {conversationId, text} + Bearer token
                          → checks login, loads the chat AS the user (RLS =
                          membership check), sends with the bot (Telegram) or
                          the Send API (Facebook, max 2000 chars, Page token),
                          then saves with the service role (upsert on
                          external_id = platform message id, so an echo saved
                          first becomes the staff member's message).
                          Facebook errors: 24-hour window, person unavailable,
                          token expired → readable messages.
                        POST /messages/send-file (form data: conversationId,
                          file, caption) → same checks; sends as photo/video/
                          audio/document (Facebook: image/video/audio/file
                          attachment, then the caption as a 2nd text message),
                          keeps a copy in R2 (uploads/...)
                        POST /messages/edit {messageId, text} → Telegram only
                          (Meta has no edit for Pages); text or caption
                        POST /messages/remove {messageId, forEveryone} → for
                          everyone: Telegram, 48 hours. Otherwise only in
                          MuyChat. Both: staff own messages, owner/admin all
                        GET /customers/:id/photo + Bearer token → profile photo
                          (RLS), 204 = none
                        GET /files/:messageId + Bearer token → loads the message
                          AS the user (RLS), returns the file from R2. Only safe
                          image/video/audio types keep their type; everything
                          else is sent as application/octet-stream
                        POST /shops/invite {shopId, email, role} → create_shop_invite
                          AS the user (owner/admin check), then
                          auth.admin.inviteUserByEmail (redirect /set-password);
                          "email_exists" is ignored so the answer never reveals
                          who has an account
                        CORS: only APP_ORIGIN. Errors come back as {error}.
  src/env.ts, supabase.ts, telegram.ts  Env type, Supabase helpers, bot helpers
  src/files.ts          find the file in a Telegram message, copy it to R2,
                        copyUrlToR2 (download a link into R2), 20 MB limit,
                        upload kind, safe file names
  src/pending-files.ts  customer files (Telegram + Facebook) whose download failed:
                        remembered in pending_files, tried again by a cron
                        every 5 minutes (6 tries, ~16 hours), then given up
  src/facebook.ts       Meta signature check, save Facebook Page messages and
                        echoes, customer name lookup, Send API (text, file),
                        facebookSendError, unsubscribePage
  src/customer-photo.ts  profile photo from Telegram/Facebook → R2 (avatars/...),
                        asked again at most once a week
  src/facebook-connect.ts  "Continue with Facebook": login URL, code → token,
                        permissions check, Page list, sealed ticket, connectPage
  scripts/set-public-url.mjs  `pnpm tunnel <https-url>`: saves
                        WORKER_PUBLIC_URL in .dev.vars and re-points every
                        connected bot's webhook to it (bot tokens live in the DB);
                        prints the URL to paste in the Meta app
  wrangler.jsonc        Worker config (incl. the R2 bucket binding and the cron)
  .dev.vars             local secrets (git-ignored); template: .dev.vars.example
  worker-configuration.d.ts  generated by `pnpm types`
```

Import alias: `@/` → `src/`.

Local Supabase URLs: API http://127.0.0.1:54321, Studio http://127.0.0.1:54323,
Mailpit (test emails) http://127.0.0.1:54324. Get keys with `supabase status`.
Test users are created in Studio → Authentication → Users (tick Auto Confirm,
password 6+ characters). `supabase db reset` erases all users and data, then
loads `supabase/seed.sql`, which creates (password `password123`):
- `owner@muychat.test`: owner of "Demo Shop" with 6 demo chats, Pro plan
- `other@muychat.test`: owner of "Other Shop" with 1 chat (to test that shops
  can't see each other's chats); no plan, so it lands on /plans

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
  anyone can leave (except the last owner, see member_roles); `anon` has no access.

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

Migration `20261213093422_shop_invites.sql`:
- `shop_invites` (shop_id, email lowercase, role admin|staff, invited_by,
  accepted_at). One pending invite per email per shop.
- `create_shop_invite(shop, email, role)`: owners/admins only; refuses bad
  emails, owner role, and people already in the team; re-inviting refreshes it.
- `get_my_invites()`, `accept_shop_invite(id)`, `decline_shop_invite(id)`:
  matched by the login email (`current_user_email()` = JWT email claim).
- `get_shop_members(shop)`: members with email (members of that shop only).
- RLS: members see their shop's invites; owners/admins cancel (delete) them.

Migration `20261214152653_member_roles.sql`:
- App users may only update `shop_members.role` (no moving rows to another
  user/shop) and can't insert members directly: people join only via
  `create_shop()` or `accept_shop_invite()`.
- Trigger `keep_one_owner`: a shop always keeps its owner. The last
  owner can't be demoted, removed or leave. Deleting the whole shop or the
  user's account is still allowed.

Migration `20261214155241_one_owner_per_shop.sql`:
- **Exactly one owner per shop** (constraint `one_owner_per_shop`, checked at
  the end of each transaction). Existing extra owners were made admins.
- App users can only switch roles between admin and staff (RLS); nobody can
  make an owner by changing a role.
- `transfer_shop_ownership(shop, new_owner)`: owner only; the member becomes
  owner and the caller becomes admin, in one step.

Migration `20261220153318_message_files.sql`:
- `messages.kind` (`text | photo | sticker | video | voice | audio | file`),
  `file_key` (R2 key; null = file could not be saved), `file_name`,
  `file_mime`, `file_size`. `text` may now be null for files (it is the
  caption); text messages still need text.
- `message_preview(kind, text, file_name)`: "📷 Photo: caption" etc.; the
  `handle_new_message` trigger uses it for the chat list.
- `receive_customer_message(...)` takes the file details too (extra
  parameters with defaults). The files themselves are in R2, not the database.

Migration `20261221055336_facebook_page_channels.sql`: `channel_secrets` is
shared by all channel types. Facebook: `bot_token` = Page access token,
`webhook_secret` = null (now nullable; Meta signs with the app secret instead),
`bot_info` = `{ id, name, app_id }` of the Page. The Telegram webhook refuses
channels without a webhook secret.

Migration `20261226133916_facebook_page_echoes.sql`:
`receive_page_echo(...)` (same parameters as `receive_customer_message`):
saves a reply the Page sent outside MuyChat as a shop message with
`sender_user_id = null`; creates the customer/chat if new (never renames),
skips duplicates. Service role only. In the app, a shop message with no staff
member = "Sent from Facebook" (all MuyChat replies have a staff id).

Migration `20261227030847_message_edit_remove_seen_photos.sql` (all written by
the Worker only):
- `customers.avatar_key` / `avatar_checked_at`: profile photo in R2.
- `conversations.customer_seen_at`: the customer saw everything up to here (from
  Meta's `message_reads`). Telegram never tells bots; there the app counts a
  message as seen once the customer writes back.
- `messages.edited_at`, `removed_at`, `removed_by`, `removed_for_everyone`. A
  removed message keeps its row, but its text and file are erased.
- Trigger `handle_changed_message`: editing/removing the newest message also
  updates the chat list.
- Shop messages get `created_at` = just before sending (echoes: Facebook's
  time), so they compare correctly with `customer_seen_at`.

Migration `20261227051537_demo_plans.sql` (**demo**, no real payment):
- `subscriptions` (user_id, plan `plus | pro`, is_demo). A plan belongs to a
  **person** and covers the shops they **own**; staff and admins don't pay.
  People can only read their own row.
- `activate_demo_plan(plan)`: switches on or changes my plan for free.
- `get_my_shop_plans()`: the plan of each shop I'm in (= its owner's plan).
- Only the app checks plans (RequirePlan), not RLS yet.

Migration `20270101030343_pending_files.sql`: `pending_files` (message_id,
channel_id, source = Telegram file_id or Facebook link, file_key, attempts,
next_try_at). Worker only (no access for app users). When a file is saved, its
message gets `file_key` and the open chat shows it live. Removed messages are
skipped.

Invite emails locally: open Mailpit http://127.0.0.1:54324. The link logs the
person in and opens /set-password. Re-inviting someone who never set a password
sends a new email.

## Known gaps

Open problems in features that are already built. Each has a level (rules in the
`muychat-dev` skill):
- `[must-fix]`: serious (users get stuck, data leaks or is lost, security, or a
  feature can't do its main job). Fix before any new feature.
- `[later]`: small or rare; there is a workaround or nobody hits it yet. Don't
  block on it; all `[later]` items are reviewed together before going live.
- `[go-live]`: only matters online; fixed as part of "Put it online".
When one is fixed, delete its line and mention the fix in Progress.

- [ ] `[later]` Deleting a user does not delete their shops (shops with no
  members remain; nobody sees them).
- [ ] `[later]` Chat files stay in R2 when a channel, chat or shop is deleted
  (nothing deletes them yet; nobody can see them, they only use space).
- [ ] `[later]` Facebook replies are only allowed within 24 hours of the
  customer's last message (MuyChat shows Facebook's refusal). Longer needs the
  HUMAN_AGENT tag (7 days), which needs Meta app review.
- [ ] `[go-live]` Plans are a demo: anyone can switch one on for free. Replace
  `activate_demo_plan` with a real payment (KHQR / ABA PayWay, saved by the
  Worker), delete `is_demo` rows, set prices, and check plans in RLS and the
  Worker too (now only the app blocks the pages).
- [ ] `[go-live]` `src/lib/site-info.ts` is empty: add the public contact (email
  or Telegram) and owner name. Without it nobody can ask to delete their data.
- [ ] `[go-live]` Plan limits are not enforced: Plus can still make more than one
  shop and invite staff.
- [ ] `[go-live]` Turn on email confirmation in the hosted Supabase, with the
  6-digit code emails from `supabase/templates/` (register, forgot password). Invites are
  matched by email, so nobody may register with someone else's address.
- [ ] `[go-live]` Create the R2 bucket online: `wrangler r2 bucket create
  muychat-files` (in `worker/`) before the first deploy.
- [ ] `[go-live]` Supabase's built-in email sender has a low hourly limit on the
  hosted free plan; real invites need custom SMTP (e.g. Resend free tier).

## Conventions

- **Use our own UI controls, never the browser's built-in ones.** Menus to pick
  a value: shadcn `Select` (pass `items` so the trigger shows the label). Menus
  of actions: `DropdownMenu`. "Are you sure?": `ConfirmDialog`. Don't use
  native `<select>`, `window.confirm`, `window.alert` or `window.prompt`. Add
  missing shadcn components when needed.
- **Brand look** (set by the user): cream `#F4F0EB`, rose `#D5B0B0`, slate
  `#3B3B5E`, navy `#1A1D46`. Use the theme classes (`bg-background`, `bg-card`,
  `bg-primary`, `bg-secondary`, `text-muted-foreground`, `text-destructive`…), not
  Tailwind's `slate-*` / `blue-*`. Page top bars use `brand-bar`.
- **Flat look:** square corners everywhere (`--radius: 0px`). Don't use
  `rounded-full` or other fixed `rounded-*` values, also not for avatars or tags.
- **Keep the legal pages true:** when MuyChat saves or shares something new, or
  real payments start, update PrivacyPage / TermsPage and `LEGAL_UPDATED`.
- **Pictures:** our own drawings in brand colors, not stock photos (the user
  didn't like them). If an image must come from the internet, download it into
  the project; never link to an image URL.
- Title font (tall and narrow, `font-heading font-bold`): titles, button text,
  customer names and channel names. Descriptions, labels, gray text and messages
  stay in the normal font (Geist).
- **Only "Get Started" is special** (gradient chat bubble, `GetStartedButton`).
  It is the main button of the website; don't use gradients on other buttons.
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
If bot messages stop arriving, the tunnel address is usually dead: Telegram's
`getWebhookInfo` then shows error 530 and `pending_update_count` > 0 (it keeps
waiting messages up to 24 h and delivers them once the address is fixed).

Testing a Facebook Page locally (Meta app ID 1798721974535251, in
Development mode: only people with a role in the app can log in, message the
Page and reach the webhook):
1. `worker/.dev.vars`: `META_APP_ID`, `META_APP_SECRET` (Meta app → App
   settings → Basic), `META_VERIFY_TOKEN` (any random text), optional
   `META_LOGIN_CONFIG_ID`. Restart the Worker after changes.
2. Meta app (https://developers.facebook.com/apps → the app → Use cases →
   Messenger → Customize): permissions `pages_show_list`, `pages_messaging`,
   `pages_manage_metadata`, `pages_read_engagement`, `business_management`.
3. Facebook Login (or Facebook Login for Business) → Settings: Valid OAuth
   Redirect URIs `http://localhost:5173/channels/facebook`. Login for Business
   needs a configuration (User access token, the permissions above); put its
   ID in META_LOGIN_CONFIG_ID.
4. Messenger API settings → Webhooks: Callback URL `<tunnel URL>/meta/webhook`,
   Verify token = META_VERIFY_TOKEN, fields `messages`, `message_echoes` and
   `message_reads` (= "seen"; Pages connected before 2026-12-27 must be connected again).
   Update the Callback URL each time the tunnel URL changes (`pnpm tunnel`
   prints it).
5. App: Channels → Continue with Facebook → tick the Page → Connect.
6. Message the Page from your Facebook account → it appears in the Inbox;
   replies from MuyChat arrive in Messenger.

Local dev needs 3 terminals: `pnpm dev` (app), `pnpm dev` in `worker/`, and
cloudflared. `pnpm tunnel` is a one-off command (run it in the Worker terminal:
stop the Worker, run it, start the Worker again). Supabase runs in Docker.

Chat files locally: `worker/.wrangler/state/v3/r2/` (fake R2 bucket made by
`wrangler dev`; git-ignored). Deleting it removes the files; their messages
then show "could not be saved".

The cron does not run by itself in `wrangler dev`. To run it once:
`curl http://localhost:8787/cdn-cgi/handler/scheduled`.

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
14. Channel logos; Team page: invite staff by email, join/decline invites,
    set password from the email link, remove members
15. Fixed gaps: shop switcher (pick your shop in the Inbox, remembered per
    user; create another shop) and change roles on the Team page. Also: every
    shop keeps at least one owner, members join only by invite
16. One owner per shop (hand over = new owner, old owner → admin);
    Disconnect a channel on the Channels page
17. Telegram photos, videos, voice, stickers and files: saved in Cloudflare
    R2, shown in the chat (photo full size on tap); staff can send a photo or
    file with a caption
18. Facebook Page Part A: the Worker receives Page messages (text, photos,
    stickers, video, voice, files, shared links) from Meta's webhook and saves
    them; dev script `pnpm fb-page` connects a Page; Disconnect works for Pages
    (tested end to end with a real Page)
19. Facebook Page Part B: staff reply to Messenger from MuyChat (text, photo,
    file; caption as a 2nd message), readable Facebook errors (24-hour rule);
    replies sent from Facebook's own apps show in MuyChat as "Sent from
    Facebook" (fixed the echo gap)
20. Facebook Page Part C: "Continue with Facebook" on the Channels page
    (Facebook Login, pick a Page, Connect); Page tokens never reach the
    browser. Replaced the `pnpm fb-page` dev script
21. Brand design: new colors and title font on all pages (design only)
22. Logo (chat bubble with the Khmer number one, ១ = *muy*) in the Inbox top
    bar, on the login page and as the browser tab icon
23. Inbox header: chat search, settings menu (Team, Channels, Log out)
24. Chat list: channel filters (with a "…" menu when narrow) and minimize
25. Customer profile photos, Messenger icon, edit/remove sent messages, seen ticks
26. Public home page at `/`: hero with Get Started, Plus and Pro plans (prices
    not decided yet; an Ultra plan may come later). Sections: channels, how it works, features,
    team, questions; animated pictures on the 3 steps, icons on the features, sections
    slide up on scroll. Add later: a second Get Started, contact
    (before going live)
27. Get Started flow (demo payment): register or log in → choose Plus / Pro →
    demo KHQR / ABA payment → create shop → inbox. No plan = no chats, team or
    channels; invited staff are covered by the shop owner's plan
28. Register asks for a 6-digit code from the email (locally in Mailpit); login
    stays password only. After registering → home page, choose a plan there.
    Fixed `seed.sql`, which stopped `supabase db reset`
29. Forgot password: link on the login page, 6-digit code by email, new password
30. Account menu (my email, shop, Log out) on Home, Plans, Checkout and Create
    shop; fixed the home page's hero being cut off on phones
31. Login and forgot password end on the home page; "Remember me" on login
32. Customer files that fail to download are tried again automatically
    (Telegram and Facebook). `[later]` gaps reviewed for going live: the other
    three can wait until after launch
33. Privacy, Terms and Contact pages, linked in the footer and on register

Next step: **go live** (user's choice, 2027-01-01), Telegram first as a free beta;
then Facebook (Meta review) and real payments; Instagram after launch. Domain:
helloimdevit.xyz (bought at Spaceship, DNS on Cloudflare Free since 2027-01-01);
plan: app on the domain itself, Worker on `api.`. Next: hosted Supabase, Worker,
Cloudflare Pages.

Later:
- Instagram channel (Meta webhooks in the Worker)
- Team features (assign chats, notes, tags), then KHQR payments

Repository: https://github.com/DEVIT-009/muychat
