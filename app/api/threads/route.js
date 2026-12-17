// POST /racchabanda/api/threads {title, body?, word?, region?, mentions?}: start a thread
// (lib/write.js); tagged people hear about it through the site (#44), after the answer is sent
import { handleWrite } from '@/lib/route'
import { createThread } from '@/lib/write'
import { peopleByIds } from '@/lib/site'
import { notifyLater } from '@/lib/later'

export async function POST(request) {
  return handleWrite(request, (store, me, input) => createThread(store, me, input, new Date(), { people: peopleByIds, notify: notifyLater }))
}
