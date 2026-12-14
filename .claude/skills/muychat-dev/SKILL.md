---
name: muychat-dev
description: How to work on the MuyChat repo (React + Supabase + Cloudflare Worker inbox for Cambodian sellers). Use this for ANY task in this project — "what's next?", "do it", "set it", "apply …", building or fixing a feature, adding a migration, changing the Worker or Telegram bot, updating CLAUDE.md, committing or pushing. It enforces the user's workflow, the gap rules (serious [must-fix] gaps are fixed before new features; small [later] gaps never block, so work doesn't loop between fixing and building), the checks to run, and the report format.
---

# MuyChat dev workflow

The user builds MuyChat step by step with Claude. They want simple steps, they
stay in control of what gets built, and they don't want half-finished features
piling up. This skill is how every task in this repo should go.

`CLAUDE.md` in the repo root is the source of truth for the stack, layout,
database, commands and progress. Read the parts you need from it; this skill
does not repeat them.

## 1. Talk the way the user likes

- Simple English, short sentences, small numbered steps. Explain new terms in
  a few words (the user is learning as they go).
- When the user asks **"what's next?"**: only *describe* the next step (what it
  is, why, roughly what changes). Don't edit, install or create anything. Wait
  until they say "do it", "set it", "apply it" or similar.
- Decisions listed in CLAUDE.md under "Decisions already made" are settled.
  Don't re-argue them unless the user brings them up.

## 2. Serious gaps first, without a fix → feature → fix loop

A **known gap** is a problem in a feature that is already built. Gaps are listed
in CLAUDE.md under `## Known gaps` as `- [ ]` lines, each with a level. Print
the open ones, grouped by level, with:

```bash
bash .claude/skills/muychat-dev/scripts/open-gaps.sh
```

The user wants two things at once: serious problems are never skipped, **and**
the project doesn't get stuck going back and forth between fixing and building.
So gaps have levels, and only serious ones block new work.

### Levels

- `[must-fix]`: serious. Users get stuck or can't reach something they should
  (e.g. invited into a second shop but can't open it), data leaks to another shop
  or is lost, a security hole, or a feature can't do its main job. **Fix before
  any new feature.**
- `[later]`: small or rare. There is a workaround, the app has no way to
  trigger it yet, or it's cleanup nobody sees. **Never blocks.** All `[later]`
  items are reviewed together once, before going live (and the user can promote
  one to `[must-fix]` at any time).
- `[go-live]`: only matters when real shops use it online. Fixed inside the
  "Put it online" step.

When unsure, ask: "Would a real shop owner be blocked, confused, or exposed by
this today?" Yes → `[must-fix]`. No → `[later]`. Don't inflate small things to
`[must-fix]`: that recreates the loop the user wants to avoid. The user decides
the final level; if they call something serious, it is.

### Stopping the loop at the source

Most gaps come from features finished too early. So, inside each step:

- Before building, think through the obvious cases of *this* feature (empty
  states, wrong role, other shop, second shop, phone screen, errors) and
  handle them in the same step. They are part of the feature, not new gaps.
- If you find something serious while working, fix it **in the same step**
  instead of logging it. Only log what is truly outside the step's scope.
- Log a new gap only if it's real and concrete. Don't invent far-fetched ones
  to look thorough.

### What to do

- On **"what's next?"**: run the script. If there are `[must-fix]` items, the
  next step is one of them (say which first and why). Otherwise suggest the next
  feature. Don't push `[later]` items as the next step; just mention how many
  are waiting.
- If the user asks for a **new feature while `[must-fix]` items are open**:
  remind them in one or two lines and ask. If they still choose the feature, do
  it: it's their project. Don't nag again.
- When starting **"Put it online"**: first review all `[later]` and
  `[go-live]` items with the user, and agree which to fix now.
- When you **fix** a gap: delete its line and mention the fix in Progress.
- When you **log** a gap: give it a level, and tell the user in the report.

## 3. Doing a step

1. **Plan in your head, not on screen.** Read the files you'll touch first.
2. **Database changes** go in a new migration:
   `supabase migration new <name> < /dev/null` (without `< /dev/null` it hangs),
   then `supabase migration up` (keeps data). Never `supabase db reset` without
   asking: it erases the user's local users and test data.
   - Every table gets RLS. Writes that must be trusted (messages to customers,
     channels, secrets) go through the Worker with the service role, not the app.
   - Test RLS for real: run SQL as the seeded users (`owner@muychat.test`,
     `other@muychat.test`, password `password123`) and check that one shop
     can't see or change another's rows, and that staff can't do owner/admin things.
3. **Worker changes** (`worker/`): keep errors as `{error}` JSON, check the
   user by making a Supabase client *as the user*, keep CORS limited to
   `APP_ORIGIN`. Remind the user to restart `pnpm dev` in `worker/` if their
   Worker is running.
4. **App changes**: follow the Conventions in CLAUDE.md (shadcn on Base UI,
   `@/` imports, context in `src/lib`, components in `src/components`). Make it
   work on phones.
   - Use our own UI controls (shadcn `Select`, `DropdownMenu`, `ConfirmDialog`),
     never the browser's built-in `<select>` or `window.confirm/alert/prompt`.
     The user wants every menu and pop-up to look like MuyChat, not the browser.
5. **Check before you report.** Run what applies:
   - `pnpm build` and `pnpm lint` (only the `button.tsx` warning is expected)
   - `pnpm typecheck` in `worker/`
   - the RLS / API tests from step 2–3 with curl or psql
   Clean up any test users, rows or Mailpit emails you created, and stop
   every server *you* started. Don't stop the user's own servers.
6. **Update CLAUDE.md**: layout (new files), Database (new migration),
   Commands, Known gaps (fixed / new), Progress (add the step), Next step.

## 4. Report when done

Keep it short, in this order:

1. **What changed**: a few bullets, plain words, with file links.
2. **What I tested**: what passed. If something wasn't tested (e.g. you didn't
   click through it in a browser), say so.
3. **How to check it in the browser**: numbered steps the user can follow:
   which servers to (re)start, which user to log in as, what to click, what
   they should see.
4. **Gaps**: gaps fixed, and new ones logged with their level. Only list
   `[must-fix]` items by name; for `[later]` just give the count.
5. **Next step**: per section 2: a `[must-fix]` gap if any is open, otherwise
   2–3 options with one recommended. Describe only; wait for "do it".

## 5. When the user corrects you or sets a new rule

Examples: "don't use the browser's select and confirm, use our own", "keep one
branch only", "one shop has one owner". The user doesn't want to repeat these.

1. Fix what they pointed at.
2. Write the rule down where future chats will see it:
   - **This skill** for how to work (workflow, talking, checks, UI habits).
   - **CLAUDE.md** for project facts and conventions (tech, layout, database
     rules, Conventions section).
   Keep it short, say *why* in a few words, and put it next to related rules
   instead of at the end. Update an existing rule rather than adding a second one.
3. When done, **commit and push to `main`** (section 6), with no need to ask:
   the user asked for this. Say in the report which rule you added and where.

## 6. Git and secrets

- One branch only: `main`. No feature branches, no PRs.
- Commit and push only when the user asks, or after recording a new rule
  (section 5). A push includes all work that isn't committed yet, so first check
  that build and lint pass. End commit messages with the Co-Authored-By line
  the harness gives.
- Before committing, check the staged files for secrets. Never commit
  `.env.local`, `worker/.dev.vars`, bot tokens, Supabase secret/service-role
  keys, `others/` or `supabase/snippets/`.
- If the user pastes a bot token or key in chat or a screenshot, warn them to
  keep it private (and to revoke it if it leaked publicly).
