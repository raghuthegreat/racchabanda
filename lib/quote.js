// Quote-reply (#66): what a reply that answers another reply shows above its text, the name and
// opening words of the reply it quotes. Read from that reply each time the page is drawn, so an
// edit to it shows; if it was deleted, the quote says so. Only replies are quoted.

export const QUOTE_MAX = 80   // characters of the quoted reply shown

// One line, at most QUOTE_MAX characters, cut at a whole word with "…"
export function quoteSnippet(body) {
  const s = String(body ?? '').replace(/\s+/g, ' ').trim()
  if (s.length <= QUOTE_MAX) return s
  const cut = s.slice(0, QUOTE_MAX + 1)
  const space = cut.lastIndexOf(' ')
  return (space > 0 ? cut.slice(0, space) : s.slice(0, QUOTE_MAX)).trimEnd() + '…'
}

// post: a reply (with reply_to); byId: the thread's replies by id.
// -> null (no quote) | {id, author, text, photo, deleted}
export function quoteOf(post, byId) {
  const id = post && post.reply_to
  if (!id) return null
  const q = byId.get(id)
  if (!q) return { id, author: '', text: '', photo: false, deleted: true }
  return {
    id,
    author: q.author_name || 'ఎవరో',
    text: quoteSnippet(q.body),
    photo: Array.isArray(q.photos) && q.photos.length > 0,
    deleted: false,
  }
}
