-- =====================================================================
-- Customer files that could not be downloaded yet.
--
-- When a photo / video / voice / file can't be copied from Telegram or
-- Facebook (network error), the message is saved without it and a row here
-- remembers where the file is. The Worker tries again every few minutes
-- (cron) and deletes the row when the file is saved or after the last try.
--
-- Only the Worker (service role) uses this table.
-- =====================================================================

create table public.pending_files (
  message_id   uuid primary key references public.messages (id) on delete cascade,
  channel_id   uuid not null references public.channels (id) on delete cascade,
  source       text not null,               -- Telegram: file_id. Facebook: the file's link.
  file_key     text not null,               -- where it goes in R2
  file_mime    text not null,
  attempts     integer not null default 0,  -- background tries so far
  next_try_at  timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create index pending_files_next_try_at on public.pending_files (next_try_at);
create index pending_files_channel_id on public.pending_files (channel_id);

alter table public.pending_files enable row level security;
-- No policies on purpose: anon/authenticated can never read or write it.
revoke all on public.pending_files from anon, authenticated;
grant all on public.pending_files to service_role;
