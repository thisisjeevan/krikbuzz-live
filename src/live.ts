import { useEffect, useState } from 'react'
import type { Ball } from './cricket'
export const path = '/api/matches/demo/'
export async function api(url: string, data?: object) {
  const response = await fetch(url.startsWith('/') ? url : path + url, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + (sessionStorage.token || ''),
    },
    method: data ? 'POST' : 'GET',
    body: JSON.stringify(data),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error)
  return result
}
export function useLive() {
  const [events, set] = useState<Ball[]>(() => {
    try {
      return JSON.parse(localStorage.match || '[]')
    } catch {
      return []
    }
  })
  const [connection, status] = useState('Connecting')
  const [refresh, bump] = useState(0)
  const [chat, chatBump] = useState(0)
  const [stream, setStream] = useState(false)
  const [messages, push] = useState<any[]>([])
  const [ranking, rank] = useState<any>()
  useEffect(() => {
    let stopped = false,
      ws: WebSocket | undefined,
      retry = 0,
      mark = 0,
      from = 0,
      last = Date.now(),
      timer = 0
    let applied = Date.now(),
      caughtUp = false
    const pending = new Map<number, any>()
    let data = events,
      seq = data.at(-1)?.seq || 0
    function save() {
      set(data)
      try {
        localStorage.match = JSON.stringify(data)
      } catch {}
    }
    function reconnect() {
      if (stopped) return
      status(navigator.onLine ? 'Reconnecting' : 'Offline')
      clearTimeout(timer)
      timer = window.setTimeout(connect, Math.min(12000, 500 * 2 ** retry++))
    }
    async function connect() {
      clearTimeout(timer)
      try {
        if (!navigator.onLine) {
          reconnect()
          return
        }
        if (!seq) {
          const [m] = await api('/api/matches')
          const batch = await api('balls?cycle=' + m.state.cycle)
          if (stopped) return
          data = batch.balls
          seq = data.at(-1)?.seq || 0
          save()
        }
        if (stopped) return
        caughtUp = false
        from = seq
        last = Date.now()
        const socket = new WebSocket(
          (location.protocol === 'https:' ? 'wss' : 'ws') +
            '://' +
            location.host +
            '/ws?matchId=demo&since=' +
            seq,
        )
        ws = socket
        socket.onclose = (e) => {
          if (e.code === 1008) {
            seq = 0
            data = []
          }
          reconnect()
        }
        socket.onmessage = (e) => {
          if (stopped) return
          last = Date.now()
          const b = JSON.parse(e.data)
          if (b.type === 'replay') mark = b.to
          if (b.type === 'live') {
            caughtUp = true
            setStream(!!b.streamUpdates)
            rank(undefined)
            applied = Date.now()
            status('Live')
            retry = 0
            bump((i) => i + 1)
            chatBump((i) => i + 1)
          }
          if (b.type === 'leaderboard') b.leaderboard ? rank(b) : bump((i) => i + 1)
          if (b.type === 'chat') push((list) => [...list.slice(-59), b])
          if (b.type === 'commentary' && b.seq > seq) {
            if (pending.size < 128) pending.set(b.seq, b)
            return
          }
          if (b.type === 'commentary') {
            data = data.map((v) =>
              v.seq === b.seq ? { ...v, commentary: b.commentary, source: b.source, recap: b.recap } : v,
            )
            if (seq >= mark) save()
          }
          if (b.type === 'ball' && b.seq > seq) {
            if (b.seq !== seq + 1) {
              socket.close()
              return
            }
            seq = b.seq
            applied = Date.now()
            if (caughtUp) status('Live')
            const extra = pending.get(seq)
            if (extra) {
              b.commentary = extra.commentary
              b.recap = extra.recap
              b.source = extra.source
              pending.delete(seq)
            }
            data = data.at(-1)?.cycle === b.cycle ? [...data, b] : [b]
            if (seq < mark) {
              status('Replaying ' + (seq - from) + ' / ' + (mark - from))
              if ((seq - from) % 100 === 0) save()
            } else save()
          }
        }
      } catch {
        reconnect()
      }
    }
    connect()
    const watch = setInterval(() => {
      if (ws?.readyState === 1) {
        if (Date.now() - last > 33000) ws.close()
        else if (caughtUp && Date.now() - applied > 12000) status('Delayed')
      }
    }, 3000)
    function online() {
      if (!ws || ws.readyState === 3) connect()
    }
    function offline() {
      status('Offline')
      ws?.close()
    }
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      stopped = true
      ws?.close()
      clearTimeout(timer)
      clearInterval(watch)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [])
  return { events, connection, refresh, chat, stream, messages, ranking }
}
