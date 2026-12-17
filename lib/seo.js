// What search engines read (#41): the sitemap's entries (app/sitemap.js, at
// /racchabanda/sitemap.xml, listed in the site's robots.txt) and a thread page's structured data
// (JSON-LD DiscussionForumPosting, so threads can show in Google's "Discussions and forums").
// Addresses are always www.yaasalu.com, like the pages' canonical links.
import { threadPath } from './text.js'

export const SITE = 'https://www.yaasalu.com'
const FORUM = `${SITE}/racchabanda`

// [{url, lastModified}]: the front page (dated by the newest activity), then each thread
// (threads: [{id, title, last_activity_at}], newest first, lib/forum.js sitemapThreads)
export function sitemapEntries(threads) {
  const front = { url: FORUM }
  if (threads.length) front.lastModified = threads[0].last_activity_at
  return [front, ...threads.map((t) => ({ url: `${FORUM}${threadPath(t)}`, lastModified: t.last_activity_at }))]
}

const person = (name) => (name ? { author: { '@type': 'Person', name } } : {})
const images = (photos) => {
  const urls = (photos || []).map((p) => p && p.full).filter(Boolean)
  return urls.length ? { image: urls } : {}
}

// A thread and its replies (getThread's thread and posts). Authors by name only: their profile
// pages (/user/) are closed to crawlers in robots.txt.
export function threadJsonLd(thread, posts) {
  const comments = (posts || []).flatMap((p) => {
    const text = String(p.body || '').trim()
    const pics = images(p.photos)
    if (!text && !pics.image) return []
    return [{ '@type': 'Comment', ...(text ? { text } : {}), ...pics, ...person(p.author_name), datePublished: p.created_at }]
  })
  const body = String(thread.body || '').trim()
  return {
    '@context': 'https://schema.org',
    '@type': 'DiscussionForumPosting',
    url: `${FORUM}${threadPath(thread)}`,
    headline: thread.title,
    text: body || thread.title,
    ...images(thread.photos),
    ...person(thread.author_name),
    datePublished: thread.created_at,
    ...(thread.edited_at ? { dateModified: thread.edited_at } : {}),
    inLanguage: 'te',
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/CommentAction',
      userInteractionCount: Math.max(thread.reply_count || 0, (posts || []).length),
    },
    ...(comments.length ? { comment: comments } : {}),
  }
}

// JSON for a <script type="application/ld+json">: every "<" escaped, so text people typed
// ("</script>...") can't end the tag early; JSON.parse reads < back as "<"
export function jsonLdText(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
