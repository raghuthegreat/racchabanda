// Who is suggested after "@" (#44): the thread's people first (they're who you're talking to),
// then the site's answer (the word's contributors; names containing what was typed, among people
// with public words or comments), then people who have only written in the forum. Names and
// photos are the site's current ones, since a tag is checked against them (lib/write.js): a
// renamed person is suggested under their new name; someone the site doesn't know is left out.
// The sources are passed in (app/api/people/route.js; fakes in the tests); any of them failing
// leaves the others. null when what was typed is too long (the route answers 400).
import { QUERY_MAX, matchesName, mergePeople } from './mention.js'

const safely = async (fn, fallback) => { try { return (await fn()) ?? fallback } catch (e) { return fallback } }

export async function suggestPeople({ q = '', threadId = null, word = '', me, exclude = [] }, { threadPeople, sitePeople, forumPeople, byIds = null }) {
  const typed = String(q || '').trim()
  if (typed.length > QUERY_MAX) return null
  const skip = [...new Set([me, ...exclude].filter(Boolean).map(String))]
  const here = threadId ? await safely(() => threadPeople(threadId), { word: '', people: [] }) : { word, people: [] }
  const [site, forum] = await Promise.all([
    safely(() => sitePeople({ q: typed, word: here.word || '', exclude: skip }), []),
    typed ? safely(() => forumPeople(typed), []) : [],
  ])
  let local = [...here.people, ...forum]
  if (byIds && local.length) {
    const current = await safely(() => byIds([...new Set(local.map((p) => String(p.id)))]), null)
    if (current) {
      const now = new Map(current.map((p) => [String(p.id), p]))
      local = local.filter((p) => now.has(String(p.id))).map((p) => now.get(String(p.id)))
    }
  }
  const ids = (list) => new Set(list.map((p) => String(p.id)))
  const inThread = ids(here.people)
  const threadSide = local.filter((p) => inThread.has(String(p.id)) && matchesName(p.name, typed))
  const forumSide = local.filter((p) => !inThread.has(String(p.id)) && matchesName(p.name, typed))
  return mergePeople([threadSide, site, forumSide], skip)
}
