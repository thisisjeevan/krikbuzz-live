import { WebSocketServer, WebSocket } from 'ws'
import type { Server } from 'node:http'
import { Redis } from 'ioredis'
import { balls, head, cursor } from './core.ts'
import type { Ball } from '../src/cricket.ts'
const channel = 'krikbuzz:demo'
export async function realtime(server: Server) {
  let high = (await head()).seq
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024, perMessageDeflate: false })
  const peers = new Map<WebSocket, { alive: boolean; seq: number; pending: Ball[] | null }>()
  function send(ws: WebSocket, v: unknown) {
    if (ws.readyState !== 1) return
    if (ws.bufferedAmount > 1_000_000) return ws.terminate()
    ws.send(JSON.stringify(v))
  }
  function apply(ws: WebSocket, b: Ball) {
    const p = peers.get(ws)
    if (!p || b.seq <= p.seq) return
    if (b.seq !== p.seq + 1) return ws.close(1013, 'Reconnect for replay')
    send(ws, b)
    p.seq = b.seq
  }
  wss.on('connection', (ws, req) => {
    if (!URL.canParse(req.url!, 'http://localhost')) return ws.close(1008)
    const url = new URL(req.url!, 'http://localhost')
    const since = cursor.safeParse(url.searchParams.get('since') ?? 0)
    if (url.searchParams.get('matchId') !== 'demo' || !since.success) return ws.close(1008)
    const p = { alive: true, seq: since.data, pending: [] as Ball[] | null }
    peers.set(ws, p)
    ws.on('close', () => peers.delete(ws))
    ws.on('error', () => ws.terminate())
    ws.on('pong', () => (p.alive = true))
    async function replay() {
      const mark = (await head()).seq
      if (p.seq > mark) return ws.close(1008, 'Invalid cursor')
      send(ws, { type: 'replay', to: mark })
      while (p.seq < mark && ws.readyState === 1) {
        const batch = await balls(p.seq, mark, 0, 64)
        if (!batch.length) return ws.close(1013)
        for (const b of batch) apply(ws, b)
        while (ws.readyState === 1 && ws.bufferedAmount > 128000)
          await new Promise((r) => setTimeout(r, 15))
      }
      for (const b of p.pending!) apply(ws, b)
      p.pending = null
      send(ws, { type: 'live', seq: p.seq })
    }
    replay().catch(() => ws.terminate())
  })
  let active = false,
    dirty = false
  async function pump() {
    dirty = true
    if (active) return
    active = true
    try {
      while (dirty) {
        dirty = false
        const rows = await balls(high, 2147483647, 0, 64)
        for (const b of rows) {
          if (b.seq !== high + 1) throw Error('gap')
          high = b.seq
          for (const [ws, p] of peers) {
            if (!p.pending) apply(ws, b)
            else if (p.pending.length < 256) p.pending.push(b)
            else ws.terminate()
          }
        }
        if (rows.length === 64) dirty = true
      }
    } catch {
      console.error('Retrying delivery scan')
    } finally {
      active = false
    }
  }
  const poll = setInterval(pump, 500)
  const ping = setInterval(() => {
    for (const [ws, p] of peers) {
      if (!p.alive) {
        ws.terminate()
        continue
      }
      p.alive = false
      ws.ping()
      send(ws, { type: 'heartbeat', seq: high })
    }
  }, 15000)
  const url = process.env.REDIS_URL
  const pub = url ? new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false }) : null,
    sub = pub?.duplicate({ enableOfflineQueue: true })
  function receive(data: any) {
    if (data.type === 'wake') void pump()
    else for (const ws of peers.keys()) send(ws, data)
  }
  const id = crypto.randomUUID()
  for (const c of [pub, sub]) c?.on('error', () => console.warn('Redis unavailable, polling SQL'))
  sub?.on('message', (_, raw) => {
    try {
      const msg = JSON.parse(raw)
      if (msg.id !== id) receive(msg.data)
    } catch {}
  })
  if (sub) void sub.subscribe(channel).catch(() => {})
  return {
    notify(data: object = { type: 'wake' }) {
      receive(data)
      pub?.publish(channel, JSON.stringify({ id, data })).catch(() => {})
    },
    close() {
      clearInterval(poll)
      clearInterval(ping)
      for (const ws of peers.keys()) ws.terminate()
      wss.close()
      pub?.disconnect()
      sub?.disconnect()
    },
  }
}
