// Reading threads from Supabase (tables in supabase/migrations/001_forum_v2.sql). Pages pass
// the client (lib/db.js), so tests can pass a fake one.

import { countStickers } from './stickers.js'
import { must, readAll } from './rows.js'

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

// A thread with its replies in order; stickers counted for the first post (thread.stickers) and
// each reply (post.stickers). null when there is no such thread.
// The three queries go out together (one wait instead of three); for a missing thread the
// replies and stickers that come back are simply not used. Replies and stickers are read whole
// (lib/rows.js readAll: Supabase stops at 1,000 rows without saying so).
export async function getThread(db, id, meId = null) {
  const [t, posts, reactions] = await Promise.all([
    db.from('threads').select('*').eq('id', id).maybeSingle(),
    readAll(() => db.from('posts').select('id,author_id,author_name,author_pic,body,photos,source,created_at,edited_at,reply_to,mentions')
      .eq('thread_id', id).order('created_at', { ascending: true }).order('id', { ascending: true })),
    readAll(() => db.from('reactions').select('post_id,sticker,user_id').eq('thread_id', id).order('id', { ascending: true })),
  ])
  const thread = must(t)
  if (!thread) return null
  const first = reactions.filter((r) => r.post_id === null)
  const byPost = new Map()
  for (const r of reactions) {
    if (r.post_id === null) continue
    if (!byPost.has(r.post_id)) byPost.set(r.post_id, [])
    byPost.get(r.post_id).push(r)
  }
  return {
    thread,
    stickers: countStickers(first, meId),
    posts: posts.map((p) => ({ ...p, stickers: countStickers(byPost.get(p.id) || [], meId) })),
  }
}

// ---------- the sitemap (#41, lib/seo.js) ----------
export const SITEMAP_MAX = 5000   // one sitemap file holds up to 50,000; far more than the forum has

// Every thread's id, title (for its address) and last activity, newest first
export async function sitemapThreads(db) {
  return must(await db.from('threads').select('id,title,last_activity_at')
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
