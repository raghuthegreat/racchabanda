// node --test: sharing a thread (lib/share.js, #67): the title, a new line, the thread's address
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { threadShare, whatsappUrl } from '../lib/share.js'

const T = { id: 2, title: '"దీవి ఏసింది" అంటారా మీ ఊర్లో?' }

test('threadShare: the address is this site + /racchabanda + the thread\'s English-letter path', () => {
  const s = threadShare(T, 'https://www.yaasalu.com')
  assert.equal(s.url, 'https://www.yaasalu.com/racchabanda/t/2/divi-esindi-antara-mi-urlo')
  assert.equal(s.title, '"దీవి ఏసింది" అంటారా మీ ఊర్లో?')
})

test('threadShare: the text is the title, a new line, then the address', () => {
  const s = threadShare(T, 'https://www.yaasalu.com')
  assert.equal(s.text, '"దీవి ఏసింది" అంటారా మీ ఊర్లో?\nhttps://www.yaasalu.com/racchabanda/t/2/divi-esindi-antara-mi-urlo')
})

test('threadShare: staging shares staging links; a trailing slash on the origin is fine', () => {
  assert.equal(threadShare(T, 'https://yaasa.herokuapp.com/').url, 'https://yaasa.herokuapp.com/racchabanda/t/2/divi-esindi-antara-mi-urlo')
})

test('whatsappUrl: wa.me with the text encoded (Telugu, quotes, the new line)', () => {
  const url = whatsappUrl('"బేగ" అంటే?\nhttps://x.test/racchabanda/t/1/bega')
  assert.ok(url.startsWith('https://wa.me/?text='))
  assert.equal(decodeURIComponent(url.slice('https://wa.me/?text='.length)), '"బేగ" అంటే?\nhttps://x.test/racchabanda/t/1/bega')
  assert.ok(!/[\s"]/.test(url), 'no raw spaces, quotes or new lines in the address')
})
