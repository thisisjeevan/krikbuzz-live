import WebSocket from 'ws'
import assert from 'node:assert/strict'
const urls = (process.env.BASE || 'http://127.0.0.1:3000').split(',')
const start = (await (await fetch(urls[0] + '/api/health')).json()).seq
const n = Number(process.env.BALLS || 10),
  lat: number[] = []
let gaps = 0,
  duplicates = 0,
  recovered = 0
const timeout = setTimeout(
  () => {
    console.error('Timed out')
    process.exit(1)
  },
  (n + 10) * 3000,
)
async function client(i: number) {
  let seq = start
  function connect(end: number, replay = false) {
    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(
        urls[i % urls.length].replace('http', 'ws') + '/ws?matchId=demo&since=' + seq,
      )
      ws.on('error', reject)
      ws.on('message', (raw) => {
        const b = JSON.parse(String(raw))
        if (b.type !== 'ball') return
        if (b.seq <= seq) duplicates++
        else {
          gaps += b.seq - seq - 1
          seq = b.seq
          if (!replay) lat.push(Date.now() - b.ts)
          else recovered++
        }
        if (seq >= end) {
          ws.close()
          resolve()
        }
      })
    })
  }
  await connect(start + n)
  await new Promise((r) => setTimeout(r, 5300))
  await connect(start + n + 2, true)
}
await Promise.all(Array.from({ length: 50 }, (_, i) => client(i)))
clearTimeout(timeout)
lat.sort((a, b) => a - b)
console.log(
  JSON.stringify({
    instances: urls.length,
    start,
    clients: 50,
    samples: lat.length,
    p50: lat[Math.ceil(0.5 * lat.length) - 1],
    p95: lat[Math.ceil(0.95 * lat.length) - 1],
    max: lat.at(-1),
    over1000: lat.filter((v) => v > 1000).length,
    gaps,
    duplicates,
    recovered,
  }),
)
assert.equal(lat.length, 50 * n)
assert.equal(gaps + duplicates, 0)
assert.ok(recovered >= 100)
assert.ok(lat.at(-1)! <= 1000)
