// node --test: tags (@) in posts (lib/mention.js, #44). A tag is picked from a list; the post
// keeps the text as written ("@Sri Ram రెడ్డి గారూ") plus who was tagged ({id, name}).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MENTION_MAX, mentionIds, namedIn, keepMentions, addedMentions } from '../lib/mention.js'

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
