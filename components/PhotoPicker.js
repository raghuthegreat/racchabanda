'use client'
import { useEffect, useRef, useState } from 'react'
import { uploadPhoto } from '@/lib/upload'
import { PHOTOS_MAX, imageFiles } from '@/lib/photos'

// Picking and uploading forum photos (up to 4; on phones, the camera or the gallery). Each is
// resized and uploaded at once (lib/upload.js); value / onChange hold the uploaded
// {full, thumb, w, h} list, onBusy tells the form to wait while uploads run.
// On a computer, photos can also be dragged onto the form or pasted into it (a screenshot, a
// copied image): the form around the hidden file input gets the drop and paste (enabled: photos
// are on and the person is logged in). While a photo is dragged over it, the form has the class
// rb-drop-on. A photo dropped anywhere else on the page is not opened in the tab (that would
// leave the page and what was typed).
//   usePhotoUploads: the logic, for the chat's message bar (its 📷 sits inside the bar)
//   PhotoPreviews:   the previews with ✕
//   PhotoPicker:     both with a "📷 ఫోటో" button, for the new-thread form
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files')

export function usePhotoUploads({ value, onChange, onBusy, enabled = true }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(0)
  const [error, setError] = useState('')
  const room = PHOTOS_MAX - value.length - busy

  async function add(fileList) {
    const { files, error: left } = imageFiles(fileList, room)
    setError(left)
    if (!files.length) return
    setBusy((n) => n + files.length)
    onBusy && onBusy(true)
    let list = value
    for (const file of files) {
      try {
        const photo = await uploadPhoto(file)
        list = [...list, photo]
        onChange(list)
      } catch (err) {
        setError(err.message)
      } finally {
        setBusy((n) => n - 1)
      }
    }
    onBusy && onBusy(false)
  }

  function picked(e) {
    const files = [...e.target.files]
    e.target.value = ''
    add(files)
  }

  // Drop and paste on the form; the latest add() and enabled are read through a ref
  const latest = useRef(null)
  latest.current = { add, enabled }
  useEffect(() => {
    const form = input.current && input.current.closest('form')
    if (!form) return undefined
    let depth = 0   // dragenter / dragleave also fire for the form's own children
    const on = (yes) => form.classList.toggle('rb-drop-on', yes)
    const enter = (e) => {
      if (!hasFiles(e) || !latest.current.enabled) return
      e.preventDefault()
      depth += 1
      on(true)
    }
    const over = (e) => {
      if (!hasFiles(e) || !latest.current.enabled) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
    const leave = (e) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) on(false)
    }
    const drop = (e) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      on(false)
      if (latest.current.enabled) latest.current.add(e.dataTransfer.files)
    }
    const paste = (e) => {
      const files = [...(e.clipboardData?.files || [])]
      if (!files.length || !latest.current.enabled) return   // text: an ordinary paste
      e.preventDefault()
      latest.current.add(files)
    }
    // Elsewhere on the page a dropped photo would open in the tab: refuse it there
    const away = (e) => {
      if (!hasFiles(e) || form.contains(e.target)) return
      e.preventDefault()
      if (e.type === 'dragover') e.dataTransfer.dropEffect = 'none'
    }
    form.addEventListener('dragenter', enter)
    form.addEventListener('dragover', over)
    form.addEventListener('dragleave', leave)
    form.addEventListener('drop', drop)
    form.addEventListener('paste', paste)
    window.addEventListener('dragover', away)
    window.addEventListener('drop', away)
    return () => {
      form.removeEventListener('dragenter', enter)
      form.removeEventListener('dragover', over)
      form.removeEventListener('dragleave', leave)
      form.removeEventListener('drop', drop)
      form.removeEventListener('paste', paste)
      window.removeEventListener('dragover', away)
      window.removeEventListener('drop', away)
      on(false)
    }
  }, [])

  const fileInput = <input ref={input} type="file" accept="image/*" multiple hidden onChange={picked} />
  return { fileInput, open: () => input.current && input.current.click(), busy, error, room }
}

export function PhotoPreviews({ value, onChange, busy }) {
  if (!value.length && !busy) return null
  return (
    <div className="rb-photo-previews">
      {value.map((p, i) => (
        <span className="rb-photo-preview" key={p.full}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.thumb} alt="" />
          <button type="button" aria-label="ఈ ఫోటో తీసేయండి" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
        </span>
      ))}
      {Array.from({ length: busy }, (_, i) => <span className="rb-photo-preview rb-photo-loading" key={`b${i}`} aria-label="ఫోటో పంపుతున్నాం" />)}
    </div>
  )
}

export default function PhotoPicker({ value, onChange, onBusy }) {
  const up = usePhotoUploads({ value, onChange, onBusy })
  return (
    <div className="rb-photos-pick">
      <PhotoPreviews value={value} onChange={onChange} busy={up.busy} />
      {up.fileInput}
      {up.room > 0 && (
        <button type="button" className="rb-photo-add" onClick={up.open}>
          <i className="fas fa-camera" aria-hidden="true"></i> ఫోటో{value.length ? ` (${value.length}/${PHOTOS_MAX})` : ''}
        </button>
      )}
      {up.error && <span className="rb-error" role="alert">{up.error}</span>}
    </div>
  )
}
