'use client'
import { useCallback, useState } from 'react'
import { postVideos, formatTime, cleanTimes, applyVideoTimes, thumbUrl } from '@/lib/video'

// Start and end times for the YouTube videos in a text box (#64): while the text has a YouTube
// link (Instagram reels have no times, #76), a row per video (at most VIDEO_MAX) under the box: its picture (also a preview: no picture,
// no video) and two optional fields, మొదలు and ముగింపు. Sending writes them into the link
// (t= and end=, lib/video.js); a link whose fields were not touched is sent exactly as typed.
//   const times = useVideoTimes()
//   <VideoTimes text={text} times={times} />            the rows
//   const r = times.apply(body)   r.ok ? r.body : r.error   just before sending
//   times.reset()                                          after sending
export function useVideoTimes() {
  const [values, setValues] = useState({})   // video id -> {start, end} as typed; only touched ones
  const set = useCallback((id, field, value, video) => setValues((all) => ({
    ...all, [id]: { ...(all[id] || initial(video)), [field]: value },
  })), [])
  const reset = useCallback(() => setValues({}), [])
  const apply = useCallback((body) => {
    const changes = []
    for (const v of youtubeOnly(body)) {
      if (!values[v.id]) continue
      const c = cleanTimes(values[v.id].start, values[v.id].end)
      if (!c.ok) return { ok: false, error: c.error }
      changes.push({ href: v.href, start: c.start, end: c.end })
    }
    return { ok: true, body: applyVideoTimes(body, changes) }
  }, [values])
  return { values, set, reset, apply }
}

// The YouTube ones among the videos the post will show
const youtubeOnly = (text) => postVideos(text).filter((v) => v.kind === 'youtube')

const initial = (v) => ({ start: v.start ? formatTime(v.start) : '', end: v.end ? formatTime(v.end) : '' })

export default function VideoTimes({ text, times }) {
  const videos = youtubeOnly(text)
  if (!videos.length) return null
  return (
    <div className="rb-video-times-rows">
      {videos.map((v) => {
        const val = times.values[v.id] || initial(v)
        return (
          <div className="rb-video-times-row" key={v.id}>
            <img src={thumbUrl(v.id)} alt="" className={v.short ? 'rb-video-times-thumb rb-video-times-thumb-short' : 'rb-video-times-thumb'} />
            <label>మొదలు
              <input className="rb-input rb-time" autoComplete="off" placeholder="0:00" maxLength={8} value={val.start}
                     onChange={(e) => times.set(v.id, 'start', e.target.value, v)} />
            </label>
            <label>ముగింపు
              <input className="rb-input rb-time" autoComplete="off" placeholder="చివరి వరకు" maxLength={8} value={val.end}
                     onChange={(e) => times.set(v.id, 'end', e.target.value, v)} />
            </label>
          </div>
        )
      })}
    </div>
  )
}
