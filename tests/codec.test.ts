import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { deliver, initial, type Ball } from '../src/cricket.ts'
import { schemaSQL, insertSQL, anchor, unpack, pack, type Row } from '../edge/codec.ts'
test('v1 SQLite preserves 10000 exact events and checkpoint seeks', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(schemaSQL)
  const put = db.prepare(insertSQL)
  let state = initial()
  const events: Ball[] = []
  for (let seq = 1; seq <= 10000; seq++) {
    const b = deliver(state, seq, undefined, 54821)
    put.run(...pack(state, b))
    events.push(b)
    state = b.state
  }
  const rows = db.prepare('SELECT * FROM v1 ORDER BY seq').all() as Row[]
  assert.deepEqual(unpack(rows), events)
  for (const start of [1, 30, 32, 33, 498, 1537, 8842, 10000]) {
    assert.deepEqual(
      unpack(rows.slice(anchor(start) - 1, start + 32)).filter((b) => b.seq >= start),
      events.slice(start - 1, start + 32),
    )
  }
  assert.throws(() => unpack(rows.slice(1, 3)))
  assert.throws(() => unpack([rows[0], rows[2]]))
  const bytes = Number(
    db.prepare('SELECT page_count*page_size AS size FROM pragma_page_count(),pragma_page_size()').get()!
      .size,
  )
  console.log({
    bytes,
    MiB36days3s: ((bytes / 10000) * 36 * 28800) / 2 ** 20,
    MiB36days2_4s: ((bytes / 10000) * 36 * 36000) / 2 ** 20,
  })
  db.close()
})
