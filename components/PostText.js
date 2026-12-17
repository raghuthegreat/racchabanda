import { linkParts } from '@/lib/text'
import { mentionParts } from '@/lib/mention'
import { postVideos } from '@/lib/video'
import YouTubeEmbed from '@/components/YouTubeEmbed'
import InstagramEmbed from '@/components/InstagramEmbed'

// A post's text: line breaks kept, web addresses as links (rel nofollow: people's links), and
// nothing typed can become HTML (React escapes every part). YouTube videos and Instagram reels in
// it (at most VIDEO_MAX together) show under the text, the links staying in it (#64, #76). Tags (mentions, #44): each
// "@name" links to the person's profile on the site.
export default function PostText({ text, mentions = [] }) {
  const videos = postVideos(text)
  return (
    <>
      <div className="rb-text">
        {linkParts(text).map((p, i) => (p.href
          ? <a key={i} href={p.href} rel="nofollow ugc noopener" target="_blank">{p.text}</a>
          : mentionParts(p.text, mentions).map((m, j) => (m.mention
            ? <a key={`${i}-${j}`} className="rb-mention" href={`/user/${encodeURIComponent(m.mention.id)}`}>{m.text}</a>
            : <span key={`${i}-${j}`}>{m.text}</span>))))}
      </div>
      {videos.length > 0 && (
        <div className="rb-videos">{videos.map((v) => (v.kind === 'instagram'
          ? <InstagramEmbed key={`ig-${v.id}`} video={v} />
          : <YouTubeEmbed key={v.id} video={v} />))}</div>
      )}
    </>
  )
}
