import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, deliver, overs, windowFor } from '../src/cricket.ts'
import { award } from '../server/predictions.ts'
test('bucket edges', () =>
  assert.deepEqual(
    [5, 6, 10, 11].map((r) => award(r, '0-5')),
    [10, 3, 3, 0],
  ))
test('extras, free hits, singles and end changes', () => {
  let s = deliver(initial(), 1, 'Wd').state
  assert.equal(windowFor(s)?.over, 2)
  s = deliver(s, 2, 'Nb').state
  s = deliver(s, 3, 'W').state
  assert.equal(s.wickets, 0)
  assert.equal(s.legal, 1)
  assert.equal(s.extras, 2)
  s = deliver(s, 4, '1').state
  assert.equal(s.striker, 1)
  for (let i = 0; i < 4; i++) s = deliver(s, 5 + i, '0').state
  assert.equal(overs(s.legal), '1.0')
  assert.equal(s.striker, 0)
  assert.equal(s.overRuns, 3)
})
test('all out and successful chase start a fresh cycle', () => {
  let s = initial()
  for (let i = 1; i <= 10; i++) s = deliver(s, i, 'W').state
  assert.ok(s.done)
  s = deliver(s, 11, 'Wd').state
  assert.equal(s.target, 1)
  assert.ok(s.done)
  assert.equal(deliver(s, 12).cycle, 2)
})
test('20 overs and accounting across 5000 events', () => {
  let s = initial()
  for (let i = 0; i < 120; i++) s = deliver(s, i, '1').state
  assert.ok(s.done)
  for (let i = 120; i < 5120; i++) {
    s = deliver(s, i).state
    assert.equal(
      s.runs,
      s.bat.reduce((a, b) => a + b.runs, s.extras),
    )
    assert.equal(
      s.runs,
      s.bowl.reduce((a, b) => a + b.runs, 0),
    )
    assert.ok(s.legal <= 120)
  }
})
