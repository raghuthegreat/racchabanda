// node --test: tags (@) in posts (lib/mention.js, #44). A tag is picked from a list; the post
// keeps the text as written ("@Sri Ram రెడ్డి గారూ") plus who was tagged ({id, name}).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MENTION_MAX, mentionIds, namedIn, keepMentions, addedMentions, mentionQuery, insertMention, mentionParts, matchesName, mergePeople, PEOPLE_MAX, QUERY_MAX } from '../lib/mention.js'

test('at most 5 tags a post', () => {
  assert.equal(MENTION_MAX, 5)
})

test('mentionIds: none -> []; ids as strings, each once, in order', () => {
  assert.deepEqual(mentionIds(undefined), { ok: true, value: [] })
  assert.deepEqual(mentionIds(null), { ok: true, value: [] })
  assert.deepEqual(mentionIds([]), { ok: true, value: [] })
  assert.deepEqual(mentionIds(['b', 12, 'b', 'a']), { ok: true, value: ['b', '12', 'a'] })
})

test('mentionIds: more than 5 people -> a Telugu error; not a list or odd entries -> an error', () => {
  const six = mentionIds(['1', '2', '3', '4', '5', '6'])
  assert.equal(six.ok, false)
  assert.match(six.error, /5/)
  assert.equal(mentionIds(['1', '2', '3', '4', '5', '5']).ok, true, 'repeats count once')
  assert.equal(mentionIds('u1').ok, false)
  assert.equal(mentionIds([{ id: 'u1' }]).ok, false)
  assert.equal(mentionIds(['']).ok, false)
  assert.equal(mentionIds(['x'.repeat(65)]).ok, false)
})

test('namedIn: "@" + the exact name, ending at a space, punctuation or the end', () => {
  assert.equal(namedIn('@Sri Ram రెడ్డి గారూ, మీ వైపు?', 'Sri Ram రెడ్డి'), true)
  assert.equal(namedIn('అడుగుదాం @రమ్య', 'రమ్య'), true)
  assert.equal(namedIn('@Ramu, @Ravi!', 'Ravi'), true)
  assert.equal(namedIn('@Ramu', 'Ram'), false, 'part of a longer name is not a tag')
  assert.equal(namedIn('@రమ్యా', 'రమ్య'), false, 'a Telugu vowel sign after it continues the word')
  assert.equal(namedIn('Ramu గారూ', 'Ramu'), false, 'no @, no tag')
  assert.equal(namedIn('@ramu', 'Ramu'), false, 'exact, as the list put it in')
  assert.equal(namedIn('@Sri Ra రెడ్డి', 'Sri Ram రెడ్డి'), false, 'edited away')
  assert.equal(namedIn('x', ''), false)
})

test('keepMentions: the people really named in the text, not yourself, each once', () => {
  const people = [{ id: 'u2', name: 'Ramu' }, { id: 'u3', name: 'రమ్య' }, { id: 'u1', name: 'సీత' }, { id: 'u4', name: 'Ravi' }]
  assert.deepEqual(keepMentions('@Ramu @రమ్య @సీత ఏమంటారు?', people, 'u1'),
                   [{ id: 'u2', name: 'Ramu' }, { id: 'u3', name: 'రమ్య' }])
  assert.deepEqual(keepMentions('ఎవరూ లేరు', people, 'u1'), [])
  assert.deepEqual(keepMentions('@Ramu', [{ id: 'u2', name: 'Ramu' }, { id: 'u2', name: 'Ramu' }], 'u1'), [{ id: 'u2', name: 'Ramu' }])
  assert.deepEqual(keepMentions('@Ramu', [{ id: 'u2', name: 'Ramu', pic: 'p', email: 'never' }], 'u1'), [{ id: 'u2', name: 'Ramu' }], 'only id and name are kept')
})

test('addedMentions: who is tagged now and was not before (an edit tells only them)', () => {
  const before = [{ id: 'u2', name: 'Ramu' }]
  const after = [{ id: 'u2', name: 'Ramu' }, { id: 'u3', name: 'రమ్య' }]
  assert.deepEqual(addedMentions(before, after), [{ id: 'u3', name: 'రమ్య' }])
  assert.deepEqual(addedMentions(null, after), after)
  assert.deepEqual(addedMentions(after, before), [])
})

// ---------- typing a tag (step 3) ----------
test('mentionQuery: the "@..." being typed at the cursor -> {start, q}; q may have spaces', () => {
  assert.deepEqual(mentionQuery('@', 1), { start: 0, q: '' })
  assert.deepEqual(mentionQuery('అడుగుదాం @రమ', 12), { start: 9, q: 'రమ' })
  assert.deepEqual(mentionQuery('@sri ra', 7), { start: 0, q: 'sri ra' })
  assert.deepEqual(mentionQuery('(@Ra', 4), { start: 1, q: 'Ra' }, 'after punctuation is fine')
  assert.deepEqual(mentionQuery('@Ramu గారూ @La', 3), { start: 0, q: 'Ra' }, 'only up to the cursor')
})

test('mentionQuery: no tag being typed -> null', () => {
  assert.equal(mentionQuery('ఏమీ లేదు', 4), null)
  assert.equal(mentionQuery('mail@example', 12), null, 'an @ inside a word (an email address) is not a tag')
  assert.equal(mentionQuery('@ 5 గంటలకు', 10), null, 'a space right after @ is not a tag')
  assert.equal(mentionQuery('@Ramu\nఎలా', 9), null, 'a new line ends it')
  assert.equal(mentionQuery('@' + 'r'.repeat(QUERY_MAX + 1), QUERY_MAX + 2), null, 'more than 30 characters ends it')
  assert.equal(mentionQuery('@' + 'r'.repeat(QUERY_MAX), QUERY_MAX + 1)?.q.length, QUERY_MAX)
})

test('insertMention: the typed "@..." becomes "@<full name> ", cursor after it', () => {
  assert.deepEqual(insertMention('అడుగుదాం @శ్రీ', 9, 14, 'Sri Ram రెడ్డి'), { text: 'అడుగుదాం @Sri Ram రెడ్డి ', caret: 25 })
  assert.deepEqual(insertMention('@ra ఏమంటారు', 0, 3, 'Ravi'), { text: '@Ravi ఏమంటారు', caret: 6 }, 'no double space')
})

test('mentionParts: "@name" of each tag as its own part; longest names first; nothing else', () => {
  const tags = [{ id: 'u3', name: 'Sri' }, { id: 'u2', name: 'Sri Ram రెడ్డి' }]
  assert.deepEqual(mentionParts('@Sri Ram రెడ్డి గారూ, @Sri కూడా', tags), [
    { text: '@Sri Ram రెడ్డి', mention: { id: 'u2', name: 'Sri Ram రెడ్డి' } },
    { text: ' గారూ, ' },
    { text: '@Sri', mention: { id: 'u3', name: 'Sri' } },
    { text: ' కూడా' },
  ])
  assert.deepEqual(mentionParts('@Ramu', [{ id: 'u1', name: 'Ram' }]), [{ text: '@Ramu' }], 'part of a longer word stays text')
  assert.deepEqual(mentionParts('plain', []), [{ text: 'plain' }])
  assert.deepEqual(mentionParts('plain', undefined), [{ text: 'plain' }])
})

test('matchesName: contains what was typed, any case; nothing typed matches everyone', () => {
  assert.equal(matchesName('Sri Ram రెడ్డి', 'RAM'), true)
  assert.equal(matchesName('రమ్య', 'రమ'), true)
  assert.equal(matchesName('Ramu', 'ర'), false)
  assert.equal(matchesName('Ramu', ''), true)
})

test('mergePeople: lists in order, each person once, the excluded left out, at most 8', () => {
  const a = [{ id: 'u1', name: 'A', pic: '' }, { id: 'u2', name: 'B', pic: '' }]
  const b = [{ id: 'u2', name: 'B', pic: '' }, { id: 'u3', name: 'C', pic: '' }]
  assert.deepEqual(mergePeople([a, b], ['u1']).map((p) => p.id), ['u2', 'u3'])
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, pic: '' }))
  assert.equal(PEOPLE_MAX, 8)
  assert.equal(mergePeople([many], []).length, 8)
  assert.deepEqual(mergePeople([[{ id: 'u9', name: 'X', pic: 'p', email: 'never' }]], []), [{ id: 'u9', name: 'X', pic: 'p' }])
})
