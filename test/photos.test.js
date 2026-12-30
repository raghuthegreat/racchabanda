// node --test: photo rules (lib/photos.js)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanPhotos, fitSize, photoBase, photoAlt, imageFiles, PHOTOS_MAX, FULL_PX, THUMB_PX } from '../lib/photos.js'

const BASE = 'https://yaasalu-staging.s3.amazonaws.com/forum/'
const P = (n, extra = {}) => ({ full: `${BASE}2026-11/${'a'.repeat(15)}${n}.jpg`, thumb: `${BASE}2026-11/${'a'.repeat(15)}${n}-t.jpg`, w: 2048, h: 1536, ...extra })

test('sizes: full 2048px, thumbnail 480px, at most 4 photos', () => {
  assert.deepEqual([FULL_PX, THUMB_PX, PHOTOS_MAX], [2048, 480, 4])
})

test('photoBase: from PHOTOS_BASE_URL, with a trailing slash; none -> null (photos off)', () => {
  assert.equal(photoBase({ PHOTOS_BASE_URL: 'https://yaasalu-staging.s3.amazonaws.com/forum' }), BASE)
  assert.equal(photoBase({}), null)
})

test('fitSize: longest side to the limit, never enlarged, whole pixels', () => {
  assert.deepEqual(fitSize(4000, 3000, 2048), { w: 2048, h: 1536 })
  assert.deepEqual(fitSize(3000, 4000, 2048), { w: 1536, h: 2048 })
  assert.deepEqual(fitSize(800, 600, 2048), { w: 800, h: 600 })
  assert.deepEqual(fitSize(4032, 3024, 480), { w: 480, h: 360 })
  assert.deepEqual(fitSize(1001, 3, 480), { w: 480, h: 1 })
})

test('cleanPhotos: our own forum/ uploads in this bucket pass, cleaned to {full, thumb, w, h}', () => {
  assert.deepEqual(cleanPhotos([P(1, { extra: 'dropped' })], BASE), { ok: true, value: [P(1)] })
  assert.deepEqual(cleanPhotos(undefined, BASE), { ok: true, value: [] })
  assert.deepEqual(cleanPhotos([], null), { ok: true, value: [] })
})

test('cleanPhotos: refused when it is not ours or not sane', () => {
  const bad = [
    [P(1), P(2), P(3), P(4), P(5)],                                                     // more than 4
    [P(1, { full: 'https://evil.example/forum/2026-11/x.jpg' })],                          // elsewhere
    [P(1, { full: 'https://yaasalu.s3.amazonaws.com/forum/2026-11/x.jpg' })],              // another bucket
    [P(1, { full: BASE.replace('forum/', 'images/') + 'yaasalu-image-1-x.jpg' })],         // a word photo
    [P(1, { thumb: `${BASE}2026-11/other-t.jpg` })],                                       // thumb of another photo
    [P(1, { full: `${BASE}2026-11/../x.jpg` })],
    [P(1, { w: 0 })], [P(1, { h: 5000 })], [P(1, { w: '2048' })],
    'not a list', [null], [P(1)].concat([P(1)]),                                           // the same photo twice
  ]
  for (const b of bad) assert.equal(cleanPhotos(b, BASE).ok, false, JSON.stringify(b).slice(0, 80))
  assert.equal(cleanPhotos([P(1)], null).ok, false, 'photos off -> refused')
})

test('photoAlt: the thread title and the photo\'s number (search engines read it; so do screen readers)', () => {
  assert.equal(photoAlt('రాయలసీమ రుచులు', 0, 1), 'రాయలసీమ రుచులు · ఫోటో')
  assert.equal(photoAlt('రాయలసీమ రుచులు', 1, 3), 'రాయలసీమ రుచులు · ఫోటో 2')
  assert.equal(photoAlt('', 0, 2), 'ఫోటో 1')
  assert.equal(photoAlt(undefined, 0, 1), 'ఫోటో')
})

test('imageFiles: a drop or paste keeps the images, at most the free slots, and says what it left out', () => {
  const img = (n, type = 'image/jpeg') => ({ name: `${n}.jpg`, type })
  const doc = { name: 'a.pdf', type: 'application/pdf' }
  assert.deepEqual(imageFiles([img(1), img(2, 'image/png')], 4), { files: [img(1), img(2, 'image/png')], error: '' })
  assert.deepEqual(imageFiles([doc], 4), { files: [], error: 'ఫోటోలు మాత్రమే' })
  assert.deepEqual(imageFiles([img(1), doc], 4), { files: [img(1)], error: 'ఫోటోలు మాత్రమే' })
  assert.deepEqual(imageFiles([img(1), img(2), img(3)], 2), { files: [img(1), img(2)], error: `${PHOTOS_MAX} ఫోటోల వరకే` })
  assert.deepEqual(imageFiles([img(1)], 0), { files: [], error: `${PHOTOS_MAX} ఫోటోల వరకే` })
  assert.deepEqual(imageFiles([], 4), { files: [], error: '' })
  assert.deepEqual(imageFiles(null, 4), { files: [], error: '' })
})
