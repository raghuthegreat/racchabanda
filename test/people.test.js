// node --test: who is suggested after "@" (lib/people.js suggestPeople, #44). The sources are
// passed in: the thread's people (forum), the site's search (word contributors, public names),
// and people who have only written in the forum.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggestPeople } from '../lib/people.js'

const P = (id, name) => ({ id, name, pic: '' })
function sources({ thread = [], site = [], forum = [], word = 'బేగ' } = {}) {
  const asked = { site: [], forum: [] }
  return {
    asked,
    threadPeople: async () => ({ word, people: thread }),
    sitePeople: async (args) => { asked.site.push(args); return site },
    forumPeople: async (q) => { asked.forum.push(q); return forum },
  }
}

test('nothing typed: the thread\'s people, then the word\'s contributors; forum search not asked', async () => {
  const s = sources({ thread: [P('u2', 'రఘు'), P('u3', 'Ramu')], site: [P('u6', 'Lakshmi')] })
  const out = await suggestPeople({ q: '', threadId: 7, me: 'u1', exclude: [] }, s)
  assert.deepEqual(out.map((p) => p.id), ['u2', 'u3', 'u6'])
  assert.deepEqual(s.asked.site, [{ q: '', word: 'బేగ', exclude: ['u1'] }])
  assert.deepEqual(s.asked.forum, [])
})

test('typed: the thread\'s matching people first, then the site\'s, then forum-only writers', async () => {
  const s = sources({ thread: [P('u2', 'రఘు'), P('u3', 'Ramu')], site: [P('u5', 'Ravi'), P('u3', 'Ramu')], forum: [P('u9', 'Rajesh')] })
  const out = await suggestPeople({ q: 'ra', threadId: 7, me: 'u1', exclude: [] }, s)
  assert.deepEqual(out.map((p) => p.id), ['u3', 'u5', 'u9'])
  assert.deepEqual(s.asked.forum, ['ra'])
})

test('never yourself, never someone already tagged; at most 8', async () => {
  const many = Array.from({ length: 10 }, (_, i) => P(`m${i}`, `Ra ${i}`))
  const s = sources({ thread: [P('u1', 'Ramya (me)'), P('u3', 'Ramu')], site: many })
  const out = await suggestPeople({ q: 'ra', threadId: 7, me: 'u1', exclude: ['u3'] }, s)
  assert.ok(!out.some((p) => p.id === 'u1' || p.id === 'u3'))
  assert.equal(out.length, 8)
  assert.deepEqual(s.asked.site[0].exclude.sort(), ['u1', 'u3'])
})

test('no thread (a new thread\'s form): the word typed there goes to the site', async () => {
  const s = sources({ site: [P('u6', 'Lakshmi')] })
  s.threadPeople = async () => { throw new Error('should not be asked') }
  const out = await suggestPeople({ q: '', threadId: null, word: 'బేగ', me: 'u1', exclude: [] }, s)
  assert.deepEqual(out.map((p) => p.id), ['u6'])
  assert.equal(s.asked.site[0].word, 'బేగ')
})

test('a source failing leaves the others (the site down still suggests the thread\'s people)', async () => {
  const s = sources({ thread: [P('u2', 'రఘు')] })
  s.sitePeople = async () => { throw new Error('down') }
  s.forumPeople = async () => { throw new Error('down') }
  const out = await suggestPeople({ q: 'ర', threadId: 7, me: 'u1', exclude: [] }, s)
  assert.deepEqual(out.map((p) => p.id), ['u2'])
})

test('more than 30 characters -> null (the route answers 400)', async () => {
  assert.equal(await suggestPeople({ q: 'r'.repeat(31), threadId: 7, me: 'u1', exclude: [] }, sources()), null)
})

test('names and photos come from the site (current: a tag is checked against them); people it does not know are dropped; site down -> the forum\'s copies', async () => {
  const s = sources({ thread: [P('u2', 'Old Name'), P('u7', 'Gone')], forum: [P('u9', 'Rajesh old')] })
  s.byIds = async (ids) => ids.filter((id) => id !== 'u7').map((id) => ({ id, name: { u2: 'New Name', u9: 'Rajesh' }[id], pic: 'p' }))
  const out = await suggestPeople({ q: '', threadId: 7, me: 'u1', exclude: [] }, s)
  assert.deepEqual(out, [{ id: 'u2', name: 'New Name', pic: 'p' }])
  const typed = await suggestPeople({ q: 'raj', threadId: 7, me: 'u1', exclude: [] }, s)
  assert.deepEqual(typed.map((p) => p.name), ['Rajesh'])
  s.byIds = async () => null
  const down = await suggestPeople({ q: '', threadId: 7, me: 'u1', exclude: [] }, s)
  assert.deepEqual(down.map((p) => p.name), ['Old Name', 'Gone'])
})
