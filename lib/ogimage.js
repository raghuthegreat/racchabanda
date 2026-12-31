// A thread's link-preview picture (#41 step 4). The site draws it (/og/racchabanda.png,
// backend/og_image.py thread_card): its engine shapes Telugu properly, which Next's built-in image
// generation does not. The forum's server signs title, word and region with the shared
// FORUM_TOKEN (HMAC-SHA256, the first 16 hex characters), so the site draws only what the forum
// asked for. No token -> the site's general card. Server only: the token never reaches a browser.
import { createHmac } from 'node:crypto'
import { siteUrl } from './site.js'

export function cardSignature(title, word, region, token) {
  if (!token) return ''
  const msg = [title || '', word || '', region || ''].join('\n')
  return createHmac('sha256', token).update(msg, 'utf8').digest('hex').slice(0, 16)
}

export function siteCardUrl(env = process.env) {
  return `${siteUrl(env)}/og/site.png`
}

export function threadImageUrl(thread, env = process.env) {
  const token = (env.FORUM_TOKEN || '').trim()
  if (!token) return siteCardUrl(env)
  const title = thread.title || ''
  const word = thread.word || ''
  const region = thread.region || ''
  const q = new URLSearchParams({ t: title })
  if (word) q.set('w', word)
  if (region) q.set('r', region)
  q.set('s', cardSignature(title, word, region, token))
  return `${siteUrl(env)}/og/racchabanda.png?${q}`
}
