import test from 'node:test'
import assert from 'node:assert/strict'
process.env.SQLITE_PATH = ':memory:'
const { migrate, query, closeDb } = await import('../server/db.ts')
test('repeatable schema', async () => {
  await migrate()
  await migrate()
  assert.equal((await query('SELECT id FROM matches'))[0].id, 'demo')
  await closeDb()
})
