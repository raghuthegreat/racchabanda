// node --test: the front page's region chips (lib/regions.js)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHIP_REGIONS, REGIONS, regionId } from '../lib/regions.js'

test('the chips are the four big regions in the site\'s menu order: ఉత్తరాంధ్ర first', () => {
  assert.deepEqual(CHIP_REGIONS, ['ఉత్తరాంధ్ర', 'కోస్తా', 'తెలంగాణ', 'రాయలసీమ'])
  assert.deepEqual(CHIP_REGIONS, REGIONS.slice(0, 4).map(([r]) => regionId(r)))
})
