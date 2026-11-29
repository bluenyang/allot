// V-8 (the canvas comparison of 0.1.10-rc.2): the small rules behind 현황's and 돈의 흐름's look that the boards
// NextHome / NextFlow set (test/rc2 v8-compare c1 … c11).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { phaseColors } from '../../src/components/ui/tone'

test('(c2) a phase chip takes its colours by the phase number: 1 grey, 2 green, 3 slate, then again', () => {
  const grey = { background: 'var(--fill)', color: 'var(--text-2)' }
  const green = { background: 'var(--primary-soft)', color: 'var(--primary-text)' }
  const slate = { background: 'var(--phase3-soft)', color: 'var(--phase3-text)' }
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(phaseColors), [grey, green, slate, grey, green, slate])
  assert.deepEqual(phaseColors(0), grey, 'no number reads as the first')
})
