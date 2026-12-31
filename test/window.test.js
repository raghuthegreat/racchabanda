// node --test: a long thread in parts (#73). The page opens on the newest WINDOW replies, a
// ?from=<id> view runs from that reply to the end (people, loading older ones), and ?page=N is a
// fixed block of WINDOW replies counted from the start (search engines, no JavaScript).
// The fake answers like Supabase: it filters, sorts, and never returns more than 1,000 rows.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getThread, threadView, archivePages, WINDOW } from '../lib/forum.js'
import { threadPageMeta } from '../lib/seo.js'

// The keyset filters lib/forum.js sends: after / before a reply, by (created_at, id)
const KEYSET = /^created_at\.(gt|lt)\."([^"]+)",and\(created_at\.eq\."([^"]+)",id\.(gte|lt)\.(\d+)\)$/
function keyset(expr) {
  const m = expr.match(KEYSET)
  if (!m) throw new Error(`fake db: unknown or(): ${expr}`)
  const [, side, t, , idOp, id] = m
  return side === 'gt'
    ? (r) => r.created_at > t || (r.created_at === t && r.id >= Number(id))
    : (r) => r.created_at < t || (r.created_at === t && r.id < Number(id))
}

function run(tables, q) {
  let rows = [...(tables[q.table] || [])]
  const orders = []
  let from = 0
  let to = null
  let limit = null
  let single = false
  for (const [name, ...a] of q.calls) {
    if (name === 'eq') rows = rows.filter((r) => r[a[0]] === a[1])
    else if (name === 'in') rows = rows.filter((r) => a[1].includes(r[a[0]]))
    else if (name === 'is') rows = rows.filter((r) => (r[a[0]] ?? null) === a[1])
    else if (name === 'or') rows = rows.filter(keyset(a[0]))
    else if (name === 'order') orders.push([a[0], a[1]?.ascending !== false])
    else if (name === 'range') { from = a[0]; to = a[1] }
    else if (name === 'limit') limit = a[0]
    else if (name === 'maybeSingle') single = true
  }
  rows.sort((x, y) => {
    for (const [col, asc] of orders) {
      if (x[col] < y[col]) return asc ? -1 : 1
      if (x[col] > y[col]) return asc ? 1 : -1
    }
    return 0
  })
  if (single) return { data: rows[0] || null, error: null }
  const end = Math.min(to ?? from + 999, from + 999, limit !== null ? from + limit - 1 : Infinity)
  return { data: rows.slice(from, end + 1), error: null }
}

function memDb(tables) {
  const queries = []
  return {
    queries,
    from(table) {
      const q = { table, calls: [] }
      queries.push(q)
      const builder = new Proxy({}, {
        get(_, name) {
          if (name === 'then') return (resolve) => resolve(run(tables, q))
          return (...args) => { q.calls.push([name, ...args]); return builder }
        },
      })
      return builder
    },
  }
}

// Thread 5 with n replies, one a minute; replies 1-70 by "old", the rest by "new"
const at = (i) => new Date(Date.UTC(2026, 11, 26, 10, i)).toISOString()
function thread(n, { posts = [], reactions = [] } = {}) {
  const replies = Array.from({ length: n }, (_, i) => ({
    id: i + 1, thread_id: 5, author_id: i < 70 ? 'old' : 'new', author_name: i < 70 ? 'పాత' : 'కొత్త',
    body: `మాట ${i + 1}`, photos: [], created_at: at(i), reply_to: null,
  }))
  return memDb({
    threads: [{ id: 5, title: 'రాయలసీమ రుచులు', author_id: 'raghu', reply_count: n, created_at: at(-1) },
              { id: 6, title: 'వేరే', author_id: 'x', reply_count: 1, created_at: at(-1) }],
    posts: [...replies.map((r) => ({ ...r, ...(posts.find((p) => p.id === r.id) || {}) })),
            { id: 9999, thread_id: 6, author_id: 'x', body: 'వేరే చర్చ', photos: [], created_at: at(3), reply_to: null }],
    reactions,
  })
}
const ids = (out) => out.posts.map((p) => p.id)
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

test('threadView: ?page=N, else ?from=<id>, else the newest', () => {
  assert.deepEqual(threadView({}), { kind: 'latest' })
  assert.deepEqual(threadView({ from: '64' }), { kind: 'from', fromId: 64 })
  assert.deepEqual(threadView({ page: '2' }), { kind: 'page', page: 2 })
  assert.deepEqual(threadView({ page: '2', from: '64' }), { kind: 'page', page: 2 })
  for (const bad of [{ page: '0' }, { page: 'x' }, { page: '-1' }, { from: 'abc' }, { from: '0' }, { page: ['1', '2'] }]) {
    assert.deepEqual(threadView(bad), { kind: 'latest' }, JSON.stringify(bad))
  }
})

test('archivePages: blocks of WINDOW replies, at least one page', () => {
  assert.equal(WINDOW, 50)
  assert.equal(archivePages(0), 1)
  assert.equal(archivePages(50), 1)
  assert.equal(archivePages(51), 2)
  assert.equal(archivePages(120), 3)
})

test('latest: the newest 50 replies, oldest first; the older ones: how many, where 50 more start, their page', async () => {
  const out = await getThread(thread(120), 5, null, { kind: 'latest' })
  assert.deepEqual(ids(out), span(71, 120))
  assert.deepEqual(out.older, { count: 70, fromId: 21, page: 2 })
  assert.equal(out.page, null)
})

test('latest: a short thread is all there, nothing older', async () => {
  assert.deepEqual(ids(await getThread(thread(30), 5, null, { kind: 'latest' })), span(1, 30))
  const fifty = await getThread(thread(50), 5, null, { kind: 'latest' })
  assert.deepEqual(ids(fifty), span(1, 50))
  assert.equal(fifty.older, null)
  assert.deepEqual(ids(await getThread(thread(0), 5, null, { kind: 'latest' })), [])
})

test('from: that reply to the end; 50 more start 50 replies earlier', async () => {
  const out = await getThread(thread(120), 5, null, { kind: 'from', fromId: 64 })
  assert.deepEqual(ids(out), span(64, 120))
  assert.deepEqual(out.older, { count: 63, fromId: 14, page: 2 })
  const near = await getThread(thread(120), 5, null, { kind: 'from', fromId: 10 })
  assert.deepEqual(near.older, { count: 9, fromId: 1, page: 1 })
  assert.equal((await getThread(thread(120), 5, null, { kind: 'from', fromId: 1 })).older, null)
})

test('from: a reply from another thread, or none, is the newest view', async () => {
  for (const fromId of [9999, 5000]) {
    assert.deepEqual(ids(await getThread(thread(120), 5, null, { kind: 'from', fromId })), span(71, 120))
  }
})

test('from: replies sent in the same instant keep their order by id', async () => {
  const db = thread(120, { posts: [{ id: 61, created_at: at(59) }] })   // 60 and 61 at the same time
  assert.deepEqual(ids(await getThread(db, 5, null, { kind: 'from', fromId: 61 })), span(61, 120))
  assert.deepEqual(ids(await getThread(db, 5, null, { kind: 'from', fromId: 60 })), span(60, 120))
})

test('from: past 1,000 replies, all of them (lib/rows.js readAll)', async () => {
  const out = await getThread(thread(2500), 5, null, { kind: 'from', fromId: 1 })
  assert.equal(out.posts.length, 2500)
})

test('page: fixed blocks from the start; past the last page, no replies', async () => {
  const one = await getThread(thread(120), 5, null, { kind: 'page', page: 1 })
  assert.deepEqual(ids(one), span(1, 50))
  assert.deepEqual(one.page, { n: 1, pages: 3 })
  assert.equal(one.older, null)
  assert.deepEqual(ids(await getThread(thread(120), 5, null, { kind: 'page', page: 3 })), span(101, 120))
  const past = await getThread(thread(120), 5, null, { kind: 'page', page: 4 })
  assert.deepEqual(ids(past), [])
  assert.deepEqual(past.page, { n: 4, pages: 3 })
})

test('a quote of a reply not loaded still shows its words', async () => {
  const db = thread(120, { posts: [{ id: 110, reply_to: 5 }] })
  const out = await getThread(db, 5, null, { kind: 'latest' })
  assert.deepEqual(out.quoted.map((p) => [p.id, p.author_name, p.body]), [[5, 'పాత', 'మాట 5']])
})

test('people: everyone in the thread, not only the loaded replies', async () => {
  const out = await getThread(thread(120), 5, null, { kind: 'latest' })
  assert.deepEqual([...out.people].sort(), ['new', 'old', 'raghu'])
})

test('stickers: on the opening post and the loaded replies', async () => {
  const db = thread(120, { reactions: [
    { id: 1, thread_id: 5, post_id: null, sticker: 'keka', user_id: 'u1' },
    { id: 2, thread_id: 5, post_id: 120, sticker: 'hahha', user_id: 'u2' },
    { id: 3, thread_id: 5, post_id: 3, sticker: 'hahha', user_id: 'u2' },
  ] })
  const out = await getThread(db, 5, 'u1', { kind: 'latest' })
  assert.deepEqual(out.stickers.map((s) => [s.code, s.n, s.mine]), [['keka', 1, true]])
  assert.deepEqual(out.posts.at(-1).stickers.map((s) => [s.code, s.n]), [['hahha', 1]])
})

test('threadPageMeta: the thread is canonical; ?from is for people only; ?page=N is its own page', () => {
  const t = { id: 5, title: 'రాయలసీమ రుచులు', reply_count: 113 }   // answered: not thin (lib/seo.js isThin)
  assert.deepEqual(threadPageMeta(t, { kind: 'latest' }), { canonical: '/racchabanda/t/5/rayalasima-ruchulu', title: 'రాయలసీమ రుచులు · రచ్చబండ' })
  assert.deepEqual(threadPageMeta(t, { kind: 'from', fromId: 64 }),
    { canonical: '/racchabanda/t/5/rayalasima-ruchulu', title: 'రాయలసీమ రుచులు · రచ్చబండ', robots: { index: false, follow: true } })
  assert.deepEqual(threadPageMeta(t, { kind: 'page', page: 2 }),
    { canonical: '/racchabanda/t/5/rayalasima-ruchulu?page=2', title: 'రాయలసీమ రుచులు · పేజీ 2 · రచ్చబండ' })
})

test('threadView: ?head=N, the first N replies (reading from the top); ?page beats it, it beats ?from', () => {
  assert.deepEqual(threadView({ head: '50' }), { kind: 'head', count: 50 })
  assert.deepEqual(threadView({ head: '50', page: '2' }), { kind: 'page', page: 2 })
  assert.deepEqual(threadView({ head: '50', from: '64' }), { kind: 'head', count: 50 })
  for (const bad of [{ head: '0' }, { head: 'x' }, { head: ['50', '100'] }]) assert.deepEqual(threadView(bad), { kind: 'latest' })
})

test('head: the first 50 from the start; the newer ones: how many, the next ?head, their archive page', async () => {
  const out = await getThread(thread(120), 5, null, { kind: 'head', count: 50 })
  assert.deepEqual(ids(out), span(1, 50))
  assert.deepEqual(out.newer, { count: 70, head: 100, page: 2 })
  assert.equal(out.older, null)
  const more = await getThread(thread(120), 5, null, { kind: 'head', count: 100 })
  assert.deepEqual(ids(more), span(1, 100))
  assert.deepEqual(more.newer, { count: 20, head: 150, page: 3 })
})

test('head: reaching the newest is the whole thread, nothing newer', async () => {
  const out = await getThread(thread(120), 5, null, { kind: 'head', count: 150 })
  assert.deepEqual(ids(out), span(1, 120))
  assert.equal(out.newer, null)
  assert.equal((await getThread(thread(120), 5, null, { kind: 'latest' })).newer, null)
})

test('head: past 1,000 replies, all of the first N', async () => {
  assert.equal((await getThread(thread(2500), 5, null, { kind: 'head', count: 1500 })).posts.length, 1500)
})

test('threadPageMeta: ?head is for people only, like ?from', () => {
  assert.deepEqual(threadPageMeta({ id: 5, title: 'రాయలసీమ రుచులు' }, { kind: 'head', count: 50 }),
    { canonical: '/racchabanda/t/5/rayalasima-ruchulu', title: 'రాయలసీమ రుచులు · రచ్చబండ', robots: { index: false, follow: true } })
})
