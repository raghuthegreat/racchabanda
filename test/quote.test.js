// node --test: what a quoted reply shows above the reply that quotes it (lib/quote.js, #66)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quoteOf, quoteSnippet, QUOTE_MAX } from '../lib/quote.js'

const P = (id, extra = {}) => ({ id, author_name: 'సీత', body: 'మా వైపు బేగ అంటే త్వరగా', photos: [], ...extra })
const byId = (...posts) => new Map(posts.map((p) => [p.id, p]))

test('quoteOf: no quote -> null', () => {
  assert.equal(quoteOf(P(2), byId(P(1))), null)
  assert.equal(quoteOf(P(2, { reply_to: null }), byId(P(1))), null)
})

test('quoteOf: the quoted reply\'s id, writer and opening words', () => {
  assert.deepEqual(quoteOf(P(2, { reply_to: 1 }), byId(P(1), P(2))),
    { id: 1, author: 'సీత', text: 'మా వైపు బేగ అంటే త్వరగా', photo: false, deleted: false })
})

test('quoteOf: read from the original each time, so an edit shows', () => {
  const original = P(1)
  const map = byId(original)
  original.body = 'సవరించిన మాట'
  assert.equal(quoteOf(P(2, { reply_to: 1 }), map).text, 'సవరించిన మాట')
})

test('quoteOf: a quoted reply that is gone says so', () => {
  assert.deepEqual(quoteOf(P(2, { reply_to: 1 }), byId(P(2))), { id: 1, author: '', text: '', photo: false, deleted: true })
})

test('quoteOf: a photo-only reply is marked as a photo; with text, the text shows', () => {
  const q = quoteOf(P(2, { reply_to: 1 }), byId(P(1, { body: '', photos: [{ full: 'a', thumb: 'b' }] })))
  assert.equal(q.text, '')
  assert.equal(q.photo, true)
  const t = quoteOf(P(2, { reply_to: 1 }), byId(P(1, { body: 'ఇదిగో', photos: [{ full: 'a', thumb: 'b' }] })))
  assert.equal(t.text, 'ఇదిగో')
  assert.equal(t.photo, true)
})

test('quoteOf: no name on the original -> ఎవరో, as the bubbles say', () => {
  assert.equal(quoteOf(P(2, { reply_to: 1 }), byId(P(1, { author_name: '' }))).author, 'ఎవరో')
})

test('quoteSnippet: one line, at most QUOTE_MAX characters, cut at a word with …', () => {
  assert.equal(QUOTE_MAX, 80)
  assert.equal(quoteSnippet('  ఒకటి\n\nరెండు   మూడు  '), 'ఒకటి రెండు మూడు')
  const long = 'పదం '.repeat(40).trim()
  const s = quoteSnippet(long)
  assert.ok(s.length <= QUOTE_MAX + 1, s.length)
  assert.ok(s.endsWith('…'))
  assert.ok(!s.slice(0, -1).endsWith(' '), 'no space before …')
  assert.ok(long.startsWith(s.slice(0, -1)), 'cut at a whole word')
  assert.equal(quoteSnippet('a'.repeat(100)), 'a'.repeat(QUOTE_MAX) + '…', 'one long word: cut where it must')
  assert.equal(quoteSnippet(''), '')
  assert.equal(quoteSnippet(null), '')
})
