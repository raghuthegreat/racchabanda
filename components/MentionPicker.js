'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Avatar from '@/components/shared/Avatar'
import { mentionQuery, insertMention, keepMentions } from '@/lib/mention'

// Tagging someone (@, #44) in a text box: typing "@" opens a list of people (the thread's people
// and the word's contributors first; what's typed after the @ narrows it, spaces included).
// Picking one (tap, or ↑ ↓ and Enter / Tab) puts "@<their full name> " into the text and
// remembers who it was; Escape or ✕ closes the list. Only a pick is a tag: a name typed by hand
// stays plain text. When sending, the tags still named in the text go with it (forText).
// The list is asked of /racchabanda/api/people a moment after typing stops, not on every key.
const WAIT_MS = 200

export function useMentions({ box, threadId = null, word = () => '', enabled = true, onPicked = () => {} }) {
  const [picked, setPicked] = useState([])
  const [query, setQuery] = useState(null)     // {start, q} while a tag is being typed
  const [people, setPeople] = useState([])
  const [active, setActive] = useState(0)
  const closedAt = useRef(null)                // the @ whose list was closed with Escape / ✕
  const timer = useRef(null)
  const asked = useRef(0)
  const lastQ = useRef(null)

  const close = useCallback(() => { setQuery(null); setPeople([]); lastQ.current = null; clearTimeout(timer.current) }, [])

  // After each input, key or click: is a tag being typed at the cursor?
  const check = useCallback(() => {
    const t = box.current
    if (!enabled || !t) return
    const found = mentionQuery(t.value, t.selectionStart ?? t.value.length)
    if (!found || found.start === closedAt.current) { close(); return }
    if (closedAt.current !== null && found.start !== closedAt.current) closedAt.current = null
    setQuery(found)
    if (found.q === lastQ.current) return
    // Nothing matched and a space was typed: they're writing, not tagging
    if (found.q.endsWith(' ') && lastQ.current !== null && people.length === 0) { close(); return }
    lastQ.current = found.q
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const n = ++asked.current
      const params = new URLSearchParams({ q: found.q })
      if (threadId) params.set('thread', String(threadId))
      const w = (word() || '').trim()
      if (w) params.set('word', w)
      if (picked.length) params.set('exclude', picked.map((p) => p.id).join(','))
      let list = []
      try {
        const r = await fetch(`/racchabanda/api/people?${params}`, { credentials: 'same-origin' })
        if (r.ok) list = (await r.json()).people || []
      } catch (e) { /* no list this time */ }
      if (n !== asked.current) return   // a newer search has gone out
      setPeople(list)
      setActive(0)
    }, WAIT_MS)
  }, [box, enabled, threadId, word, picked, people.length, close])

  useEffect(() => () => clearTimeout(timer.current), [])

  const pick = useCallback((p) => {
    const t = box.current
    if (!t || !query) return
    const { text, caret } = insertMention(t.value, query.start, t.selectionStart ?? t.value.length, p.name)
    t.value = text
    t.focus()
    t.setSelectionRange(caret, caret)
    setPicked((now) => (now.some((x) => x.id === p.id) ? now : [...now, { id: p.id, name: p.name }]))
    close()
    onPicked()
  }, [box, query, close, onPicked])

  const dismiss = useCallback(() => { if (query) closedAt.current = query.start; close() }, [query, close])

  const open = !!query && people.length > 0
  const onKeyDown = useCallback((e) => {
    if (!open) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % people.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i - 1 + people.length) % people.length) }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(people[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); dismiss() }
  }, [open, people, active, pick, dismiss])

  // The tags still named in the text, [{id, name}] (the server checks them again)
  const forText = useCallback((text) => keepMentions(text, picked, null), [picked])
  const reset = useCallback(() => { setPicked([]); close() }, [close])
  const restore = useCallback((list) => { if (Array.isArray(list)) setPicked(list.filter((m) => m && m.id && m.name)) }, [])

  const list = open ? (
    <div className="rb-mention-list" role="listbox" aria-label="ఎవరిని ప్రస్తావించాలి?" onMouseDown={(e) => e.preventDefault()}>
      {people.map((p, i) => (
        <button key={p.id} type="button" role="option" aria-selected={i === active}
                className={`rb-mention-item${i === active ? ' rb-mention-active' : ''}`}
                onMouseEnter={() => setActive(i)} onClick={() => pick(p)}>
          <Avatar name={p.name} pic={p.pic} size={28} />
          <span className="rb-mention-name">{p.name}</span>
        </button>
      ))}
      <button type="button" className="rb-mention-close" onClick={dismiss} aria-label="మూసేయండి">✕</button>
    </div>
  ) : null

  return { check, onKeyDown, close, list, open, picked, forText, reset, restore }
}
