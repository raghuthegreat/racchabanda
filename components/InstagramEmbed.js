'use client'
import { useState } from 'react'
import { instagramEmbedUrl } from '@/lib/video'

// One Instagram reel or post under a post's text (#76). First a card in Instagram's colours with
// a play button: no Instagram code or cookies until the reader taps; then Instagram's own player
// (its /embed/ page) in a frame, without its embed.js, so the frame has a fixed tall size
// (forum.css .rb-video-ig). No start / end times and no picture before the tap (that needs
// Instagram's developer API). A private or embed-off reel shows Instagram's "View on Instagram";
// the link in the text still works. A tap here never opens the bubble's sticker tray.
export default function InstagramEmbed({ video }) {
  const [playing, setPlaying] = useState(false)
  const what = video.path === 'p' ? 'పోస్ట్' : 'రీల్'
  return (
    <div className="rb-video rb-video-ig">
      {playing ? (
        <iframe src={instagramEmbedUrl(video)} title={`Instagram ${what}`} allowFullScreen
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <button type="button" className="rb-video-poster rb-video-ig-poster" aria-label={`Instagram ${what} చూడండి`}
                onClick={(e) => { e.stopPropagation(); setPlaying(true) }}>
          <span className="rb-video-ig-logo" aria-hidden="true"><i className="fab fa-instagram"></i></span>
          <span className="rb-video-play" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
          </span>
          <span className="rb-video-ig-label">Instagram {what} చూడండి</span>
        </button>
      )}
    </div>
  )
}
