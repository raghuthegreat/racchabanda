// What search engines read (#41): the sitemap's entries (app/sitemap.js, at
// /racchabanda/sitemap.xml, listed in the site's robots.txt) and a thread page's structured data
// (JSON-LD DiscussionForumPosting, so threads can show in Google's "Discussions and forums").
// Addresses are always www.yaasalu.com, like the pages' canonical links.
import { threadPath } from './text.js'

export const SITE = 'https://www.yaasalu.com'
const FORUM = `${SITE}/racchabanda`

// A thin thread: no replies yet and a short opening post (thread 1, "పలేమరికి అంటే ఏమిటి ?", 26
// characters). Search engines are asked to wait (noindex, out of the sitemap) until the first
// reply; people see it as always.
export const THIN_CHARS = 300
export function isThin(thread) {
  return !(thread.reply_count > 0) && String(thread.body ?? '').trim().length < THIN_CHARS
}

// [{url, lastModified}]: the front page (dated by the newest activity), then each thread that
// isn't thin (threads: [{id, title, last_activity_at, reply_count, body}], newest first,
// lib/forum.js sitemapThreads)
export function sitemapEntries(threads) {
  const front = { url: FORUM }
  if (threads.length) front.lastModified = threads[0].last_activity_at
  return [front, ...threads.filter((t) => !isThin(t)).map((t) => ({ url: `${FORUM}${threadPath(t)}`, lastModified: t.last_activity_at }))]
}

// The author: their name, and their profile's address when the id is known (Search Console warns
// without author.url). /user/ stays closed to crawlers in robots.txt: Google needs the address only
// to tell people apart, not to read the page. The ids are in the page already (@name links).
const person = (name, id) => {
  if (!name) return {}
  const url = id || id === 0 ? { url: `${SITE}/user/${encodeURIComponent(String(id))}` } : {}
  return { author: { '@type': 'Person', name, ...url } }
}
const images = (photos) => {
  const urls = (photos || []).map((p) => p && p.full).filter(Boolean)
  return urls.length ? { image: urls } : {}
}

// A thread and its replies (getThread's thread and posts), each author with their profile address
export function threadJsonLd(thread, posts) {
  const comments = (posts || []).flatMap((p) => {
    const text = String(p.body || '').trim()
    const pics = images(p.photos)
    if (!text && !pics.image) return []
    return [{ '@type': 'Comment', ...(text ? { text } : {}), ...pics, ...person(p.author_name, p.author_id), datePublished: p.created_at }]
  })
  const body = String(thread.body || '').trim()
  return {
    '@context': 'https://schema.org',
    '@type': 'DiscussionForumPosting',
    url: `${FORUM}${threadPath(thread)}`,
    headline: thread.title,
    text: body || thread.title,
    ...images(thread.photos),
    ...person(thread.author_name, thread.author_id),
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

// A thread page's canonical address and title for one view (lib/forum.js threadView): the
// newest replies, ?from (people loading older ones) and ?head (reading from the top) are the
// thread itself, those two kept out of search results, as is a thin thread (isThin); each
// ?page=N block of replies is a page of its own.
export function threadPageMeta(thread, view) {
  const path = `/racchabanda${threadPath(thread)}`
  if (view.kind === 'page') return { canonical: `${path}?page=${view.page}`, title: `${thread.title} · పేజీ ${view.page} · రచ్చబండ` }
  const meta = { canonical: path, title: `${thread.title} · రచ్చబండ` }
  const hidden = view.kind === 'from' || view.kind === 'head' || isThin(thread)
  return hidden ? { ...meta, robots: { index: false, follow: true } } : meta
}

// JSON for a <script type="application/ld+json">: every "<" escaped, so text people typed
// ("</script>...") can't end the tag early; JSON.parse reads < back as "<"
export function jsonLdText(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
