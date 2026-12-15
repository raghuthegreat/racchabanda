'use client'
import { createContext, useCallback, useContext, useMemo, useState } from 'react'

// Quote-reply (#66): which reply the message bar is answering. A bubble's tray sets it ("జవాబు"),
// the message bar (ReplyBox) shows it with ✕ and sends its id with the reply. The quote is
// {id, author, text, photo, deleted} (lib/quote.js).
const ReplyTo = createContext(null)

export function ReplyToProvider({ children }) {
  const [quote, setQuote] = useState(null)
  const answer = useCallback((q) => {
    setQuote(q)
    // To the message bar, ready to type
    requestAnimationFrame(() => document.getElementById('rb-reply-body')?.focus())
  }, [])
  const clear = useCallback(() => setQuote(null), [])
  const value = useMemo(() => ({ quote, answer, clear }), [quote, answer, clear])
  return <ReplyTo.Provider value={value}>{children}</ReplyTo.Provider>
}

// null outside a provider (no జవాబు button, the message bar as before)
export function useReplyTo() {
  return useContext(ReplyTo)
}
