import { linkParts } from '@/lib/text'
import { postVideos } from '@/lib/video'
import YouTubeEmbed from '@/components/YouTubeEmbed'

// A post's text: line breaks kept, web addresses as links (rel nofollow: people's links), and
// nothing typed can become HTML (React escapes every part). YouTube videos in it (at most
// VIDEO_MAX) show under the text, the links staying in it (#64).
export default function PostText({ text }) {
  const videos = postVideos(text)
  return (
    <>
      <div className="rb-text">
        {linkParts(text).map((p, i) => (p.href
          ? <a key={i} href={p.href} rel="nofollow ugc noopener" target="_blank">{p.text}</a>
          : <span key={i}>{p.text}</span>))}
      </div>
      {videos.length > 0 && (
        <div className="rb-videos">{videos.map((v) => <YouTubeEmbed key={v.id} video={v} />)}</div>
      )}
    </>
  )
}
