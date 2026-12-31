// Reading from Supabase, shared by lib/forum.js (pages) and lib/store.js (writes).
// Supabase answers at most ROWS_MAX rows per request and says nothing about the rest, so a
// query that can grow past it (a thread's replies, its stickers) is read with readAll.

export const ROWS_MAX = 1000

export function must({ data, error }) {
  if (error) throw new Error(`supabase: ${error.message}`)
  return data
}

// Every row of a query, ROWS_MAX at a time. make() builds the query afresh each time, with a
// fixed order (ending in a unique column such as id) so the chunks neither skip nor repeat a
// row; a chunk shorter than ROWS_MAX is the last. Small results cost one request, as before.
export async function readAll(make) {
  const out = []
  for (let from = 0; ; from += ROWS_MAX) {
    const chunk = must(await make().range(from, from + ROWS_MAX - 1)) || []
    out.push(...chunk)
    if (chunk.length < ROWS_MAX) return out
  }
}
