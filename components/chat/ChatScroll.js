'use client'
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { jumpTo } from './Quote'
import { farFromEnd, farFromTop } from '@/lib/chat'

// Scrolling a long thread (#73). The server draws one window of replies (lib/forum.js
// threadView); this keeps it a chat:
//   - opens at the newest message (unless MarkRead.js goes to the first unread one)
//   - pins the window: once open, the address says where the loaded replies start (?from=<id>),
//     so live updates and refreshes keep them, and new replies don't push old ones off the top
//   - the "పాత మాటలు" link (#rb-older, a plain ?page=N link without JavaScript) loads the older
//     replies in place, on a tap or when scrolled near: the server draws ?from=<id> and the
//     reader stays where they were (measured from the bottom, which doesn't move)
//   - a quote of a reply not loaded yet (Quote.js, event "rb-load-to") loads back to it, then
//     scrolls to it and lights it up
//   - a tap on the title in the chat bar (#rb-to-top) goes up to the opening post, without
//     loading older replies on the way (they'd push it off the screen); scrolling down again
//     or the link itself loads them as before
//   - the ↑ (Arrows, event "rb-go-top"): reading from the top. When the start isn't loaded, the
//     server draws ?head=<size>, the opening post and the first replies; the "తర్వాతి మాటలు"
//     link at their end (#rb-newer) loads the next ones the same way, on a tap or when near
//   - the ↓ (Arrows) and sending a reply (ReplyBox.js), event "rb-go-end": to the newest; from a
//     ?head view, that is the newest view again, opened at the bottom
// fromId: the first loaded reply when older ones exist, else null; startLoaded: the first reply
// is on the page; head: the ?head count while newer replies exist, else null; size: how many a
// load adds (lib/forum.js WINDOW).
function scroller() {
  const box = document.querySelector('.rb-chat-scroll')
  return box && box.scrollHeight > box.clientHeight ? box : document.scrollingElement
}

// Watch a link come near the visible part of the conversation: go(link, near, tapped)
function useNearLink(id, margin, go, deps) {
  useEffect(() => {
    const link = document.getElementById(id)
    if (!link) return undefined
    const onClick = (e) => { e.preventDefault(); go(link, true, true) }
    link.addEventListener('click', onClick)
    const box = document.querySelector('.rb-chat-scroll')
    const root = box && box.scrollHeight > box.clientHeight ? box : null
    const near = new IntersectionObserver((entries) => go(link, entries.some((e) => e.isIntersecting)), { root, rootMargin: margin })
    near.observe(link)
    return () => { link.removeEventListener('click', onClick); near.disconnect() }
  }, deps)   // eslint-disable-line react-hooks/exhaustive-deps
}

export default function ChatScroll({ fromId = null, startLoaded = true, head = null, size = 50, openAtEnd = true }) {
  const router = useRouter()
  const pathname = usePathname()
  const [loading, startTransition] = useTransition()
  const keep = useRef(null)    // while a view loads: {fromBottom}, {jump: id}, {top}, {end} or {stay}
  const busy = useRef(false)
  const hold = useRef(false)   // gone up to the opening post: no loading until the link is left
  const now = useRef({})
  now.current = { startLoaded, head }

  useEffect(() => {
    if (openAtEnd) document.getElementById('rb-chat-end')?.scrollIntoView({ block: 'end' })
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps -- on opening only

  useEffect(() => {
    if (!fromId) return
    const url = new URL(window.location.href)
    if (url.searchParams.get('from') === String(fromId)) return
    url.searchParams.delete('head')
    url.searchParams.set('from', String(fromId))
    window.history.replaceState(null, '', url)   // Next.js keeps its router in step
  }, [fromId])

  // Draw another view of the thread (query: "?from=12", "?head=100", "" for the newest)
  const go = useRef(null)
  go.current = (query, then) => {
    if (busy.current) return
    busy.current = true
    keep.current = then
    startTransition(() => router.replace(`${pathname}${query}`, { scroll: false }))
  }
  const older = (id, then = null) => {
    const el = scroller()
    go.current(`?from=${id}`, then || { fromBottom: el.scrollHeight - el.scrollTop })
  }

  // The new view is drawn: put the reader where they belong
  useLayoutEffect(() => {
    const k = keep.current
    if (!k) return
    keep.current = null
    busy.current = false
    const el = scroller()
    if (k.top) { hold.current = true; el.scrollTop = 0 }
    else if (k.end) document.getElementById('rb-chat-end')?.scrollIntoView({ block: 'end' })
    else if (k.jump) { if (document.getElementById(`post-${k.jump}`)) jumpTo(k.jump) }
    else if (k.fromBottom !== undefined) el.scrollTop = el.scrollHeight - k.fromBottom
  }, [fromId, head])

  useEffect(() => {
    if (!loading) busy.current = false
    for (const id of ['rb-older', 'rb-newer']) document.getElementById(id)?.classList.toggle('rb-older-loading', loading)
  }, [loading])

  // "పాత మాటలు", near the top: the 50 before
  useNearLink('rb-older', '600px 0px 0px 0px', (link, close, tapped) => {
    if (!close) { hold.current = false; return }
    if (tapped || !hold.current) older(Number(link.dataset.from))
  }, [fromId])

  // "తర్వాతి మాటలు", near the end of a ?head view: the next ones (added below; nothing moves)
  useNearLink('rb-newer', '0px 0px 600px 0px', (link, close) => {
    if (close) go.current(`?head=${Number(link.dataset.head)}`, { stay: true })
  }, [head])

  useEffect(() => {
    const title = document.getElementById('rb-to-top')
    if (!title) return undefined
    const onTap = () => {
      hold.current = true
      document.getElementById('topic')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    title.addEventListener('click', onTap)
    return () => title.removeEventListener('click', onTap)
  }, [])

  useEffect(() => {
    const onLoadTo = (e) => older(e.detail, { jump: e.detail })
    const onTop = () => {
      if (!now.current.startLoaded) { go.current(`?head=${size}`, { top: true }); return }
      hold.current = true
      scroller().scrollTo({ top: 0, behavior: 'smooth' })
    }
    const onEnd = () => {
      if (now.current.head) { go.current('', { end: true }); return }
      document.getElementById('rb-chat-end')?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
    window.addEventListener('rb-load-to', onLoadTo)
    window.addEventListener('rb-go-top', onTop)
    window.addEventListener('rb-go-end', onEnd)
    return () => {
      window.removeEventListener('rb-load-to', onLoadTo)
      window.removeEventListener('rb-go-top', onTop)
      window.removeEventListener('rb-go-end', onEnd)
    }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps -- reads now.current, go.current

  return null
}

// Whether an arrow shows, checked as the conversation scrolls (once a frame at most)
function useShown(test) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const box = document.querySelector('.rb-chat-scroll')
    if (!box) return undefined
    let frame = 0
    const check = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setShow(test(scroller())))
    }
    check()
    box.addEventListener('scroll', check, { passive: true })
    window.addEventListener('scroll', check, { passive: true })
    return () => { cancelAnimationFrame(frame); box.removeEventListener('scroll', check); window.removeEventListener('scroll', check) }
  }, [test])
  return show
}

const endTest = (el) => farFromEnd(el.scrollHeight, el.scrollTop, el.clientHeight)
const topTest = (el) => farFromTop(el.scrollTop, el.clientHeight)
const DOWN = 'M6 9l6 6 6-6'
const UP = 'M6 15l6-6 6 6'

// One arrow; hidden ones stay in their slot (faded out, not tappable), so the other never moves
function Arrow({ show, label, path, event }) {
  return (
    <button type="button" className={`rb-arrow${show ? ' rb-arrow-on' : ''}`} aria-label={label} aria-hidden={!show}
            tabIndex={show ? 0 : -1} onClick={() => window.dispatchEvent(new Event(event))}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}></path></svg>
    </button>
  )
}

// The ↑ and ↓, one above the other at the bottom right of the conversation, above the message
// bar (sticky at the end of the scrolling area). ↓ shows when the reader is a screen or more
// above the newest, and always in a ?head view (always: the newest aren't on the page); ↑ when
// they are a screen or more below the top. ChatScroll does the rest (events rb-go-top / rb-go-end).
export function Arrows({ always = false }) {
  const up = useShown(topTest)
  const down = useShown(endTest)
  return (
    <div className="rb-arrows-dock">
      <div className="rb-arrows">
        <Arrow show={up} label="మొదటి నుండి" path={UP} event="rb-go-top" />
        <Arrow show={down || always} label="తాజా మాటలకు" path={DOWN} event="rb-go-end" />
      </div>
    </div>
  )
}
