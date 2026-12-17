// YouTube links in posts (#64), and Instagram reels (#76, below): a link to one video shows as the video under the text
// (components/YouTubeEmbed.js); the link itself stays in the text. Nothing is stored apart from
// the text: start and end times live in the link (t= and end=), set by the poster in the fields
// under the text box (components/VideoTimes.js) or by YouTube's own "Start at".
import { linkParts } from './text.js'

export const VIDEO_MAX = 2   // videos shown per post; more stay plain links

const ID_RE = /^[A-Za-z0-9_-]{11}$/
const YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const NOCOOKIE = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com'])

// YouTube's time forms: 135, 135s, 2m15s, 1h2m3s -> seconds; anything else -> null
function ytTime(value) {
  const s = String(value ?? '').trim()
  if (/^\d+s?$/.test(s)) return parseInt(s, 10)
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(s)
  if (!s || !m) return null
  return (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0))
}

// "https://youtu.be/<id>?t=135&end=160" -> {id, start: 135, end: 160, short: false}; null for
// anything that is not one YouTube video (a channel, playlist, clip, another site, ...)
export function youtubeId(href) {
  if (typeof href !== 'string' || !href) return null
  let u
  try { u = new URL(href) } catch (e) { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.toLowerCase()
  const parts = u.pathname.split('/').filter(Boolean)
  let id = null, short = false
  if (host === 'youtu.be') {
    if (parts.length === 1) id = parts[0]
  } else if (YOUTUBE.has(host)) {
    if (parts.length === 1 && parts[0] === 'watch') id = u.searchParams.get('v')
    else if (parts.length === 2 && ['shorts', 'live', 'embed'].includes(parts[0])) { id = parts[1]; short = parts[0] === 'shorts' }
  } else if (NOCOOKIE.has(host)) {
    if (parts.length === 2 && parts[0] === 'embed') id = parts[1]
  }
  if (!id || !ID_RE.test(id)) return null
  const hashT = /^#t=(.+)$/.exec(u.hash)
  let start = ytTime(u.searchParams.get('t') ?? u.searchParams.get('start') ?? (hashT ? hashT[1] : null))
  if (!start) start = null   // 0 or unreadable: from the beginning
  let end = ytTime(u.searchParams.get('end'))
  if (!end || end <= (start || 0)) end = null
  return { id, start, end, short }
}

// Instagram reels and posts (#76): instagram.com/reel/<code>, /reels/<code> or /p/<code>
// (www, m. or neither; an /embed/ after it allowed; ?igsh= and other tracking bits ignored)
// -> {kind: 'instagram', id, path: 'reel' | 'p'}; null for profiles, stories, other sites, ...
const INSTAGRAM = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com'])
const IG_CODE_RE = /^[A-Za-z0-9_-]{5,64}$/

export function instagramId(href) {
  if (typeof href !== 'string' || !href) return null
  let u
  try { u = new URL(href) } catch (e) { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  if (!INSTAGRAM.has(u.hostname.toLowerCase())) return null
  const parts = u.pathname.split('/').filter(Boolean)
  if (parts.length === 3 && parts[2] === 'embed') parts.pop()
  if (parts.length !== 2 || !['reel', 'reels', 'p'].includes(parts[0]) || !IG_CODE_RE.test(parts[1])) return null
  return { kind: 'instagram', id: parts[1], path: parts[0] === 'p' ? 'p' : 'reel' }
}

// Instagram's own player for one reel or post (no embed.js: InstagramEmbed.js sizes it)
export function instagramEmbedUrl({ id, path }) {
  return `https://www.instagram.com/${path}/${id}/embed/`
}

// The first VIDEO_MAX different videos of a post's text, YouTube and Instagram together, in
// order: [{kind: 'youtube', id, start, end, short, href}] or [{kind: 'instagram', id, path, href}]
export function postVideos(text) {
  const out = []
  for (const p of linkParts(text)) {
    if (!p.href || out.length >= VIDEO_MAX) continue
    const yt = youtubeId(p.href)
    const v = yt ? { kind: 'youtube', ...yt } : instagramId(p.href)
    if (v && !out.some((o) => o.kind === v.kind && o.id === v.id)) out.push({ ...v, href: p.href })
  }
  return out
}

// What the poster types: "2:15", "1:02:03" or "135" -> seconds; null when it isn't a time
export function parseTime(value) {
  const s = String(value ?? '').trim()
  if (/^\d+$/.test(s)) return parseInt(s, 10)
  let m = /^(\d+):([0-5]\d)$/.exec(s)
  if (m) return +m[1] * 60 + +m[2]
  m = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(s)
  if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3]
  return null
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

// The two fields under the text box, both optional: {ok, start, end} in seconds (null = not set),
// or {ok: false, error}
export function cleanTimes(startText, endText) {
  const blank = (v) => !String(v ?? '').trim()
  const start = blank(startText) ? null : parseTime(startText)
  if (!blank(startText) && start === null) return { ok: false, error: 'మొదలు సమయం 2:15 లా రాయండి' }
  const end = blank(endText) ? null : parseTime(endText)
  if (!blank(endText) && end === null) return { ok: false, error: 'ముగింపు సమయం 2:40 లా రాయండి' }
  if (end !== null && end <= (start || 0)) return { ok: false, error: 'ముగింపు సమయం మొదలు తర్వాత ఉండాలి' }
  return { ok: true, start: start || null, end }
}

// The link with t= and end= set (or taken off when null); its other parts (v=, si=, ...) kept
export function withTimes(href, { start = null, end = null } = {}) {
  const u = new URL(href)
  for (const k of ['t', 'start', 'end']) u.searchParams.delete(k)
  if (/^#t=/.test(u.hash)) u.hash = ''
  if (start) u.searchParams.append('t', String(start))
  if (end) u.searchParams.append('end', String(end))
  return u.toString()
}

// The text with each given link rewritten by withTimes, wherever it appears as a whole link
// (times: [{href, start, end}]); everything else exactly as typed
export function applyVideoTimes(text, times) {
  if (!times || !times.length) return text
  const by = new Map(times.map((t) => [t.href, t]))
  return linkParts(text).map((p) => (p.href && by.has(p.href) ? withTimes(p.href, by.get(p.href)) : p.text)).join('')
}

// The privacy-enhanced player (no YouTube cookies before play), started by the reader's tap;
// rel=0: when it ends, suggestions come from the same channel only. A clip with a start time
// also sends its messages (enablejsapi=1): YouTube's own replay goes back to the video's
// beginning, so when the clip ends we offer our own, from the start time (YouTubeEmbed.js).
export const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com'

export function embedUrl({ id, start = null, end = null }) {
  let url = `${PLAYER_ORIGIN}/embed/${id}?autoplay=1&playsinline=1&rel=0`
  if (start) url += `&start=${start}`
  if (end) url += `&end=${end}`
  if (start) url += '&enablejsapi=1'
  return url
}

// A message from the player (JSON text, or already parsed): true when it says the video stopped
// at its end (state 0), either as a state change or in its regular status report
export function playerEnded(message) {
  let m = message
  if (typeof m === 'string') { try { m = JSON.parse(m) } catch (e) { return false } }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return false
  if (m.event === 'onStateChange') return m.info === 0
  if (m.event === 'infoDelivery') return !!m.info && typeof m.info === 'object' && m.info.playerState === 0
  return false
}

export function thumbUrl(id) {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
}
