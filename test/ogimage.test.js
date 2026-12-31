// node --test: a thread's link-preview picture (lib/ogimage.js, #41 step 4). The site draws it
// (/og/racchabanda.png, backend/og_image.py thread_card); the forum's server signs title, word and
// region with FORUM_TOKEN so the site draws only what the forum asked for. The fixed example is
// also in the site's checks/check_og_thread.py: both sides must agree.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardSignature, threadImageUrl } from '../lib/ogimage.js'

const ENV = { FORUM_TOKEN: 'test-forum-token', SITE_API_URL: 'https://www.yaasalu.com' }
const T = { id: 2, title: '"దీవి ఏసింది" అంటారా మీ ఊర్లో?', word: 'దీవి ఏసింది', region: 'ఉత్తరాంధ్ర' }

test('cardSignature: the fixed example, the same as the site\'s check', () => {
  assert.equal(cardSignature(T.title, T.word, T.region, 'test-forum-token'), 'cd31ab3a19c0785f')
})

test('cardSignature: every field counts; no token signs nothing', () => {
  const sigs = new Set([
    cardSignature(T.title, T.word, T.region, 'k'), cardSignature(T.title, '', T.region, 'k'),
    cardSignature(T.title, T.word, '', 'k'), cardSignature(T.title + '!', T.word, T.region, 'k'),
  ])
  assert.equal(sigs.size, 4)
  assert.equal(cardSignature(T.title, T.word, T.region, ''), '')
})

test('threadImageUrl: the site\'s /og/racchabanda.png with the fields and the signature', () => {
  const url = new URL(threadImageUrl(T, ENV))
  assert.equal(url.origin + url.pathname, 'https://www.yaasalu.com/og/racchabanda.png')
  assert.equal(url.searchParams.get('t'), T.title)
  assert.equal(url.searchParams.get('w'), T.word)
  assert.equal(url.searchParams.get('r'), T.region)
  assert.equal(url.searchParams.get('s'), 'cd31ab3a19c0785f')
})

test('threadImageUrl: no word or region -> left out, signed as empty', () => {
  const url = new URL(threadImageUrl({ id: 5, title: 'బేగ అంటే?', word: null, region: '' }, ENV))
  assert.equal(url.searchParams.has('w'), false)
  assert.equal(url.searchParams.has('r'), false)
  assert.equal(url.searchParams.get('s'), cardSignature('బేగ అంటే?', '', '', 'test-forum-token'))
})

test('threadImageUrl: staging points at staging\'s site', () => {
  const url = threadImageUrl(T, { ...ENV, SITE_API_URL: 'https://yaasa.herokuapp.com/' })
  assert.ok(url.startsWith('https://yaasa.herokuapp.com/og/racchabanda.png?'), url)
})

test('threadImageUrl: no FORUM_TOKEN -> the site card', () => {
  assert.equal(threadImageUrl(T, { SITE_API_URL: 'https://www.yaasalu.com' }), 'https://www.yaasalu.com/og/site.png')
})
