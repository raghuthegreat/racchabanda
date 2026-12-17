import { sitemapThreads } from '@/lib/forum'
import { readDb } from '@/lib/db'
import { sitemapEntries } from '@/lib/seo'

// /racchabanda/sitemap.xml (#41 step 1): the front page and every thread, so crawlers find the
// older threads too (the list shows them only behind "ఇంకా చూపించు"). Listed in the site's
// robots.txt. Asked of the database on each visit: always current, and crawlers come rarely.
export const dynamic = 'force-dynamic'

export default async function sitemap() {
  return sitemapEntries(await sitemapThreads(readDb()))
}
