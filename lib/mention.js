// Tags (@) in posts (#44). A tag is picked from a list of people (the site's /api/forum/people),
// which puts "@<their exact name> " into the text; the post keeps that text as written plus who
// was tagged, [{id, name}] (threads.mentions, posts.mentions). Names have spaces, Telugu or
// English, and can repeat: the text is never parsed for names, only checked for the exact one.

export const MENTION_MAX = 5
export const QUERY_MAX = 30     // a name is at most 30 characters (the site's NAME_MAX)
export const PEOPLE_MAX = 8     // suggestions in the list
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

// ---------- typing a tag ----------
// The "@..." being typed just before the cursor: {start (where the @ is), q (what follows)}, or
// null. q may have spaces ("@sri ra"); not after a letter (mail@example), not "@ " (a space
// first), not across a new line, at most QUERY_MAX characters.
export function mentionQuery(text, caret) {
  const before = String(text || '').slice(0, caret)
  const at = before.lastIndexOf('@')
  if (at === -1) return null
  const q = before.slice(at + 1)
  if (q.length > QUERY_MAX || /[\r\n]/.test(q) || q.startsWith(' ')) return null
  if (at > 0 && CONTINUES.test(before[at - 1])) return null
  return { start: at, q }
}

// Picking someone: the typed "@..." (start .. caret) becomes "@<full name> "; the cursor goes after it
export function insertMention(text, start, caret, name) {
  const s = String(text || '')
  const after = s.slice(caret)
  const tag = '@' + name
  const joined = s.slice(0, start) + tag + (after.startsWith(' ') ? '' : ' ') + after
  return { text: joined, caret: start + tag.length + 1 }
}

// For showing a post: its text in parts, each tag's "@name" its own part {text, mention: {id, name}}.
// Longest names first, so "@Sri Ram రెడ్డి" is one tag even when "Sri" is tagged too.
export function mentionParts(text, mentions) {
  const s = String(text || '')
  const tags = [...(mentions || [])].filter((m) => m && m.name).sort((a, b) => b.name.length - a.name.length)
  const parts = []
  let plain = ''
  let i = 0
  while (i < s.length) {
    const hit = s[i] === '@' && tags.find((m) => s.startsWith('@' + m.name, i)
      && !CONTINUES.test(s.slice(i + m.name.length + 1).match(/^./su)?.[0] || ''))
    if (hit) {
      if (plain) { parts.push({ text: plain }); plain = '' }
      parts.push({ text: '@' + hit.name, mention: { id: String(hit.id), name: hit.name } })
      i += hit.name.length + 1
    } else {
      plain += s[i]
      i += 1
    }
  }
  if (plain || !parts.length) parts.push({ text: plain })
  return parts
}

// Does the name contain what was typed (any case)? Nothing typed matches everyone.
export function matchesName(name, q) {
  const key = String(q || '').trim().toLocaleLowerCase()
  return !key || String(name || '').toLocaleLowerCase().includes(key)
}

// Suggestion lists joined in order: each person once ({id, name, pic}), the excluded left out, at most PEOPLE_MAX
export function mergePeople(lists, exclude) {
  const skip = new Set((exclude || []).map(String))
  const out = []
  for (const list of lists) {
    for (const p of list || []) {
      const id = String(p.id)
      if (skip.has(id) || out.length >= PEOPLE_MAX) continue
      skip.add(id)
      out.push({ id, name: p.name || '', pic: p.pic || '' })
    }
  }
  return out
}
