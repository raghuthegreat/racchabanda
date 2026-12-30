// Reading threads from Supabase (tables in supabase/migrations/001_forum_v2.sql). Pages pass
// the client (lib/db.js), so tests can pass a fake one.

import { countStickers } from './stickers.js'
import { must, readAll, ROWS_MAX } from './rows.js'

export const PAGE_SIZE = 20

const LIST_COLUMNS = 'id,title,word,region,reply_count,last_activity_at,author_name,author_pic,' +
  'last_author_name,last_author_pic,last_snippet,body,pinned,source,created_at,photos'

// "12" -> 12; anything else (0, -3, 12abc, 1e3, too big) -> null
export function parseId(value) {
  const s = String(value ?? '')
  if (!/^[1-9][0-9]{0,15}$/.test(s)) return null
  const n = Number(s)
  return Number.isSafeInteger(n) ? n : null
}

// The front page: pinned first, then latest activity. word / region filter; words: only threads
// about a word (the పదాలు chip). One extra row says whether there is a next page.
export async function listThreads(db, { word, region, words = false, page = 1 } = {}, meId = null) {
  const from = (Math.max(1, page) - 1) * PAGE_SIZE
  let q = db.from('threads').select(LIST_COLUMNS)
  if (word) q = q.eq('word', word)
  else if (words) q = q.not('word', 'is', null)
  if (region) q = q.eq('region', region)
  q = q.order('pinned', { ascending: false }).order('last_activity_at', { ascending: false })
       .order('id', { ascending: false }).range(from, from + PAGE_SIZE)
  const rows = must(await q) || []
  const more = rows.length > PAGE_SIZE
  const threads = rows.slice(0, PAGE_SIZE)
  if (!threads.length) return { threads, more }

  // Stickers on each thread's first post, for the row's chips
  const reactions = must(await db.from('reactions').select('thread_id,sticker,user_id')
    .in('thread_id', threads.map((t) => t.id)).is('post_id', null)) || []
  const byThread = new Map()
  for (const r of reactions) {
    if (!byThread.has(r.thread_id)) byThread.set(r.thread_id, [])
    byThread.get(r.thread_id).push(r)
  }
  return { threads: threads.map((t) => ({ ...t, stickers: countStickers(byThread.get(t.id) || [], meId) })), more }
}

// ---------- a thread, whole or in parts (#73) ----------
// A long thread is read WINDOW replies at a time. The page is drawn on the server for one view:
//   latest:      the newest WINDOW replies (opening a thread)
//   from <id>:   that reply to the end (people loading older replies, or jumping to a quote);
//                its canonical is the thread, and it is noindex (lib/seo.js threadPageMeta)
//   head N:      the first N replies (the ↑, reading from the top; scrolling down loads 50
//                more); noindex like from
//   page N:      replies (N-1)*WINDOW+1 .. N*WINDOW counted from the start: fixed blocks that
//                search engines can read without JavaScript (?page=N, the "older" link's href)
//   all:         every reply (the default; nothing on the site uses it now)
// Replies are ordered by (created_at, id); ?from and "older" go by that order too.
export const WINDOW = 50

const REPLY_COLUMNS = 'id,author_id,author_name,author_pic,body,photos,source,created_at,edited_at,reply_to,mentions'
const oldestFirst = (q) => q.order('created_at', { ascending: true }).order('id', { ascending: true })
const newestFirst = (q) => q.order('created_at', { ascending: false }).order('id', { ascending: false })
// PostgREST or() filters on (created_at, id), times quoted (they hold ":" and "+")
const fromHere = (p) => `created_at.gt."${p.created_at}",and(created_at.eq."${p.created_at}",id.gte.${p.id})`
const before = (p) => `created_at.lt."${p.created_at}",and(created_at.eq."${p.created_at}",id.lt.${p.id})`

// The address's ?page / ?head / ?from -> a view; anything else (or repeated) is the newest
export function threadView(params = {}) {
  const one = (v) => (typeof v === 'string' ? v : null)
  const page = one(params.page)
  if (page && /^[1-9][0-9]{0,5}$/.test(page)) return { kind: 'page', page: Number(page) }
  const head = one(params.head)
  if (head && /^[1-9][0-9]{0,5}$/.test(head)) return { kind: 'head', count: Number(head) }
  const fromId = parseId(one(params.from))
  if (fromId) return { kind: 'from', fromId }
  return { kind: 'latest' }
}

const rowsOf = async (query) => must(await query) || []

export const archivePages = (replyCount) => Math.max(1, Math.ceil((replyCount || 0) / WINDOW))

async function viewReplies(db, id, view) {
  const replies = () => db.from('posts').select(REPLY_COLUMNS).eq('thread_id', id)
  if (view.kind === 'all') return readAll(() => oldestFirst(replies()))
  if (view.kind === 'page') {
    const from = (view.page - 1) * WINDOW
    return must(await oldestFirst(replies()).range(from, from + WINDOW - 1)) || []
  }
  if (view.kind === 'head') {
    if (view.count <= ROWS_MAX) return must(await oldestFirst(replies()).range(0, view.count - 1)) || []
    return (await readAll(() => oldestFirst(replies()))).slice(0, view.count)
  }
  if (view.kind === 'from') {
    const anchor = must(await db.from('posts').select('id,created_at').eq('id', view.fromId).eq('thread_id', id).maybeSingle())
    if (anchor) return readAll(() => oldestFirst(replies().or(fromHere(anchor))))
  }
  return (must(await newestFirst(replies()).limit(WINDOW)) || []).reverse()
}

// The replies before the loaded ones: how many, the reply WINDOW earlier (?from for 50 more),
// and the archive page holding the one just before (the link's href). null when there are none.
async function olderThan(db, id, oldest, replyCount, loaded) {
  const rows = must(await newestFirst(db.from('posts').select('id,created_at').eq('thread_id', id).or(before(oldest)))
    .limit(WINDOW)) || []
  if (!rows.length) return null
  const count = Math.max(rows.length, (replyCount || 0) - loaded)
  return { count, fromId: rows.at(-1).id, page: Math.ceil(count / WINDOW) }
}

function newerThan(count, loaded, replyCount) {
  const after = (replyCount || 0) - loaded
  if (loaded < count || after <= 0) return null
  return { count: after, head: count + WINDOW, page: Math.floor(count / WINDOW) + 1 }
}

// A thread with the replies of one view, in order; stickers counted for the first post
// (stickers) and each loaded reply (post.stickers). null when there is no such thread.
//   older:  see olderThan (latest and from views); page: {n, pages} (page view)
//   newer:  the replies after a head view's: how many, the next ?head, and the archive page
//           holding the first of them (the "తర్వాతి మాటలు" link's href). null when none.
//   quoted: replies quoted by loaded ones but not loaded themselves (their words for the quote)
//   people: everyone in the thread (its starter and every replier), for the header's count
// The first queries go out together; stickers are read whole (lib/rows.js readAll: Supabase
// stops at 1,000 rows without saying so) and counted for the loaded replies only.
export async function getThread(db, id, meId = null, view = { kind: 'all' }) {
  const whole = view.kind === 'all'
  const [t, posts, reactions, authors] = await Promise.all([
    db.from('threads').select('*').eq('id', id).maybeSingle(),
    viewReplies(db, id, view),
    readAll(() => db.from('reactions').select('post_id,sticker,user_id').eq('thread_id', id).order('id', { ascending: true })),
    whole ? null : readAll(() => db.from('posts').select('author_id').eq('thread_id', id).order('id', { ascending: true })),
  ])
  const thread = must(t)
  if (!thread) return null
  const loaded = new Set(posts.map((p) => p.id))
  const missing = [...new Set(posts.map((p) => p.reply_to).filter((q) => q && !loaded.has(q)))]
  const windowed = view.kind === 'latest' || view.kind === 'from'
  const [older, quoted] = await Promise.all([
    windowed && posts.length ? olderThan(db, id, posts[0], thread.reply_count, posts.length) : null,
    missing.length ? rowsOf(db.from('posts').select('id,author_name,body,photos').eq('thread_id', id).in('id', missing)) : [],
  ])

  const first = reactions.filter((r) => r.post_id === null)
  const byPost = new Map()
  for (const r of reactions) {
    if (r.post_id === null || !loaded.has(r.post_id)) continue
    if (!byPost.has(r.post_id)) byPost.set(r.post_id, [])
    byPost.get(r.post_id).push(r)
  }
  return {
    thread,
    stickers: countStickers(first, meId),
    posts: posts.map((p) => ({ ...p, stickers: countStickers(byPost.get(p.id) || [], meId) })),
    older: older || null,
    page: view.kind === 'page' ? { n: view.page, pages: archivePages(thread.reply_count) } : null,
    newer: view.kind === 'head' ? newerThan(view.count, posts.length, thread.reply_count) : null,
    quoted: quoted || [],
    people: [...new Set([thread.author_id, ...(authors || posts).map((p) => p.author_id)])],
  }
}

// ---------- the sitemap (#41, lib/seo.js) ----------
export const SITEMAP_MAX = 5000   // one sitemap file holds up to 50,000; far more than the forum has

// Every thread's id, title (for its address), last activity, and its replies and opening post
// (thin threads are left out, lib/seo.js isThin), newest first
export async function sitemapThreads(db) {
  return must(await db.from('threads').select('id,title,last_activity_at,reply_count,body')
    .order('last_activity_at', { ascending: false }).range(0, SITEMAP_MAX - 1)) || []
}

// ---------- people to tag (#44, lib/people.js) ----------
const asPerson = (r) => ({ id: String(r.author_id), name: r.author_name || '', pic: r.author_pic || '' })
const once = (rows) => [...new Map(rows.filter((r) => r.author_id).map((r) => [String(r.author_id), asPerson(r)])).values()]

// A thread's word and its people: who started it, then who replied, newest first
export async function threadPeople(db, id) {
  const [t, p] = await Promise.all([
    db.from('threads').select('word,author_id,author_name,author_pic').eq('id', id).maybeSingle(),
    db.from('posts').select('author_id,author_name,author_pic').eq('thread_id', id).order('created_at', { ascending: false }).limit(200),
  ])
  const thread = must(t)
  if (!thread) return { word: '', people: [] }
  return { word: thread.word || '', people: once([thread, ...(must(p) || [])]) }
}

// People whose name (as on their forum posts) contains q: those who have only written here, whom
// the site's search (words, comments) doesn't know about
export async function forumPeople(db, q) {
  const like = `%${String(q).replace(/[\\%_]/g, (c) => '\\' + c)}%`
  const [t, p] = await Promise.all([
    db.from('threads').select('author_id,author_name,author_pic').ilike('author_name', like).order('created_at', { ascending: false }).limit(20),
    db.from('posts').select('author_id,author_name,author_pic').ilike('author_name', like).order('created_at', { ascending: false }).limit(20),
  ])
  return once([...(must(t) || []), ...(must(p) || [])])
}
