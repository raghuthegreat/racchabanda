// A post's photos: thumbnails (light to load), each opening the full photo. width/height come
// from the saved size, so the page doesn't jump as they load. label: the thread's title, for
// the alt text (lib/photos.js photoAlt).
import { fitSize, photoAlt, THUMB_PX } from '@/lib/photos'

export default function PhotoGrid({ photos, label = '' }) {
  if (!photos || !photos.length) return null
  return (
    <div className={`rb-photo-grid rb-photo-grid-${Math.min(photos.length, 4)}`}>
      {photos.map((p, i) => {
        const t = fitSize(p.w, p.h, THUMB_PX)
        return (
          <a key={p.full} href={p.full} target="_blank" rel="noopener" className="rb-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.thumb} alt={photoAlt(label, i, photos.length)} width={t.w} height={t.h} loading="lazy" />
          </a>
        )
      })}
    </div>
  )
}
