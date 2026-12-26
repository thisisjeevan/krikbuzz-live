import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
const a = 'http://127.0.0.1:3100',
  b = 'http://127.0.0.1:3101'
const root = '/api/matches/demo/'
let token = ''
async function post(base: string, path: string, body: object) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  })
}
const id = Date.now()
const user = await post(a, '/api/auth/signup', {
  email: id + '@example.test',
  name: 'Probe' + id,
  password: crypto.randomUUID(),
})
assert.equal(user.status, 201)
token = (await user.json()).token
const socket = new WebSocket(
  b.replace('http', 'ws') +
    '/ws?matchId=demo&since=' +
    (await (await fetch(b + '/api/health')).json()).seq,
)
const timeout = setTimeout(() => {
  throw Error('No cross-instance chat')
}, 8000)
const message = new Promise<void>((resolve) =>
  socket.on('message', (data) => {
    const m = JSON.parse(String(data))
    if (m.type === 'chat' && m.name === 'Probe' + id) resolve()
  }),
)
await new Promise((r) => socket.once('open', r))
const chat = await post(a, root + 'chat', { message: 'Great shot!' })
assert.equal(chat.status, 201)
await message
clearTimeout(timeout)
socket.close()
const requests = await Promise.all(
  [a, b, a, b, a].map((base) => post(base, root + 'chat', { message: 'Go Wolves!' })),
)
assert.deepEqual(requests.map((r) => r.status).sort(), [201, 201, 201, 201, 429])
const m = (await (await fetch(a + '/api/matches')).json())[0]
if (m.next) {
  const picks = await Promise.all(
    [a, b].map((base) => post(base, root + 'predictions', { ...m.next, bucket: '6-10' })),
  )
  assert.deepEqual(picks.map((r) => r.status).sort(), [201, 409])
}
console.log('Cross-instance auth, message delivery, rate window and prediction uniqueness passed')
