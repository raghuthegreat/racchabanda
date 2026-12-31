// The site's 🔔 / email calls run after the answer is sent (Next.js after()), so the person never
// waits for the site; a failure is only logged. Routes pass this to lib/write.js as notify.
import { after } from 'next/server'
import { notifyReply } from './site.js'

export function notifyLater(args) {
  after(() => notifyReply(args).catch((e) => console.error('forum notify failed', e)))
}
