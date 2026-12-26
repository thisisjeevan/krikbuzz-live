import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, deliver, windowFor } from '../src/cricket.ts'
process.env.SQLITE_PATH = ':memory:'
const { query, migrate, txn, closeDb } = await import('../server/db.ts')
const { predict, settle, profile } = await import('../server/predictions.ts')
test('first extra locks, last legal ball scores extras once, incomplete and unopened overs void', async (t) => {
  await migrate()
  t.after(closeDb)
  await query("INSERT INTO users VALUES ('u','a@b.test','a','test','fan')")
  await predict('u', { over: 1, bucket: '6-10' })
  let b = deliver(initial(), 1, 'Wd')
  assert.equal(windowFor(b.state)?.over, 2)
  await query('UPDATE matches SET seq=?,state=?', b.seq, JSON.stringify(b.state))
  await assert.rejects(predict('u', { over: 1, bucket: '0-5' }), { status: 409 })
  await predict('u', { over: 2, bucket: '0-5' })
  for (let i = 2; i <= 7; i++) b = deliver(b.state, i, '1')
  assert.equal(b.state.overRuns, 7)
  await txn((q) => settle(q, b))
  await txn((q) => settle(q, b))
  assert.equal((await profile('u')).points, 10)
  b = deliver({ ...b.state, wickets: 9 }, 8, 'W')
  await txn((q) => settle(q, b))
  const p = await profile('u')
  assert.equal(p.picks[0].points, -1)
  assert.equal(p.played, 1)
  assert.equal(p.accuracy, 100)
  assert.deepEqual(windowFor(b.state), { cycle: 1, innings: 2, over: 1 })
})
test('last over has no next over until the innings ends', () => {
  const s = { ...initial(), legal: 114 }
  assert.equal(windowFor(s)?.over, 20)
  assert.equal(windowFor(deliver(s, 115, 'Nb').state), null)
})
