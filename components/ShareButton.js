'use client'
import { useEffect, useRef, useState } from 'react'
import { threadShare, whatsappUrl } from '@/lib/share'

// Share this thread (#67). On a phone (a touch screen) the phone's own share sheet, WhatsApp first
// for most; closing it does nothing. Elsewhere a small menu: WhatsApp (wa.me, the text filled in)
// and లింక్ కాపీ (said in words on the button, no browser pop-up). Each share is a GA event
// forum_share {method: share_sheet | whatsapp | copy}.
const COPIED_MS = 2000
const counted = (method) => { if (window.gtag) window.gtag('event', 'forum_share', { method }) }

export default function ShareButton({ thread }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const box = useRef(null)
  const share = () => threadShare(thread, window.location.origin)

  // Close the menu on a tap outside it, or Escape
  useEffect(() => {
    if (!open) return
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  async function tap() {
    const s = share()
    const phone = window.matchMedia('(pointer: coarse)').matches
    if (phone && navigator.share) {
      try {
        await navigator.share({ title: s.title, text: s.title, url: s.url })
        counted('share_sheet')
      } catch (e) { /* closed: nothing to do */ }
      return
    }
    setOpen((o) => !o)
  }

  async function copy() {
    const { url } = share()
    try {
      await navigator.clipboard.writeText(url)
    } catch (e) {
      // Older browsers: copy from a hidden box
      const t = document.createElement('textarea')
      t.value = url
      t.setAttribute('readonly', '')
      t.style.position = 'fixed'; t.style.opacity = '0'
      document.body.appendChild(t); t.select()
      try { document.execCommand('copy') } catch (e2) { /* nothing more to try */ }
      t.remove()
    }
    setCopied(true)
    counted('copy')
    setTimeout(() => { setCopied(false); setOpen(false) }, COPIED_MS)
  }

  return (
    <span className="rb-share" ref={box}>
      <button type="button" className="rb-share-btn" onClick={tap} aria-haspopup="menu" aria-expanded={open}
              aria-label="షేర్ చేయండి" title="షేర్ చేయండి">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle>
          <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"></path>
        </svg>
      </button>
      {open && (
        <span className="rb-share-menu" role="menu">
          <a role="menuitem" className="rb-share-item" href={whatsappUrl(share().text)} target="_blank" rel="noopener noreferrer"
             onClick={() => { counted('whatsapp'); setOpen(false) }}>
            <i className="fab fa-whatsapp" aria-hidden="true"></i> WhatsApp
          </a>
          <button type="button" role="menuitem" className="rb-share-item" onClick={copy} aria-live="polite">
            <i className="fas fa-link" aria-hidden="true"></i> {copied ? 'లింక్ కాపీ అయింది ✓' : 'లింక్ కాపీ'}
          </button>
        </span>
      )}
    </span>
  )
}
