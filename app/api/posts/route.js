// POST /racchabanda/api/posts {threadId, body}: reply in a thread; the thread's author and
// earlier repliers hear about it through the site (🔔 + email). That call runs after the answer
// is sent (Next.js after()), so the person never waits for it; a failure is only logged.
// Tagged people (input.mentions) are checked with the site and told the same way (#44).
import { handleWrite } from '@/lib/route'
import { createReply } from '@/lib/write'
import { peopleByIds } from '@/lib/site'
import { notifyLater } from '@/lib/later'

export async function POST(request) {
  return handleWrite(request, (store, me, input) => createReply(store, me, input, { notify: notifyLater, people: peopleByIds }))
}
