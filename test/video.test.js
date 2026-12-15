// node --test: YouTube links in posts (lib/video.js): which links are videos, their start and end
// times, the player's address, and the times the poster sets before sending
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { youtubeId, postVideos, parseTime, formatTime, cleanTimes, withTimes, applyVideoTimes, embedUrl, thumbUrl, playerEnded, VIDEO_MAX } from '../lib/video.js'

const ID = 'dQw4w9WgXcQ'   // any 11 characters of A-Z a-z 0-9 _ -

test('youtubeId finds the video in every kind of YouTube address', () => {
  for (const href of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&list=PL123&index=2`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=AbCdEfGh12345`,        // the YouTube app's Share button
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `http://www.youtube.com/watch?v=${ID}`,
  ]) {
    assert.equal(youtubeId(href)?.id, ID, href)
    assert.equal(youtubeId(href).short, false, href)
  }
})

test('youtubeId marks Shorts (they show tall)', () => {
  assert.deepEqual(youtubeId(`https://www.youtube.com/shorts/${ID}`), { id: ID, start: null, end: null, short: true })
  assert.equal(youtubeId(`https://youtube.com/shorts/${ID}?si=xyz`).short, true)
})

test('youtubeId reads the start time in YouTube\'s forms, and an end time', () => {
  const at = (q) => youtubeId(`https://youtu.be/${ID}?${q}`)
  assert.equal(at('t=135').start, 135)
  assert.equal(at('t=135s').start, 135)
  assert.equal(at('t=2m15s').start, 135)
  assert.equal(at('t=1h2m3s').start, 3723)
  assert.equal(at('start=135').start, 135)
  assert.equal(at('si=abc&t=135').start, 135)
  assert.equal(youtubeId(`https://www.youtube.com/watch?v=${ID}#t=1m`).start, 60)
  assert.deepEqual(at('t=135&end=160'), { id: ID, start: 135, end: 160, short: false })
  assert.equal(at('t=0').start, null, 'the beginning is no start time')
  assert.equal(at('t=abc').start, null)
  assert.equal(at('t=135&end=100').end, null, 'an end before the start is ignored')
})

test('youtubeId ignores everything that is not one video', () => {
  for (const href of [
    'https://www.youtube.com/', 'https://www.youtube.com/@somechannel', 'https://www.youtube.com/channel/UC123',
    'https://www.youtube.com/playlist?list=PL123', `https://www.youtube.com/clip/Ugkx${ID}`,
    'https://www.youtube.com/watch?v=short', `https://www.youtube.com/watch?v=${ID}x`, `https://youtu.be/${ID}x`,
    `https://music.youtube.com/watch?v=${ID}`, `https://notyoutube.com/watch?v=${ID}`, `https://youtube.com.evil.example/watch?v=${ID}`,
    `https://example.com/?u=https://youtu.be/${ID}`, `javascript:alert(1)//youtu.be/${ID}`, '', null, undefined, 'not a link',
  ]) {
    assert.equal(youtubeId(href), null, String(href))
  }
})

test('postVideos: the first VIDEO_MAX different videos of a post, in order, with their links', () => {
  assert.equal(VIDEO_MAX, 2)
  const text = `ఈ పాటలో వాడారు https://youtu.be/${ID}?t=90, ఇంకా https://www.youtube.com/shorts/aaaaaaaaaaa ` +
    `మళ్ళీ https://www.youtube.com/watch?v=${ID} చూడండి https://youtu.be/bbbbbbbbbbb https://example.com/x`
  const vids = postVideos(text)
  assert.deepEqual(vids.map((v) => v.id), [ID, 'aaaaaaaaaaa'], 'the same video twice counts once; a third stays a link')
  assert.equal(vids[0].href, `https://youtu.be/${ID}?t=90`, 'trailing punctuation is not part of the link (linkParts)')
  assert.equal(vids[0].start, 90)
  assert.equal(vids[1].short, true)
  assert.deepEqual(postVideos('ఏ లింకూ లేదు'), [])
  assert.deepEqual(postVideos(''), [])
  assert.deepEqual(postVideos(null), [])
})

test('parseTime takes m:ss, h:mm:ss and plain seconds', () => {
  assert.equal(parseTime('2:15'), 135)
  assert.equal(parseTime(' 02:15 '), 135)
  assert.equal(parseTime('1:02:03'), 3723)
  assert.equal(parseTime('135'), 135)
  assert.equal(parseTime('0:00'), 0)
  for (const bad of ['2:60', '1:2:3:4', 'abc', '-5', '2.5', '2:', ':15', '1:60:00']) assert.equal(parseTime(bad), null, bad)
})

test('formatTime writes seconds back as m:ss or h:mm:ss', () => {
  assert.equal(formatTime(135), '2:15')
  assert.equal(formatTime(5), '0:05')
  assert.equal(formatTime(3723), '1:02:03')
  assert.equal(formatTime(3600), '1:00:00')
})

test('cleanTimes: both optional; the end must come after the start', () => {
  assert.deepEqual(cleanTimes('', ''), { ok: true, start: null, end: null })
  assert.deepEqual(cleanTimes('2:15', ''), { ok: true, start: 135, end: null })
  assert.deepEqual(cleanTimes('', '2:40'), { ok: true, start: null, end: 160 })
  assert.deepEqual(cleanTimes('2:15', '2:40'), { ok: true, start: 135, end: 160 })
  assert.deepEqual(cleanTimes('0:00', '2:40'), { ok: true, start: null, end: 160 }, 'starting at 0:00 is no start time')
  assert.equal(cleanTimes('2:40', '2:15').ok, false)
  assert.equal(cleanTimes('2:15', '2:15').ok, false)
  assert.equal(cleanTimes('abc', '').ok, false)
  assert.equal(cleanTimes('', 'abc').ok, false)
  assert.match(cleanTimes('2:40', '2:15').error, /ముగింపు/)
})

test('withTimes sets t= and end= on the link and keeps the rest of it', () => {
  assert.equal(withTimes(`https://youtu.be/${ID}?si=abc`, { start: 135, end: 160 }), `https://youtu.be/${ID}?si=abc&t=135&end=160`)
  assert.equal(withTimes(`https://www.youtube.com/watch?v=${ID}&t=10`, { start: 135, end: null }), `https://www.youtube.com/watch?v=${ID}&t=135`)
  assert.equal(withTimes(`https://youtu.be/${ID}?start=10&end=20`, { start: null, end: null }), `https://youtu.be/${ID}`, 'times taken off')
  assert.equal(withTimes(`https://youtu.be/${ID}?t=1m`, { start: 135, end: 160 }), `https://youtu.be/${ID}?t=135&end=160`)
  assert.equal(withTimes(`https://www.youtube.com/watch?v=${ID}#t=60`, { start: 135, end: null }), `https://www.youtube.com/watch?v=${ID}&t=135`, 'a #t= is replaced too')
  const back = youtubeId(withTimes(`https://youtu.be/${ID}`, { start: 135, end: 160 }))
  assert.deepEqual([back.start, back.end], [135, 160], 'what withTimes writes, youtubeId reads')
})

test('applyVideoTimes rewrites only the links it is given, everywhere they appear', () => {
  const a = `https://youtu.be/${ID}`, b = 'https://youtu.be/aaaaaaaaaaa'
  const text = `ఇది ${a} చూడండి. అది ${b}.`
  assert.equal(applyVideoTimes(text, [{ href: a, start: 135, end: 160 }]), `ఇది ${a}?t=135&end=160 చూడండి. అది ${b}.`)
  assert.equal(applyVideoTimes(text, []), text)
  assert.equal(applyVideoTimes(text, [{ href: a, start: null, end: null }]), text, 'no times: the link is left as typed')
})

test('embedUrl: the privacy-enhanced player, starting on tap, with the times', () => {
  assert.equal(embedUrl({ id: ID, start: null, end: null }), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0`)
  assert.equal(embedUrl({ id: ID, start: null, end: 160 }), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&end=160`)
})

test('embedUrl: a clip with a start time asks the player for its messages (the replay button)', () => {
  assert.equal(embedUrl({ id: ID, start: 135, end: 160 }),
    `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&start=135&end=160&enablejsapi=1`)
  assert.equal(embedUrl({ id: ID, start: 135, end: null }),
    `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&start=135&enablejsapi=1`)
})

test('playerEnded: the player\'s message that the video stopped at its end', () => {
  assert.equal(playerEnded('{"event":"onStateChange","info":0}'), true)
  assert.equal(playerEnded('{"event":"infoDelivery","info":{"playerState":0,"currentTime":160}}'), true)
  assert.equal(playerEnded({ event: 'onStateChange', info: 0 }), true, 'already parsed')
  assert.equal(playerEnded('{"event":"onStateChange","info":1}'), false, 'playing')
  assert.equal(playerEnded('{"event":"onStateChange","info":2}'), false, 'paused')
  assert.equal(playerEnded('{"event":"infoDelivery","info":{"currentTime":12}}'), false)
  assert.equal(playerEnded('{"event":"onReady"}'), false)
  for (const junk of ['not json', '', null, undefined, 42, '{"info":0}', '[0]']) assert.equal(playerEnded(junk), false, String(junk))
})

test('thumbUrl: the video\'s picture from YouTube\'s image server', () => {
  assert.equal(thumbUrl(ID), `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`)
})
