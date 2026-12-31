'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { send } from '@/lib/client'
import { BODY_MAX } from '@/lib/text'
import { saveDraft, takeDraft, replyDraftKey } from '@/lib/drafts'
import { usePhotoUploads, PhotoPreviews } from './PhotoPicker'
import { usePending } from './chat/Pending'
import VideoTimes, { useVideoTimes } from './VideoTimes'
import { useReplyTo } from './chat/ReplyTo'
import Quote from './chat/Quote'
import { useMentions } from './MentionPicker'

// The chat's message bar, at the bottom of the conversation: 📷, a box that grows as you type
// (Telugu typing: class "yc-text" and the అ / A switch .yt-toggle, from the site's
// /Static/scripts/telugu-typing.js), and ➤. A reply may be only photos.
// Logged out, ➤ reads "లాగిన్ అయి పంపండి": it opens the site's login pop-up and what was typed is
// kept (lib/drafts.js) and put back here after Google, for them to send themselves.
// Sending: the reply shows at once at the end of the conversation (chat/Pending.js) and the box
// clears; when the server has saved it the page refreshes and the real bubble takes its place.
// If sending fails, the bubble goes and the text and photos come back to the box.
// A YouTube link in the box brings its start / end fields under it (VideoTimes.js, #64).
// Answering a reply (the ↩ beside its time, #66): its quote sits above the bar with ✕, goes with the
// reply (replyTo), is kept through the login like the text, and comes back if sending fails.
// Typing "@" lists people to tag (MentionPicker.js, #44; logged in only); the tags go with the
// reply (mentions) and come back if sending fails.
const MAX_LINES_PX = 140

export default function ReplyBox({ threadId, loggedIn, photosOn = false }) {
  const router = useRouter()
  const pending = usePending()
  const box = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [photos, setPhotos] = useState([])
  const [uploading, setUploading] = useState(false)
  const up = usePhotoUploads({ value: photos, onChange: setPhotos, onBusy: setUploading, enabled: loggedIn && photosOn })
  const key = replyDraftKey(threadId)
  const [text, setText] = useState('')   // what the box holds, for the video rows
  const times = useVideoTimes()
  const replyTo = useReplyTo()
  const quote = replyTo?.quote || null
  // The Telugu typing script changes the box without React knowing: read it on every input,
  // key and paste
  const sync = () => { if (box.current) setText(box.current.value) }
  const mention = useMentions({ box, threadId, enabled: loggedIn, onPicked: () => { grow(); sync() } })

  const grow = () => {
    const t = box.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = `${Math.min(t.scrollHeight, MAX_LINES_PX)}px`
  }

  useEffect(() => {
    if (!loggedIn) return
    const draft = takeDraft(key)
    if (draft && draft.quote && draft.quote.id && replyTo) replyTo.answer(draft.quote)
    if (draft && draft.body && box.current) {
      box.current.value = draft.body
      setText(draft.body)
      grow()
      box.current.focus()
    }
  }, [key, loggedIn])

  async function submit(e) {
    e.preventDefault()
    let body = box.current.value.trim()
    if (!loggedIn) {
      const keep = () => saveDraft(key, quote ? { body, quote } : { body })
      if (window.yLogin) window.yLogin('forum_reply', { onGo: keep })
      else { keep(); window.location.href = '/login' }
      return
    }
    if (!body && !photos.length) { box.current.focus(); return }
    const timed = times.apply(body)
    if (!timed.ok) { setError(timed.error); return }
    body = timed.body
    setError('')
    const sentPhotos = photos
    const sentQuote = quote
    const sentMentions = mention.forText(body)
    const tmp = `p${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    // To the newest (ChatScroll.js: from a ?head view reading from the top, back to the newest view)
    const toEnd = () => window.dispatchEvent(new Event('rb-go-end'))
    box.current.value = ''
    grow()
    setPhotos([])
    setText('')
    times.reset()
    replyTo?.clear()
    mention.reset()
    if (pending) {
      pending.add({ key: tmp, body, photos: sentPhotos, quote: sentQuote, mentions: sentMentions })
      requestAnimationFrame(toEnd)
    } else {
      setBusy(true)
    }
    const r = await send('POST', '/posts', {
      threadId, body, photos: sentPhotos, ...(sentQuote ? { replyTo: sentQuote.id } : {}),
      ...(sentMentions.length ? { mentions: sentMentions.map((m) => m.id) } : {}),
    })
    setBusy(false)
    if (!r.ok) {
      pending?.drop(tmp)
      // Back in the box, unless they have started typing something new meanwhile
      if (box.current && !box.current.value.trim()) { box.current.value = body; setText(body); grow() }
      setPhotos((now) => (now.length ? now : sentPhotos))
      if (sentQuote && replyTo && !replyTo.quote) replyTo.answer(sentQuote)
      if (sentMentions.length) mention.restore(sentMentions)
      setError(r.data.message || 'పంపలేకపోయాం')
      return
    }
    const saved = r.data.post?.id
    if (saved) pending?.sent(tmp, saved)
    else pending?.drop(tmp)   // no id to match the real bubble by: let the refresh show it
    router.refresh()
    if (!pending) setTimeout(toEnd, 700)
  }

  const canPhoto = loggedIn && photosOn && up.room > 0
  return (
    <form className="rb-composer" onSubmit={submit}>
      {quote && <Quote quote={quote} onCancel={replyTo.clear} />}
      {(photos.length > 0 || up.busy > 0) && <PhotoPreviews value={photos} onChange={setPhotos} busy={up.busy} />}
      {loggedIn && <VideoTimes text={text} times={times} />}
      {(error || up.error) && <span className="rb-error" role="alert">{error || up.error}</span>}
      {mention.list}
      <div className="rb-bar">
        {up.fileInput}
        {canPhoto && (
          <button type="button" className="rb-bar-icon" onClick={up.open} aria-label="ఫోటో పెట్టండి" title="ఫోటో">
            <i className="fas fa-camera" aria-hidden="true"></i>
          </button>
        )}
        <div className="rb-bar-field">
          <textarea id="rb-reply-body" name="body" ref={box} className="yc-text rb-bar-input" rows={1} maxLength={BODY_MAX}
                    placeholder="మీ మాట…" aria-label="మీ మాట"
                    aria-autocomplete="list" aria-expanded={mention.open}
                    onInput={() => { grow(); sync(); mention.check() }} onKeyUp={() => { sync(); mention.check() }}
                    onKeyDown={mention.onKeyDown} onClick={mention.check} onBlur={mention.close}
                    onPaste={() => setTimeout(sync, 0)} />
          <span className="yt-toggle"></span>
        </div>
        {loggedIn ? (
          <button type="submit" className="rb-bar-send" disabled={busy || uploading} aria-label={uploading ? 'ఫోటో పంపుతున్నాం' : 'పంపండి'} title="పంపండి">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z"></path></svg>
          </button>
        ) : (
          <button type="submit" className="rb-btn rb-btn-primary rb-bar-login">
            <i className="fab fa-google" aria-hidden="true"></i> లాగిన్ అయి పంపండి
          </button>
        )}
      </div>
      {!loggedIn && <span className="rb-reply-note">మీ పేరుతో కనిపిస్తుంది. Google తో ఒక్క క్లిక్, కొత్త పాస్‌వర్డ్ అక్కర్లేదు.</span>}
    </form>
  )
}
