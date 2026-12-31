// Sharing a thread (#67): its title, a new line, then its address, the English-letter one
// (lib/text.js threadPath), which reads cleanly in WhatsApp. The address is built from the page's
// own origin, so staging shares staging links and the live site www.yaasalu.com ones.
import { threadPath } from './text.js'

export function threadShare(thread, origin) {
  const url = `${String(origin || '').replace(/\/+$/, '')}/racchabanda${threadPath(thread)}`
  return { title: thread.title, url, text: `${thread.title}\n${url}` }
}

// WhatsApp's own share link: opens the app (phones, desktop) or WhatsApp Web with the text filled in
export function whatsappUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
