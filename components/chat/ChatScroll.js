'use client'
import { useEffect, useLayoutEffect, useRef, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { jumpTo } from './Quote'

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
    const near = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) more() },
      { root, rootMargin: '600px 0px 0px 0px' })
    near.observe(link)
    return () => { link.removeEventListener('click', onClick); near.disconnect() }
  }, [fromId])

  useEffect(() => {
    const onLoadTo = (e) => load.current(e.detail, true)
    window.addEventListener('rb-load-to', onLoadTo)
    return () => window.removeEventListener('rb-load-to', onLoadTo)
  }, [])

  return null
}
