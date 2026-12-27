import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { caps, budgetKey, prompt, reserveSQL } from '../edge/budget.ts'
test('durable AI counters fail closed and reset by UTC day', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE budgets(id INTEGER PRIMARY KEY,n INTEGER)')
  const stmt = db.prepare(reserveSQL)
  for (let i = 0; i < caps.questions; i++) assert.ok(stmt.get(budgetKey(0, 'questions'), caps.questions))
  assert.equal(stmt.get(budgetKey(86399999, 'questions'), caps.questions), undefined)
  assert.ok(stmt.get(budgetKey(0, 'moderation'), caps.moderation))
  assert.ok(stmt.get(budgetKey(86400000, 'questions'), caps.questions))
  assert.equal(prompt('task', '🔥'.repeat(256)), null)
  db.close()
})
