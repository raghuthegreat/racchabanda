// GET /racchabanda/api/people?q=&thread=&word=&exclude=a,b: who to suggest after "@" (#44,
// lib/people.js). Logged-in people only (tagging needs an account anyway); names and photos only,
// the people who already show their name in public. Never cached.
import { getMe, peopleByIds, searchPeople } from '@/lib/site'
import { forumPeople, threadPeople, parseId } from '@/lib/forum'
import { readDb } from '@/lib/db'
import { suggestPeople } from '@/lib/people'

const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const EXCLUDE_MAX = 10

export async function GET(request) {
  const me = (await getMe(request.headers.get('cookie') || '')).user
  if (!me) return json(401, { error: 'login', people: [] })
  const u = new URL(request.url)
  const exclude = (u.searchParams.get('exclude') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, EXCLUDE_MAX)
  const db = readDb()
  const people = await suggestPeople({
    q: u.searchParams.get('q') || '', threadId: parseId(u.searchParams.get('thread')),
    word: (u.searchParams.get('word') || '').trim().slice(0, 100), me: me.id, exclude,
  }, {
    threadPeople: (id) => threadPeople(db, id),
    sitePeople: (args) => searchPeople(args),
    forumPeople: (q) => forumPeople(db, q),
    byIds: (ids) => peopleByIds(ids),
  })
  if (people === null) return json(400, { error: 'bad request', people: [] })
  return json(200, { people })
}
