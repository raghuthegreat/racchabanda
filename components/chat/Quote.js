'use client'

// The quote above a reply that answers another one (#66): the quoted writer and opening words,
// or "ఈ సందేశం తొలగించబడింది". A tap scrolls to the quoted reply and lights it up briefly; one
// not loaded yet (a long thread, #73) is loaded first (ChatScroll.js, event "rb-load-to").
// In the message bar (bar), the same with ✕ to stop answering.
const FLASH_MS = 1600

export function jumpTo(id) {
  const el = document.getElementById(`post-${id}`)
  if (!el) { window.dispatchEvent(new CustomEvent('rb-load-to', { detail: id })); return }
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.classList.remove('rb-msg-flash')
  void el.offsetWidth   // restart the light-up if tapped twice
  el.classList.add('rb-msg-flash')
  setTimeout(() => el.classList.remove('rb-msg-flash'), FLASH_MS)
}

function Words({ quote }) {
  if (quote.text) return <span className="rb-quote-text">{quote.text}</span>
  if (quote.photo) return <span className="rb-quote-text"><i className="fas fa-camera" aria-hidden="true"></i> ఫోటో</span>
  return null
}

export default function Quote({ quote, onCancel = null }) {
  if (!quote) return null
  if (quote.deleted) return <span className="rb-quote rb-quote-gone">ఈ సందేశం తొలగించబడింది</span>
  if (onCancel) {
    return (
      <div className="rb-quote rb-quote-bar">
        <span className="rb-quote-body">
          <span className="rb-quote-who"><i className="fas fa-reply" aria-hidden="true"></i> {quote.author} కి జవాబు</span>
          <Words quote={quote} />
        </span>
        <button type="button" className="rb-quote-cancel" onClick={onCancel} aria-label="జవాబు వద్దు">✕</button>
      </div>
    )
  }
  return (
    <a className="rb-quote" href={`#post-${quote.id}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); jumpTo(quote.id) }}>
      <span className="rb-quote-who">{quote.author}</span>
      <Words quote={quote} />
    </a>
  )
}
