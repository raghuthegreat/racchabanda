// node --test: reading every row of a thread past Supabase's 1,000-row cap (lib/rows.js readAll),
// in getThread (lib/forum.js) and the store's thread-wide reads (lib/store.js). The fake answers
// like Supabase: a query without .range() gets the first 1,000 rows only, and never more than
// 1,000 at once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readAll, ROWS_MAX } from '../lib/rows.js'
import { getThread } from '../lib/forum.js'
import { supabaseStore } from '../lib/store.js'

function cappedDb(tables, { fail } = {}) {
  const queries = []
  return {
    queries,
    from(table) {
      const q = { table, calls: [] }
      queries.push(q)
      const builder = new Proxy({}, {
        get(_, name) {
          if (name === 'then') {
            return (resolve) => {
              const rows = tables[table]
              if (q.calls.some((c) => c[0] === 'maybeSingle')) return resolve({ data: rows, error: null })
              if (fail && fail(q)) return resolve({ data: null, error: { message: 'boom' } })
              const r = q.calls.find((c) => c[0] === 'range')
              const from = r ? r[1] : 0
              const to = Math.min(r ? r[2] : 999, from + 999)
              resolve({ data: (rows || []).slice(from, to + 1), error: null })
            }
          }
          return (...args) => { q.calls.push([name, ...args]); return builder }
        },
      })
      return builder
    },
  }
}
const ranges = (db, table) => db.queries.filter((q) => q.table === table)
  .map((q) => q.calls.filter((c) => c[0] === 'range').map((c) => c.slice(1))[0])
const rows = (n, make = (i) => ({ id: i + 1 })) => Array.from({ length: n }, (_, i) => make(i))

test('readAll: 2,500 rows come back whole and in order, 1,000 at a time', async () => {
  const db = cappedDb({ posts: rows(2500) })
  const out = await readAll(() => db.from('posts').select('id'))
  assert.equal(ROWS_MAX, 1000)
  assert.equal(out.length, 2500)
  assert.deepEqual(out.map((r) => r.id), rows(2500).map((r) => r.id))
  assert.deepEqual(ranges(db, 'posts'), [[0, 999], [1000, 1999], [2000, 2999]])
})

test('readAll: exactly 1,000 rows -> a second request, empty, ends it', async () => {
  const db = cappedDb({ posts: rows(1000) })
  const out = await readAll(() => db.from('posts').select('id'))
  assert.equal(out.length, 1000)
  assert.deepEqual(ranges(db, 'posts'), [[0, 999], [1000, 1999]])
})

test('readAll: a small thread is one request, as before', async () => {
  const db = cappedDb({ posts: rows(10) })
  assert.equal((await readAll(() => db.from('posts').select('id'))).length, 10)
  assert.deepEqual(ranges(db, 'posts'), [[0, 999]])
})

test('readAll: no rows -> []', async () => {
  const db = cappedDb({ posts: [] })
  assert.deepEqual(await readAll(() => db.from('posts').select('id')), [])
})

test('readAll: a failing chunk throws, never half the rows', async () => {
  const db = cappedDb({ posts: rows(2500) }, { fail: (q) => q.calls.some((c) => c[0] === 'range' && c[1] === 1000) })
  await assert.rejects(readAll(() => db.from('posts').select('id')), /supabase: boom/)
})

test('getThread: 2,500 replies and 1,200 stickers all come back (no 1,000 cap)', async () => {
  const db = cappedDb({
    threads: { id: 5, title: 'రాయలసీమ రుచులు' },
    posts: rows(2500, (i) => ({ id: i + 1, body: `మాట ${i + 1}` })),
    reactions: rows(1200, (i) => ({ id: i + 1, post_id: 2500, sticker: 'keka', user_id: `u${i}` })),
  })
  const out = await getThread(db, 5, 'u1')
  assert.equal(out.posts.length, 2500)
  assert.equal(out.posts[2499].body, 'మాట 2500')
  assert.deepEqual(out.posts[2499].stickers.map((s) => [s.code, s.n]), [['keka', 1200]])
})

test('getThread: replies by time then id, stickers by id, so the chunks line up', async () => {
  const db = cappedDb({ threads: { id: 5 }, posts: [], reactions: [] })
  await getThread(db, 5)
  const order = (table) => db.queries.find((q) => q.table === table).calls.filter((c) => c[0] === 'order').map((c) => c[1])
  assert.deepEqual(order('posts'), ['created_at', 'id'])
  assert.deepEqual(order('reactions'), ['id'])
})

test('store.participants: everyone who replied, even past 1,000 replies', async () => {
  const db = cappedDb({ posts: rows(1500, (i) => ({ id: i + 1, author_id: i < 1400 ? 'u1' : `late${i}` })) })
  const people = await supabaseStore(db).participants(5)
  assert.equal(people.length, 101)
  assert.ok(people.includes('late1499'))
  assert.deepEqual(db.queries[0].calls.filter((c) => c[0] === 'order').map((c) => c[1]), ['id'])
})

test('store.threadPhotos: every reply photo, even past 1,000 replies (so none is left in S3)', async () => {
  const db = cappedDb({
    threads: { photos: [{ full: 'f0' }] },
    posts: rows(1500, (i) => ({ id: i + 1, photos: [{ full: `f${i + 1}` }] })),
  })
  const photos = await supabaseStore(db).threadPhotos(5)
  assert.equal(photos.length, 1501)
  assert.equal(photos[1500].full, 'f1500')
})
