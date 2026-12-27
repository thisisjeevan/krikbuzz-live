import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const urls = (process.env.BASE || 'http://127.0.0.1:3000').split(',')
const n = Number(process.env.BALLS || 10)
assert.ok(Number.isSafeInteger(n) && n >= 2)
const health = async () => (await (await fetch(urls[0] + '/api/health')).json()).seq as number
// Public origins and the runner have independent wall clocks. A timestamp from
// the same room must lie between request send and receive. Use minimum RTT.
async function calibrate() {
  if (!urls[0].startsWith('https:')) return { offset: 0, rtt: 0 }
  const samples = []
  for (let i = 0; i < 6; i++) {
    const sent = Date.now()
    const r = await fetch(urls[0] + '/api/health', { cache: 'no-store' })
    assert.ok(r.ok)
    const { serverTime } = await r.json()
    const received = Date.now()
    assert.ok(Number.isFinite(serverTime))
    samples.push({ offset: (sent + received) / 2 - serverTime, rtt: received - sent })
  }
  return samples.sort((a, b) => a.rtt - b.rtt)[0]
}
const before = await calibrate()
const initial = await health()
const timeout = setTimeout(
  () => {
    console.error('Timed out waiting for the match stream')
    process.exit(1)
  },
  (n + 20) * 3000,
)
const clients = Array.from({ length: 50 }, (_, i) => ({ url: urls[i % urls.length], seq: initial }))
let gaps = 0,
  duplicates = 0,
  recovered = 0,
  start = Infinity
const times = new Map<number, number>()
const lat: number[] = []
function deferred() {
  let resolve!: () => void, reject!: (e: unknown) => void
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}
const live: Promise<void>[] = []
function connect(client: (typeof clients)[number], replaying = false) {
  const ws = new WebSocket(client.url.replace('http', 'ws') + '/ws?matchId=demo&since=' + client.seq)
  const ready = deferred()
  const done = deferred()
  ws.on('error', (e) => {
    ready.reject(e)
    done.reject(e)
  })
  ws.on('message', (raw) => {
    const b = JSON.parse(String(raw))
    if (b.type === 'live') {
      assert.equal(client.seq, b.seq)
      ready.resolve()
      if (replaying) {
        assert.ok(b.seq >= start + n + 2)
        ws.close()
        done.resolve()
      }
    }
    if (b.type !== 'ball') return
    if (b.seq <= client.seq) {
      duplicates++
      return
    }
    gaps += b.seq - client.seq - 1
    client.seq = b.seq
    if (replaying) {
      recovered++
      times.set(b.seq, b.ts)
    } else if (b.seq > start && b.seq <= start + n) {
      lat.push(Date.now() - b.ts)
      times.set(b.seq, b.ts)
      if (b.seq === start + n) {
        ws.close()
        done.resolve()
      }
    }
  })
  live.push(ready.promise)
  return done.promise
}
const first = clients.map((c) => connect(c))
await Promise.all(live)
// Measure a common window only after all 50 sockets have completed their initial replay.
start = Math.max(...clients.map((c) => c.seq))
await Promise.all(first)
const disconnected = Date.now()
await delay(5300)
while ((await health()) < start + n + 2) await delay(150)
const waitMs = Date.now() - disconnected
await Promise.all(clients.map((c) => connect(c, true)))
clearTimeout(timeout)
const after = await calibrate()
lat.sort((a, b) => a - b)
const rawMax = lat.at(-1)!
const offset = (before.offset + after.offset) / 2
const uncertainty = (Math.max(before.rtt, after.rtt) + Math.abs(before.offset - after.offset)) / 2
for (let i = 0; i < lat.length; i++) lat[i] -= offset
const stamps = [...times.entries()].sort((a, b) => a[0] - b[0]).map((t) => t[1])
const intervals = stamps.slice(1).map((v, i) => v - stamps[i])
console.log(
  JSON.stringify({
    instances: urls.length,
    start,
    clients: clients.length,
    samples: lat.length,
    before,
    after,
    rawMax,
    uncertainty,
    p50: lat[Math.ceil(0.5 * lat.length) - 1],
    p95: lat[Math.ceil(0.95 * lat.length) - 1],
    max: lat.at(-1),
    over1000: lat.filter((v) => v > 1000).length,
    gaps,
    duplicates,
    recovered,
    waitMs,
    maxInterval: Math.max(...intervals),
    above3s: intervals.filter((ms) => ms > 3000).length,
  }),
)
assert.equal(lat.length, clients.length * n)
assert.equal(gaps + duplicates, 0)
assert.ok(recovered >= 100)
assert.ok(lat[0] >= -uncertainty)
assert.ok(lat.at(-1)! + uncertainty <= 1000)
assert.ok(
  intervals.every((ms) => ms <= 3000),
  'Delivery gap over three seconds',
)
