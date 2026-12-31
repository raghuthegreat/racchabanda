'use client'
import { useEffect, useRef, useState } from 'react'
import { embedUrl, thumbUrl, formatTime, playerEnded, PLAYER_ORIGIN } from '@/lib/video'

// One YouTube video under a post's text (#64). First only its picture and a play button: no
// YouTube code or cookies until the reader taps; then the privacy-enhanced player, from the
// link's start time to its end time. Shorts stand tall, others wide.
// A tap here plays the video and never opens the bubble's sticker tray (Bubble.js skips buttons).
// Replay: YouTube's own goes back to the video's beginning, so a clip with a start time listens
// for the player's "ended" message and puts "మళ్ళీ చూడండి" over it, which reloads the player at
// the start time. No YouTube script on the page: the player's own messages (enablejsapi=1).
export function timesLabel(start, end) {
  if (start && end) return `${formatTime(start)} – ${formatTime(end)}`
  if (start) return `${formatTime(start)} నుంచి`
  if (end) return `${formatTime(0)} – ${formatTime(end)}`
  return ''
}

export default function YouTubeEmbed({ video }) {
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [round, setRound] = useState(0)   // a new player for each replay
  const frame = useRef(null)
  const label = timesLabel(video.start, video.end)
  const listens = playing && !!video.start

  useEffect(() => {
    if (!listens) return
    const onMessage = (e) => {
      if (e.origin !== PLAYER_ORIGIN || !frame.current || e.source !== frame.current.contentWindow) return
      if (playerEnded(e.data)) setEnded(true)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [listens])

  // The player sends its messages once told someone is listening, and state changes once asked
  const hello = () => {
    const w = frame.current && frame.current.contentWindow
    if (!w || !listens) return
    w.postMessage(JSON.stringify({ event: 'listening', id: round, channel: 'widget' }), PLAYER_ORIGIN)
    w.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: round, channel: 'widget' }), PLAYER_ORIGIN)
  }

  const replay = (e) => { e.stopPropagation(); setEnded(false); setRound((r) => r + 1) }

  return (
    <div className={`rb-video${video.short ? ' rb-video-short' : ''}`}>
      {playing ? (
        <>
          <iframe key={round} ref={frame} src={embedUrl(video)} title="YouTube వీడియో" allowFullScreen onLoad={hello}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin" />
          {ended && (
            // The whole ended player is the button: a tap anywhere on it never reaches YouTube's
            // own replay underneath (which would start from 0:00)
            <button type="button" className="rb-video-replay" onClick={replay}>
              <span className="rb-video-replay-pill">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"></path>
                </svg>
                మళ్ళీ చూడండి ({label})
              </span>
            </button>
          )}
        </>
      ) : (
        <button type="button" className="rb-video-poster" aria-label={`YouTube వీడియో చూడండి${label ? ` (${label})` : ''}`}
                onClick={(e) => { e.stopPropagation(); setPlaying(true) }}>
          <img src={thumbUrl(video.id)} alt="" loading="lazy" decoding="async" />
          <span className="rb-video-play" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
          </span>
          {label && <span className="rb-video-times">{label}</span>}
        </button>
      )}
    </div>
  )
}
