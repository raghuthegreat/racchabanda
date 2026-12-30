import { cache } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'
import ReplyBox from '@/components/ReplyBox'
import Bubble from '@/components/chat/Bubble'
import ChatBar from '@/components/chat/ChatBar'
import ChatList from '@/components/chat/ChatList'
import MarkRead from '@/components/chat/MarkRead'
import ChatScroll, { Arrows } from '@/components/chat/ChatScroll'
import Live from '@/components/chat/Live'
import { PendingProvider, PendingReplies } from '@/components/chat/Pending'
import { ReplyToProvider } from '@/components/chat/ReplyTo'
import { quoteOf } from '@/lib/quote'
import { getThread, listThreads, parseId, threadView, WINDOW } from '@/lib/forum'
import { readDb, writeDb, livePublic } from '@/lib/db'
import { unreadCounts } from '@/lib/reads'
import { currentMe } from '@/lib/me'
import { threadPath } from '@/lib/text'
import { chatItems, clockTime, dayLabel } from '@/lib/chat'
import { DELETE_WINDOW_MS, EDIT_WINDOW_MS } from '@/lib/write'
import { photoBase } from '@/lib/photos'
import { threadImageUrl } from '@/lib/ogimage'
import { threadJsonLd, jsonLdText, threadPageMeta } from '@/lib/seo'

// A thread as a chat: /racchabanda/t/<id>/<slug>. Any other slug (or none: the word page links
// /t/<id>) redirects to the thread's own address, so each thread has one URL.
// Phones: the conversation fills the screen (a compact chat bar instead of the site's header,
// the message bar at the bottom). Desktop: the chat list on the left, the conversation on the
// right, inside the site's header (app/forum.css .rb-chat-page).
// A long thread comes in parts (#73, lib/forum.js threadView): the newest replies, ?from=<id>
// when older ones are loaded (components/chat/ChatScroll.js), ?head=N reading from the top (the
// ↑, then 50 more as you scroll down), and ?page=N, fixed blocks of
// replies from the start for search engines and browsers without JavaScript (the "older" link).

// One load per request and view, shared by the metadata and the page (React cache); null = no thread
const loadThread = cache(async (id, from, page, head) => {
  const tid = parseId(id)
  if (!tid) return null
  const me = await currentMe()
  return getThread(readDb(), tid, me.user?.id, threadView({ from, page, head }))
})
const one = (v) => (typeof v === 'string' ? v : null)
const viewOf = (q) => [one(q.from), one(q.page), one(q.head)]

function decoded(segments) {
  try { return (segments || []).map((s) => decodeURIComponent(s)).join('/') } catch (e) { return '' }
}

// A missing thread gets no metadata here; the page itself answers 404 (calling notFound() in
// both made Next.js send the 404 page's body only as script data)
export async function generateMetadata({ params, searchParams }) {
  const [from, page, head] = viewOf(await searchParams)
  const data = await loadThread((await params).id, from, page, head)
  if (!data) return {}
  const { thread } = data
  const path = `/racchabanda${threadPath(thread)}`
  const image = { url: threadImageUrl(thread), width: 1200, height: 630, alt: thread.title }
  const meta = threadPageMeta(thread, threadView({ from, page, head }))
  return {
    title: meta.title,
    description: (thread.body || thread.title).replace(/\s+/g, ' ').slice(0, 160),
    alternates: { canonical: meta.canonical },
    ...(meta.robots ? { robots: meta.robots } : {}),
    // The preview picture is drawn by the site from the title, word and region (#41 step 4)
    openGraph: { title: thread.title, url: path, type: 'article', siteName: 'యాసలు | Yaasalu', locale: 'te_IN', images: [image] },
    twitter: { card: 'summary_large_image', images: [image.url] },
  }
}

export default async function ThreadPage({ params, searchParams }) {
  const { id, slug } = await params
  const [from, pageParam, head] = viewOf(await searchParams)
  const view = threadView({ from, page: pageParam, head })
  const me = await currentMe()
  const meId = me.user?.id || null
  // The thread and the desktop's left-pane list are asked for together
  let [data, list] = await Promise.all([loadThread(id, from, pageParam, head), listThreads(readDb(), {}, meId)])
  if (!data) notFound()
  const { thread } = data
  const want = threadPath(thread)
  // Compare in one form: the address's slug segments, decoded then encoded like threadPath
  const have = `/t/${thread.id}${slug && slug.length ? '/' + encodeURIComponent(decoded(slug)) : ''}`
  if (have !== want) permanentRedirect(want + (view.kind === 'page' ? `?page=${view.page}` : ''))
  const archive = data.page   // ?page=N: a fixed block of replies, read-only
  if (archive && archive.n > archive.pages) notFound()

  const now = new Date()
  const loggedIn = !!me.user
  const { threads } = list
  // Unread counts for the list, and where this thread's new messages start (logged in only)
  const unread = await unreadCounts(writeDb(), meId, [...new Set([...threads.map((t) => t.id), thread.id])])
  const firstUnread = archive ? null : unread.get(thread.id)?.firstUnread || null
  // New messages start before the newest replies: open from the first of them instead
  if (view.kind === 'latest' && firstUnread && !data.posts.some((p) => p.id === firstUnread)) {
    data = (await getThread(readDb(), thread.id, meId, { kind: 'from', fromId: firstUnread })) || data
  }
  const { stickers, posts, older, newer, quoted, people } = data
  const base = `/racchabanda${want}`
  // What lib/write.js would allow (the routes check again)
  const age = (row) => now - new Date(row.created_at)
  const mayEdit = (row) => !!meId && row.author_id === meId && age(row) <= EDIT_WINDOW_MS
  const mayDelete = (row, isThread) => !!me.user && (me.user.admin || (row.author_id === meId
    && age(row) <= DELETE_WINDOW_MS && (!isThread || thread.reply_count === 0)))
  const byId = new Map([...quoted, ...posts].map((p) => [p.id, p]))   // for each reply's quote (#66)

  return (
    <div className="rb-chat-page">
      {/* What the thread is, for search engines (#41 step 2) */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(threadJsonLd(thread, posts)) }} />
      <aside className="rb-chat-side" aria-label="చర్చలు">
        <div className="rb-chat-side-head">
          <h2 className="rb-chat-side-title">రచ్చబండ</h2>
          <a className="rb-btn rb-btn-primary rb-btn-small" href="/racchabanda/new">+ కొత్త చర్చ</a>
        </div>
        <ChatList threads={threads} activeId={thread.id} now={now} unread={unread} />
      </aside>

      <PendingProvider>
      <ReplyToProvider>
      <section className="rb-chat" aria-label={thread.title}>
        <ChatBar thread={thread} replies={thread.reply_count || 0} people={people.length} />
        <div className="rb-chat-scroll">
          {archive && archive.n > 1 && (
            <nav className="rb-pages" aria-label="పేజీలు">
              <a href={`${base}?page=${archive.n - 1}`} rel="prev">← పాత మాటలు</a>
              <span>పేజీ {archive.n} / {archive.pages}</span>
              <a href={base}>తాజా మాటలు →</a>
            </nav>
          )}
          {(!archive || archive.n === 1) && <Bubble kind="thread" threadId={thread.id} id={thread.id} authorId={thread.author_id} authorName={thread.author_name} authorPic={thread.author_pic}
                  title={thread.title} photoLabel={thread.title} body={thread.body} photos={thread.photos} mentions={thread.mentions || []}
                  time={`${dayLabel(thread.created_at, now)}, ${clockTime(thread.created_at)}`} edited={!!thread.edited_at}
                  initialStickers={stickers} loggedIn={loggedIn} editable={mayEdit(thread)} deletable={mayDelete(thread, true)}>
            {(thread.word || thread.region || thread.source === 'instagram') && (
              <div className="rb-topic-tags">
                {thread.word && <a className="rb-chip-word" href={`/yaasa/${encodeURIComponent(thread.word)}`}>పదం: {thread.word} → నిఘంటువులో చూడండి</a>}
                {thread.region && <a className="rb-chip-region" href={`/racchabanda?region=${encodeURIComponent(thread.region)}`}>{thread.region}</a>}
                {thread.source === 'instagram' && <span className="rb-when">Instagram నుండి</span>}
              </div>
            )}
          </Bubble>}
          {older && (
            <a className="rb-older" id="rb-older" href={`${base}?page=${older.page}`} data-from={older.fromId}>
              పాత మాటలు చూడండి ({older.count})
            </a>
          )}

          {chatItems(posts, meId, now).flatMap((item, i) => (item.type === 'day'
            ? [<div className="rb-day" key={`d${i}`}><span>{item.label}</span></div>]
            : [item.post.id === firstUnread && <div className="rb-unread-line" id="rb-unread" key="unread"><span>కొత్త మాటలు</span></div>,
               <Bubble key={item.post.id} threadId={thread.id} id={item.post.id} authorId={item.post.author_id} authorName={item.post.author_name} authorPic={item.post.author_pic}
                      body={item.post.body} photoLabel={thread.title} photos={item.post.photos} time={item.time} edited={!!item.post.edited_at}
                      mine={item.mine} first={item.first} last={item.last} initialStickers={item.post.stickers} loggedIn={loggedIn}
                      editable={mayEdit(item.post)} deletable={mayDelete(item.post, false)} quote={quoteOf(item.post, byId)} mentions={item.post.mentions || []} />]))}
          {newer && (
            <a className="rb-older" id="rb-newer" href={`${base}?page=${newer.page}`} data-head={newer.head}>
              తర్వాతి మాటలు చూడండి ({newer.count})
            </a>
          )}
          {posts.length === 0 && !archive && <p className="rb-chat-empty">ఇంకా ఎవరూ జవాబు చెప్పలేదు. మొదటి మాట మీదే!</p>}
          {archive && (
            <nav className="rb-pages" aria-label="పేజీలు">
              {archive.n < archive.pages
                ? <a href={`${base}?page=${archive.n + 1}`} rel="next">తర్వాతి మాటలు →</a>
                : <a href={base}>తాజా మాటలు →</a>}
            </nav>
          )}
          <PendingReplies knownIds={posts.map((p) => p.id)} />
          {!archive && <Arrows always={!!newer} />}
          <div id="rb-chat-end" />
        </div>
        {archive ? null : <>
        <ReplyBox threadId={thread.id} loggedIn={loggedIn} photosOn={!!photoBase()} />
        {loggedIn && <MarkRead threadId={thread.id} firstUnread={firstUnread} />}
        <ChatScroll fromId={posts.length && older ? posts[0].id : null} startLoaded={!older} head={newer ? view.count : null}
                    size={WINDOW} openAtEnd={!firstUnread && view.kind !== 'head'} />
        {livePublic() && <Live {...livePublic()} threadId={thread.id} meId={meId}
                               postIds={posts.map((p) => p.id)} lastPostId={posts.at(-1)?.id ?? null} />}
        </>}
      </section>
      </ReplyToProvider>
      </PendingProvider>
    </div>
  )
}
