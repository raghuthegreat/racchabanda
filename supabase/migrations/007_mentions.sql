-- రచ్చబండ: tags (@, #44). Run once per project after 006 (staging, then prod):
-- Dashboard -> SQL Editor -> paste -> Run. Run it BEFORE deploying the code that writes mentions:
-- until then, every new thread and reply would fail to save. Adding the columns is harmless to the
-- code running now.
--
-- mentions: who a thread's opening post or a reply tags, [{"id": "<site user id>", "name": "..."}],
-- checked by the forum's server against the site (lib/write.js, lib/mention.js). The text keeps
-- "@<name>" as written; the page links that exact text to the person's profile.

alter table public.threads add column mentions jsonb not null default '[]'::jsonb
  check (jsonb_typeof(mentions) = 'array');
alter table public.posts add column mentions jsonb not null default '[]'::jsonb
  check (jsonb_typeof(mentions) = 'array');
