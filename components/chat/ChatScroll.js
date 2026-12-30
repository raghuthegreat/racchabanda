'use client'
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { jumpTo } from './Quote'
import { farFromEnd } from '@/lib/chat'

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
//   - ToEnd: the ↓ button, shown when the reader is a screen or more above the newest
// fromId: the first loaded reply when older ones exist, else null.
function scroller() {
  const box = document.querySelector('.rb-chat-scroll')
  return box && box.scrollHeight > box.clientHeight ? box : document.scrollingElement
}

export default function ChatScroll({ fromId = null, openAtEnd = true }) {
  const router = useRouter()
  const pathname = usePathname()
  const [loading, startTransition] = useTransition()
  const keep = useRef(null)    // while older replies load: {fromBottom} or {jump: id}
  const busy = useRef(false)
  const hold = useRef(false)   // gone up to the opening post: no loading until the link is left

  useEffect(() => {
    if (openAtEnd) document.getElementById('rb-chat-end')?.scrollIntoView({ block: 'end' })
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps -- on opening only

  useEffect(() => {
    if (!fromId) return
    const url = new URL(window.location.href)
    if (url.searchParams.get('from') === String(fromId)) return
    url.searchParams.set('from', String(fromId))
    window.history.replaceState(null, '', url)   // Next.js keeps its router in step
  }, [fromId])

  const load = useRef(null)
  load.current = (id, jump = false) => {
    if (busy.current || !id) return
    busy.current = true
    const el = scroller()
    keep.current = jump ? { jump: id } : { fromBottom: el.scrollHeight - el.scrollTop }
    startTransition(() => router.replace(`${pathname}?from=${id}`, { scroll: false }))
  }

  // The older replies are drawn: put the reader back, or go to the quoted reply
  useLayoutEffect(() => {
    const k = keep.current
    if (!k) return
    keep.current = null
    busy.current = false
    if (k.jump) {
      if (document.getElementById(`post-${k.jump}`)) jumpTo(k.jump)
      return
    }
    const el = scroller()
    el.scrollTop = el.scrollHeight - k.fromBottom
  }, [fromId])

  useEffect(() => {
    if (!loading) busy.current = false
    document.getElementById('rb-older')?.classList.toggle('rb-older-loading', loading)
  }, [loading])

  useEffect(() => {
    const link = document.getElementById('rb-older')
    if (!link) return undefined
    const more = () => load.current(Number(link.dataset.from))
    const onClick = (e) => { e.preventDefault(); more() }
    link.addEventListener('click', onClick)
    const box = document.querySelector('.rb-chat-scroll')
    const root = box && box.scrollHeight > box.clientHeight ? box : null
    const near = new IntersectionObserver((entries) => {
      const close = entries.some((e) => e.isIntersecting)
      if (!close) hold.current = false
      else if (!hold.current) more()
    }, { root, rootMargin: '600px 0px 0px 0px' })
    near.observe(link)
    return () => { link.removeEventListener('click', onClick); near.disconnect() }
  }, [fromId])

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
    const onLoadTo = (e) => load.current(e.detail, true)
    window.addEventListener('rb-load-to', onLoadTo)
    return () => window.removeEventListener('rb-load-to', onLoadTo)
  }, [])

  return null
}

// The ↓ button: sits at the end of the conversation (sticky, so it floats at the bottom of the
// scrolling area, above the message bar) and shows when the reader is a screen or more up
export function ToEnd() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const box = document.querySelector('.rb-chat-scroll')
    if (!box) return undefined
    let frame = 0
    const check = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const el = scroller()
        setShow(farFromEnd(el.scrollHeight, el.scrollTop, el.clientHeight))
      })
    }
    check()
    box.addEventListener('scroll', check, { passive: true })
    window.addEventListener('scroll', check, { passive: true })
    return () => { cancelAnimationFrame(frame); box.removeEventListener('scroll', check); window.removeEventListener('scroll', check) }
  }, [])
  return (
    <div className="rb-to-end-dock">
      {show && (
        <button type="button" className="rb-to-end" aria-label="తాజా మాటలకు"
                onClick={() => document.getElementById('rb-chat-end')?.scrollIntoView({ behavior: 'smooth', block: 'end' })}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>
        </button>
      )}
    </div>
  )
}
