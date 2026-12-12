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
- React Router (`react-router`, `createBrowserRouter` in `src/main.tsx`)
- oxlint for linting
- Supabase, running locally in Docker via Supabase CLI 3.6. Email/password login
  via Supabase Auth (`@supabase/supabase-js`)

Planned:
- Supabase Realtime, Storage, more tables
- TanStack Query, Zustand, React Hook Form + Zod
- Hono + grammY on Cloudflare Workers for Telegram / Meta webhooks
- Cloudflare Pages for hosting

## Project layout

```
src/
  main.tsx              AuthProvider + routes: / → /inbox, /login,
                        /inbox + /create-shop (protected), * → /inbox
  index.css             Tailwind + shadcn theme
  vite-env.d.ts         types for VITE_SUPABASE_* env values
  pages/
    LoginPage.tsx       real login with Supabase (signInWithPassword), shows errors
    CreateShopPage.tsx  "Create your shop" form (calls createShop)
    InboxPage.tsx       loads shops; no shop → /create-shop; header shows shop name,
                        user email, Log out (uses the first shop for now)
  components/
    AuthProvider.tsx    tracks the Supabase session (getSession + onAuthStateChange)
    ProtectedRoute.tsx  sends logged-out users to /login
    ui/                 shadcn components: button, input, label, card
  lib/
    supabase.ts         Supabase client
    auth-context.ts     AuthContext + useAuth() hook
    shop.ts             getMyShops(), createShop(name)
    utils.ts            cn() helper
supabase/
  config.jsonc          local Supabase config (auth site_url = http://localhost:5173)
  migrations/           SQL migrations (database tables, RLS, functions)
.env.local              VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY (git-ignored)
```

Import alias: `@/` → `src/`.

Local Supabase URLs: API http://127.0.0.1:54321, Studio http://127.0.0.1:54323,
Mailpit (test emails) http://127.0.0.1:54324. Get keys with `supabase status`.
Test users are created in Studio → Authentication → Users (tick Auto Confirm,
password 6+ characters). `supabase db reset` erases all users and data.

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
- Never commit `.env.local` or Supabase secret/service-role keys.

## Commands

```bash
pnpm dev          # start dev server at http://localhost:5173
pnpm build        # type-check + production build
pnpm lint         # oxlint
supabase start    # start local Supabase (Docker Desktop must be running)
supabase stop     # stop local Supabase (data is kept)
supabase status   # show local URLs and keys
supabase migration new <name>   # create a new SQL migration file
supabase db reset # re-apply all migrations (ERASES local data and users)
```

## Progress

Done:
1. Vite + React + TypeScript project
2. Tailwind CSS
3. shadcn/ui setup + Button, Input, Label, Card
4. React Router with Login and Inbox pages
5. Local Supabase + real email/password login; `/inbox` protected
6. Database tables: `shops` + `shop_members` with roles and RLS (tested)
7. "Create your shop" screen after login; Inbox header shows shop name

Next step: not decided yet. Options:
- Invite staff to a shop (add members by email)
- Inbox layout (conversation list + chat panel) with fake data
- `channels` / `conversations` / `messages` tables

Later:
- More tables: channels, conversations, messages, customers
- Telegram bot channel (first channel), then Facebook Page + Instagram
- Team features (assign chats, notes, tags), then KHQR payments

Repository: https://github.com/DEVIT-009/muychat
