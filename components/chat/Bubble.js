'use client'
import { useState } from 'react'
import Avatar from '@/components/shared/Avatar'
import { profilePath } from '@/lib/text'
import PostText from '@/components/PostText'
import PhotoGrid from '@/components/PhotoGrid'
import StickerChip from '@/components/StickerChip'
import DeleteButton from '@/components/DeleteButton'
import EditForm from './EditForm'
import Quote from './Quote'
import { useReplyTo } from './ReplyTo'
import { quoteSnippet } from '@/lib/quote'
import useStickers from './useStickers'
import { STICKERS } from '@/lib/stickers'

// One message of the chat: the topic (kind="thread", a pinned card at the top) or a reply
// (kind="post", a bubble: others' on the left, yours on the right). Tapping it opens the tray:
// the 8 stickers and సవరించండి / తీసేయండి where allowed. Reactions sit under its edge. A reply
// also has a ↩ beside its time that quotes it in the message bar (#66). quote: what this reply answers (lib/quote.js), shown above its text.
//   first: starts a run from one person (name and avatar show); last: ends it (the bubble's tail)
export default function Bubble({
  kind = 'post', threadId, id, authorId, authorName, authorPic, body, title = '', photoLabel = '', photos, time, edited, mine = false,
  first = true, last = true, initialStickers, loggedIn, editable = false, deletable = false, quote = null, mentions = [], children,
}) {
  const replyTo = useReplyTo()
  const canAnswer = kind === 'post' && !!replyTo
  // Quote this reply in the message bar (#66): the ↩ beside the time
  const answer = () => replyTo.answer({ id, author: authorName || 'ఎవరో', text: quoteSnippet(body), photo: !!(photos && photos.length), deleted: false })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const s = useStickers({ threadId, postId: kind === 'thread' ? null : id, initial: initialStickers, loggedIn })

  const pick = async (code) => { if (await s.toggle(code)) setOpen(false) }
  const tray = open && !editing && (
    <div className="rb-tray" role="group" aria-label="స్టిక్కర్లు" onClick={(e) => e.stopPropagation()}>
      <div className="rb-tray-stickers">
        {STICKERS.map((st) => (
          <button key={st.code} type="button" className="rb-sticker-btn" onClick={() => pick(st.code)} disabled={s.busy}>
            <StickerChip label={st.label} tone={st.tone} mine={s.stickers.some((x) => x.code === st.code && x.mine)} />
          </button>
        ))}
      </div>
      {(editable || deletable) && (
        <div className="rb-tray-actions">
          {editable && <button type="button" className="rb-edit" onClick={() => { setEditing(true); setOpen(false) }}><i className="far fa-edit" aria-hidden="true"></i> సవరించండి</button>}
          {deletable && <DeleteButton what={kind === 'thread' ? 'thread' : 'post'} id={id} />}
        </div>
      )}
      {s.error && <span className="rb-error" role="alert">{s.error}</span>}
    </div>
  )
  const reactions = s.stickers.length > 0 && (
    <div className="rb-reactions">
      {s.stickers.map((st) => (
        <button key={st.code} type="button" className="rb-sticker-btn" onClick={(e) => { e.stopPropagation(); s.toggle(st.code) }}
                aria-pressed={st.mine} title={st.mine ? 'మీ స్టిక్కర్ తీసేయండి' : 'మీరూ ఇవ్వండి'} disabled={s.busy}>
          <StickerChip {...st} />
        </button>
      ))}
    </div>
  )
  // The time line; on a reply also an always-visible ↩ that quotes it (a button, so a tap on it
  // never opens the tray)
  const stamp = (
    <span className="rb-stamp">
      {time}{edited && <span className="rb-edited"> · సవరించారు</span>}
      {canAnswer && !editing && (
        <button type="button" className="rb-answer" onClick={(e) => { e.stopPropagation(); answer() }}
                aria-label={`${authorName || 'ఎవరో'} కి జవాబు`} title="జవాబు">
          <i className="fas fa-reply" aria-hidden="true"></i>
        </button>
      )}
    </span>
  )
  // A tap on a link, photo or button inside does its own thing, not the tray
  const tap = (e) => {
    if (editing || (e && e.target.closest && e.target.closest('a, button, input, textarea, select'))) return
    setOpen(!open)
  }
  // Keys on the bubble itself only: Enter on a link inside (the name, a tag) follows the link
  const keyTap = (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap() } }
  // The author's name and photo open their profile (no id: the name alone, as before). The photo's
  // link is skipped by the keyboard and screen readers: the name is the same link.
  const profile = profilePath(authorId)
  const who = authorName || 'ఎవరో'
  const name = (className, Plain) => (profile ? <a className={className} href={profile}>{who}</a> : <Plain className={className}>{who}</Plain>)
  const photo = (size) => {
    const face = <Avatar name={authorName} pic={authorPic} size={size} />
    return profile ? <a className="rb-avatar-link" href={profile} tabIndex={-1} aria-hidden="true">{face}</a> : face
  }

  if (kind === 'thread') {
    return (
      <section className="rb-topic" id="topic">
        <div className="rb-topic-card" role="button" tabIndex={0} aria-expanded={open} onClick={tap} onKeyDown={keyTap}>
          <div className="rb-topic-head">
            {photo(30)}
            {name('rb-who', 'strong')}
            <span className="rb-when">మొదలుపెట్టారు · {time}{edited && ' · సవరించారు'}</span>
          </div>
          {editing ? <EditForm kind="thread" id={id} title={title} body={body} onDone={() => setEditing(false)} /> : (
            <>
              {body && <PostText text={body} mentions={mentions} />}
              <PhotoGrid photos={photos} label={photoLabel} />
            </>
          )}
          {children}
        </div>
        {reactions}
        {tray}
      </section>
    )
  }

  return (
    <div className={`rb-msg${mine ? ' rb-msg-mine' : ''}${first ? ' rb-msg-first' : ''}${last ? ' rb-msg-last' : ''}`} id={`post-${id}`}>
      {!mine && (first ? photo(28) : <span className="rb-msg-gap" />)}
      <div className="rb-msg-col">
        <div className="rb-bubble" role="button" tabIndex={0} aria-expanded={open} onClick={tap} onKeyDown={keyTap}>
          {!mine && first && name('rb-bubble-name', 'span')}
          {editing ? <EditForm kind="post" id={id} body={body} onDone={() => setEditing(false)} /> : (
            <>
              <Quote quote={quote} />
              <PhotoGrid photos={photos} label={photoLabel} />
              {body && <PostText text={body} mentions={mentions} />}
            </>
          )}
          {stamp}
        </div>
        {reactions}
        {tray}
      </div>
    </div>
  )
}
