import { wicket } from './push.ts'
import { annotate } from './intelligence.ts'
import { api } from './api.ts'
import { createServer } from 'node:http'
import { migrate } from './db.ts'
import { tick } from './core.ts'
import { realtime } from './realtime.ts'
if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL && !process.env.SQLITE_PATH)
  throw Error('Set DATABASE_URL or a persistent SQLITE_PATH')
await migrate()
const server = createServer(
  api(
    () => advance(true),
    (data) => hub.notify(data),
  ),
)
const hub = await realtime(server)
async function advance(force = false) {
  const b = await tick(force)
  if (b) {
    hub.notify()
    setImmediate(() => wicket(b).catch(() => console.warn('Push unavailable')))
    setImmediate(() =>
      annotate(b)
        .then(hub.notify)
        .catch(() => console.error('Comment unavailable')),
    )
    if (b.complete || b.state.done) hub.notify({ type: 'leaderboard' })
  }
  return b
}
async function simulate() {
  try {
    await advance()
  } catch {
    console.error('Simulation retry')
  }
  setTimeout(simulate, 125)
}
await simulate()
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1')
