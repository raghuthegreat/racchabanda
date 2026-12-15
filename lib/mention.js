// Tags (@) in posts (#44). A tag is picked from a list of people (the site's /api/forum/people),
// which puts "@<their exact name> " into the text; the post keeps that text as written plus who
// was tagged, [{id, name}] (threads.mentions, posts.mentions). Names have spaces, Telugu or
// English, and can repeat: the text is never parsed for names, only checked for the exact one.

export const MENTION_MAX = 5
const ID_MAX = 64
// A name ends where a letter, a vowel sign (Telugu's ా, ి ...) or a digit can't continue it
const CONTINUES = /[\p{L}\p{M}\p{N}_]/u

// The ids the browser sends: {ok, value: [ids as strings, each once]} or {ok: false, error}
export function mentionIds(value) {
  if (value === undefined || value === null) return { ok: true, value: [] }
  if (!Array.isArray(value)) return { ok: false, error: 'ప్రస్తావనలు సరిగ్గా లేవు' }
  const ids = []
  for (const v of value) {
    if (typeof v !== 'string' && !(typeof v === 'number' && Number.isFinite(v))) return { ok: false, error: 'ప్రస్తావనలు సరిగ్గా లేవు' }
    const id = String(v).trim()
    if (!id || id.length > ID_MAX) return { ok: false, error: 'ప్రస్తావనలు సరిగ్గా లేవు' }
    if (!ids.includes(id)) ids.push(id)
  }
  if (ids.length > MENTION_MAX) return { ok: false, error: `ఒక్కసారికి ${MENTION_MAX} మందినే ప్రస్తావించవచ్చు` }
  return { ok: true, value: ids }
}

// Is "@" + exactly this name in the text, not as the start of a longer word?
export function namedIn(text, name) {
  if (!name) return false
  const s = String(text || '')
  const tag = '@' + name
  for (let at = s.indexOf(tag); at !== -1; at = s.indexOf(tag, at + 1)) {
    const next = s.slice(at + tag.length).match(/^./su)
    if (!next || !CONTINUES.test(next[0])) return true
  }
  return false
}

// The people (from the site) really named in the text, not yourself, each once: [{id, name}]
export function keepMentions(text, people, meId) {
  const seen = new Set()
  const kept = []
  for (const p of people || []) {
    const id = String(p.id)
    if (id === String(meId) || seen.has(id) || !namedIn(text, p.name)) continue
    seen.add(id)
    kept.push({ id, name: p.name })
  }
  return kept
}

// Tagged now and not before: an edit tells only them
export function addedMentions(before, after) {
  const had = new Set((before || []).map((m) => String(m.id)))
  return (after || []).filter((m) => !had.has(String(m.id)))
}
