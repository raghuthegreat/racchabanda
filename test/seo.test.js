// node --test: what search engines read (#41 steps 1 and 2): the sitemap's entries
// (app/sitemap.js) and a thread page's structured data (JSON-LD DiscussionForumPosting)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sitemapEntries, threadJsonLd, jsonLdText, threadPageMeta, isThin, THIN_CHARS, SITE } from '../lib/seo.js'
import { sitemapThreads, SITEMAP_MAX } from '../lib/forum.js'

const T = (id, extra = {}) => ({ id, title: 'బేగా అంటే ఏమిటి?', body: 'మా ఊళ్ళో బేగా అంటారు.', word: 'బేగ', region: null,
  reply_count: 0, author_id: 'u1', author_name: 'సీత', created_at: '2026-11-20T10:00:00Z', edited_at: null,
  last_activity_at: '2026-11-21T10:00:00Z', photos: [], ...extra })
const P = (id, extra = {}) => ({ id, author_id: 'u2', author_name: 'రాము', body: `జవాబు ${id}`, photos: [],
  created_at: '2026-11-21T09:00:00Z', edited_at: null, ...extra })

test('SITE: the forum lives at www.yaasalu.com/racchabanda', () => {
  assert.equal(SITE, 'https://www.yaasalu.com')
})

test('sitemapEntries: the front page, then every thread at its own slug address, with its last activity', () => {
  const out = sitemapEntries([T(2, { reply_count: 1, last_activity_at: '2026-12-01T08:00:00Z' }), T(1, { title: '🙂', reply_count: 3, last_activity_at: '2026-11-21T10:00:00Z' })])
  assert.deepEqual(out, [
    { url: 'https://www.yaasalu.com/racchabanda', lastModified: '2026-12-01T08:00:00Z' },
    { url: 'https://www.yaasalu.com/racchabanda/t/2/bega-ante-emiti', lastModified: '2026-12-01T08:00:00Z' },
    { url: 'https://www.yaasalu.com/racchabanda/t/1', lastModified: '2026-11-21T10:00:00Z' },
  ])
})

test('sitemapEntries: no threads -> only the front page, without a date', () => {
  assert.deepEqual(sitemapEntries([]), [{ url: 'https://www.yaasalu.com/racchabanda' }])
})

test('sitemapThreads: id, title, last activity, replies and opening post of every thread (for thin ones), newest first, at most SITEMAP_MAX', async () => {
  const calls = []
  const builder = new Proxy({}, {
    get(_, name) {
      if (name === 'then') return (resolve) => resolve({ data: [T(2), T(1)], error: null })
      return (...args) => { calls.push([name, ...args]); return builder }
    },
  })
  const db = { from(table) { calls.push(['from', table]); return builder } }
  const out = await sitemapThreads(db)
  assert.deepEqual(out.map((t) => t.id), [2, 1])
  assert.deepEqual(calls[0], ['from', 'threads'])
  assert.deepEqual(calls.find((c) => c[0] === 'select'), ['select', 'id,title,last_activity_at,reply_count,body'])
  assert.deepEqual(calls.find((c) => c[0] === 'order'), ['order', 'last_activity_at', { ascending: false }])
  assert.deepEqual(calls.find((c) => c[0] === 'range'), ['range', 0, SITEMAP_MAX - 1])
  assert.ok(SITEMAP_MAX >= 1000)
})

test('threadJsonLd: a DiscussionForumPosting with the thread, its author, dates and replies as comments', () => {
  const ld = threadJsonLd(T(2, { reply_count: 2, edited_at: '2026-11-20T11:00:00Z' }), [P(10), P(11, { author_name: 'లక్ష్మి' })])
  assert.equal(ld['@context'], 'https://schema.org')
  assert.equal(ld['@type'], 'DiscussionForumPosting')
  assert.equal(ld.url, 'https://www.yaasalu.com/racchabanda/t/2/bega-ante-emiti')
  assert.equal(ld.headline, 'బేగా అంటే ఏమిటి?')
  assert.equal(ld.text, 'మా ఊళ్ళో బేగా అంటారు.')
  assert.deepEqual(ld.author, { '@type': 'Person', name: 'సీత', url: 'https://www.yaasalu.com/user/u1' })
  assert.equal(ld.datePublished, '2026-11-20T10:00:00Z')
  assert.equal(ld.dateModified, '2026-11-20T11:00:00Z')
  assert.equal(ld.inLanguage, 'te')
  assert.deepEqual(ld.interactionStatistic, { '@type': 'InteractionCounter', interactionType: 'https://schema.org/CommentAction', userInteractionCount: 2 })
  assert.deepEqual(ld.comment, [
    { '@type': 'Comment', text: 'జవాబు 10', author: { '@type': 'Person', name: 'రాము', url: 'https://www.yaasalu.com/user/u2' }, datePublished: '2026-11-21T09:00:00Z' },
    { '@type': 'Comment', text: 'జవాబు 11', author: { '@type': 'Person', name: 'లక్ష్మి', url: 'https://www.yaasalu.com/user/u2' }, datePublished: '2026-11-21T09:00:00Z' },
  ])
})

test('threadJsonLd: the reply count is the replies on the page when the stored count lags', () => {
  const ld = threadJsonLd(T(2, { reply_count: 0 }), [P(10)])
  assert.equal(ld.interactionStatistic.userInteractionCount, 1)
})

test('threadJsonLd: no body -> the title is the text; never edited -> no dateModified; no replies -> no comment list', () => {
  const ld = threadJsonLd(T(3, { body: '' }), [])
  assert.equal(ld.text, 'బేగా అంటే ఏమిటి?')
  assert.equal('dateModified' in ld, false)
  assert.equal('comment' in ld, false)
  assert.equal(ld.interactionStatistic.userInteractionCount, 0)
})

test('threadJsonLd: photos as images (the full-size ones); a photo-only reply has its picture instead of text', () => {
  const photo = { full: 'https://yaasalu.s3.amazonaws.com/forum/2026-11/0123456789abcdef.jpg', thumb: 'https://yaasalu.s3.amazonaws.com/forum/2026-11/0123456789abcdef-t.jpg', w: 800, h: 600 }
  const ld = threadJsonLd(T(4, { photos: [photo] }), [P(12, { body: '', photos: [photo] })])
  assert.deepEqual(ld.image, [photo.full])
  assert.deepEqual(ld.comment[0].image, [photo.full])
  assert.equal('text' in ld.comment[0], false)
})

test('threadJsonLd: a reply with neither text nor photos is left out; no author name -> no author', () => {
  const ld = threadJsonLd(T(5, { author_name: '' }), [P(13, { body: '  ' }), P(14)])
  assert.deepEqual(ld.comment.map((c) => c.text), ['జవాబు 14'])
  assert.equal('author' in ld, false)
})

test('threadJsonLd: an author url is their profile on the site (Search Console: author.url), the id encoded', () => {
  const ld = threadJsonLd(T(6, { author_id: '1078 a/b' }), [P(15, { author_id: 117234 })])
  assert.equal(ld.author.url, 'https://www.yaasalu.com/user/1078%20a%2Fb')
  assert.equal(ld.comment[0].author.url, 'https://www.yaasalu.com/user/117234')
})

test('threadJsonLd: no author id -> the name alone, as before', () => {
  const ld = threadJsonLd(T(7, { author_id: null }), [P(16, { author_id: '' })])
  assert.deepEqual(ld.author, { '@type': 'Person', name: 'సీత' })
  assert.deepEqual(ld.comment[0].author, { '@type': 'Person', name: 'రాము' })
})

test('jsonLdText: JSON that can sit inside a <script> tag (no "</script>" can end it early)', () => {
  const text = jsonLdText({ text: '</script><script>alert(1)</script> & <!--' })
  assert.equal(text.includes('<'), false)
  assert.deepEqual(JSON.parse(text), { text: '</script><script>alert(1)</script> & <!--' })
})

test('isThin: no replies and an opening post under THIN_CHARS characters (spaces at the ends not counted)', () => {
  assert.equal(THIN_CHARS, 300)
  assert.equal(isThin(T(1, { title: 'పలేమరికి అంటే ఏమిటి ?', body: 'పలేమరికి అంటే అర్ధం తెలుసా' })), true)
  assert.equal(isThin(T(1, { body: '' })), true)
  assert.equal(isThin(T(1, { body: null })), true)
  assert.equal(isThin(T(1, { body: `  ${'అ'.repeat(299)}  ` })), true)
  assert.equal(isThin(T(1, { body: 'అ'.repeat(300) })), false)
  assert.equal(isThin(T(1, { reply_count: 1 })), false)
})

test('sitemapEntries: a thin thread is left out until it is answered', () => {
  const out = sitemapEntries([T(2, { reply_count: 1 }), T(1)])
  assert.deepEqual(out.map((e) => e.url), ['https://www.yaasalu.com/racchabanda', 'https://www.yaasalu.com/racchabanda/t/2/bega-ante-emiti'])
})

test('threadPageMeta: a thin thread is noindex, follow (people still see it); answered, it is indexed', () => {
  assert.deepEqual(threadPageMeta(T(1), { kind: 'latest' }).robots, { index: false, follow: true })
  assert.equal(threadPageMeta(T(1, { reply_count: 1 }), { kind: 'latest' }).robots, undefined)
})
