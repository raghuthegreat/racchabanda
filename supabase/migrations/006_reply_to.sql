-- రచ్చబండ: quote-reply (#66). Run once per project after 005 (staging, then prod):
-- Dashboard -> SQL Editor -> paste -> Run. Run it BEFORE deploying the code that reads
-- reply_to: until then, thread pages would fail to load. Adding the column is harmless to the
-- code running now.
--
-- reply_to: the reply this reply answers (another reply in the same thread; the forum's server
-- checks that, lib/write.js createReply). Not a foreign key on purpose: when the quoted reply is
-- deleted, the id stays, so the page can say "ఈ సందేశం తొలగించబడింది" instead of the quote
-- silently disappearing. Only replies are quoted, never a thread's opening post.

alter table public.posts add column reply_to bigint check (reply_to is null or reply_to > 0);
