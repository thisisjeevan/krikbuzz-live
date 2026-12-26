import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { createServer } from 'node:http'
process.env.SQLITE_PATH = ':memory:'
const { migrate, closeDb } = await import('../server/db.ts')
const { realtime } = await import('../server/realtime.ts')
const { tick } = await import('../server/core.ts')
test('ordered replay during writes, recovery after lost publication', { timeout: 10000 }, async (t) => {
  await migrate()
  const server = createServer()
  const hub = await realtime(server)
  server.listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  t.after(async () => {
    hub.close()
    server.close()
    await closeDb()
  })
  for (let i = 0; i < 100; i++) await tick(true)
  function read(from: number, to: number) {
    const ws = new WebSocket(
      'ws://127.0.0.1:' + (server.address() as any).port + '/ws?matchId=demo&since=' + from,
    )
    const seen: number[] = []
    return new Promise<number[]>((resolve) =>
      ws.on('message', (raw) => {
        const m = JSON.parse(String(raw))
        if (m.type === 'ball') seen.push(m.seq)
        if (m.type === 'ball' && m.seq === to) {
          ws.close()
          resolve(seen)
        }
      }),
    )
  }
  const p = read(0, 101)
  await tick(true)
  hub.notify()
  assert.deepEqual(
    await p,
    Array.from({ length: 101 }, (_, i) => i + 1),
  )
  await tick(true)
  const q = read(101, 103)
  setTimeout(() => tick(true), 50)
  assert.deepEqual(await q, [102, 103])
})
