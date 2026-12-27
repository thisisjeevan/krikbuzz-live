import { DurableObject } from 'cloudflare:workers'
import { z } from 'zod'
import { deliver, overs, teams, windowFor, type Ball } from '../src/cricket.ts'
import { answerWith, compose, moderateWith, type Model } from '../server/analyst.ts'
import { enrich } from './codec.ts'
import { Log } from './store.ts'
import { aiModel, prompt, caps, budgetKey, maxOutput, reserveSQL, type Purpose } from './budget.ts'
import { creds, displayName, hash, check, issue, subject, fail } from './identity.ts'

interface Env {
  MATCH: DurableObjectNamespace<MatchRoom>
  ASSETS: Fetcher
  JWT_SECRET?: string
  PASSWORD_PEPPER?: string
  AI?: Ai
}
// Reserve 600 ms for scheduling jitter. One event plus one alarm costs 72k writes/day.
const interval = 2400
const cursor = z.coerce.number().int().min(0).max(2147483647)
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
export default {
  async fetch(r: Request, env: Env) {
    const url = new URL(r.url)
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/ws') return env.ASSETS.fetch(r)
    const origin = r.headers.get('origin')
    if (origin && origin !== url.origin) return json({ error: 'Cross-origin request denied' }, 403)
    if (!['GET', 'POST'].includes(r.method)) return json({ error: 'Method not allowed' }, 405)
    if (r.method === 'POST' && Number(r.headers.get('Content-Length') ?? Infinity) > 16384)
      return json({ error: 'Request body too large' }, 413)
    return env.MATCH.get(env.MATCH.idFromName('demo')).fetch(r)
  },
} satisfies ExportedHandler<Env>

export class MatchRoom extends DurableObject<Env> {
  db: Log
  last: ReturnType<Log['latest']>
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.db = new Log(ctx.storage.sql)
    this.last = this.db.latest()
  }
  reserve(category: number, cap: number) {
    const k = Math.floor(Date.now() / 86400000) * 10 + category
    if (!this.db.rows(reserveSQL, k, cap).length) fail(429, 'Daily service limit reached.')
  }
  provider(purpose: Purpose): Model {
    return async (task, data) => {
      const input = prompt(task, data)
      if (!input || !this.env.AI) return null
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        // Debit before making the call. Failed requests do not refund the daily allowance.
        const now = Date.now()
        const claimed = this.db.rows(reserveSQL, budgetKey(now, purpose), caps[purpose])
        if (!claimed.length) return null
        await this.ctx.storage.sync()
        const inference = this.env.AI.run(aiModel, {
          messages: [{ role: 'user', content: input }],
          temperature: 0,
          max_tokens: maxOutput,
        }).then((r: any) => {
          const u = r?.usage
          if (u && Number.isFinite(u.prompt_tokens) && Number.isFinite(u.completion_tokens)) {
            const neurons = Number.isFinite(u.neurons)
              ? u.neurons
              : (1542 * u.prompt_tokens + 10158 * u.completion_tokens) / 1e6
            this.db.sql.exec(
              'INSERT INTO inference VALUES (?,?,1,?,?,?) ON CONFLICT(day,purpose) DO UPDATE SET calls=calls+1,input=input+excluded.input,output=output+excluded.output,neurons=neurons+excluded.neurons',
              Math.floor(now / 86400000),
              purpose,
              u.prompt_tokens,
              u.completion_tokens,
              neurons,
            )
          }
          return r?.response ?? r?.choices?.[0]?.message?.content
        })
        // A late provider reply counts towards usage even if the UI already fell back.
        this.ctx.waitUntil(inference.catch(() => undefined))
        const result = await Promise.race([
          inference,
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), 4500)
          }),
        ])
        return typeof result === 'string' ? JSON.parse(result) : null
      } catch {
        return null
      } finally {
        if (timer !== undefined) clearTimeout(timer)
      }
    }
  }
  // One synchronous mutation per delivery. All state is reconstructed from the log after eviction.
  private timer?: ReturnType<typeof setTimeout>
  private armLocal(seq: number, due: number) {
    if (this.timer !== undefined) clearTimeout(this.timer)
    // The last connected delivery may be followed by a burst of close events.
    // Keep a single local deadline through that hand-off. Persisted alarms remain authoritative on eviction.
    if (!this.ctx.getWebSockets().length) return
    this.timer = setTimeout(
      () => {
        this.timer = undefined
        void this.ctx.blockConcurrencyWhile(async () => {
          if (seq !== this.last.seq || Date.now() < due) return
          try {
            await this.advance()
          } catch {
            this.last = this.db.latest()
            console.warn('Local deadline missed, retaining alarm recovery')
          }
        })
      },
      Math.max(0, due - Date.now()),
    )
  }
  async advance(force = false) {
    const due = this.last.ts + interval
    if (!force && Date.now() < due) {
      // A stale alarm must not replace a newer scheduled deadline.
      if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(due)
      return
    }
    const prev = this.last.state,
      b = deliver(prev, this.last.seq + 1)
    this.ctx.storage.transactionSync(() => this.db.append(prev, b))
    this.last = { seq: b.seq, state: b.state, ts: b.ts }
    const nextDue = b.ts + interval
    // Set the alarm first. For active streams leave a short grace period for the local deadline.
    await this.ctx.storage.setAlarm(nextDue + (this.ctx.getWebSockets().length ? 150 : 0))
    this.armLocal(b.seq, nextDue)
    await this.ctx.storage.sync()
    const frame = JSON.stringify(b)
    for (const ws of this.ctx.getWebSockets()) {
      try {
        const a = ws.deserializeAttachment()
        if (a?.replay) this.replay(ws, a.seq)
        else ws.send(frame)
      } catch {
        ws.close(1013, 'Resume from last ball')
      }
    }
    if ((b.complete || b.state.done) && this.ctx.getWebSockets().length)
      this.broadcast({ type: 'leaderboard', ...this.db.board(b.cycle) })
    this.ctx.waitUntil(this.commentary(b).catch(() => console.warn('Commentary unavailable')))
    return b
  }
  async commentary(b: Ball) {
    // Only innings endings and occasional boundaries are candidates for remote wording.
    const candidate = b.seq === 1 || b.state.done || (b.result === '6' && b.seq % 48 === 0)
    const event = await compose(b, candidate ? this.provider('commentary') : async () => null)
    const { commentary, recap, source } = event
    if (
      source === 'AI commentary' ||
      (recap && this.env.AI && JSON.stringify(recap) !== JSON.stringify(enrich(b).recap))
    ) {
      this.db.sql.exec(
        'UPDATE v1 SET ai=? WHERE seq=?',
        JSON.stringify({ commentary, recap, source }),
        b.seq,
      )
    }
    this.broadcast(event)
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.advance()
      } catch {
        // A late or retried alarm must never add a second ball for the same window.
        this.last = this.db.latest()
        await this.ctx.storage.setAlarm(Math.max(Date.now() + 2000, this.last.ts + interval))
        console.warn('Simulation will retry')
      }
    })
  }
  broadcast(event: object) {
    const frame = JSON.stringify(event)
    for (const ws of this.ctx.getWebSockets()) {
      try {
        if (!ws.deserializeAttachment()?.replay) ws.send(frame)
      } catch {
        ws.close(1013, 'Reconnect')
      }
    }
  }
  replay(ws: WebSocket, since: number) {
    const mark = this.last.seq
    // A session that fell far behind gets another bounded batch on each alarm.
    if (since < mark) {
      try {
        this.db.guardRead()
      } catch {
        ws.close(1013, 'Replay budget reached')
        return
      }
    }
    const batch = this.db.read(since, mark, 0, 128)
    for (const b of batch) ws.send(JSON.stringify(b))
    const seq = batch.at(-1)?.seq ?? since
    if (seq < mark) ws.serializeAttachment({ replay: true, seq })
    else {
      ws.serializeAttachment({ replay: false })
      ws.send(JSON.stringify({ type: 'live', seq, streamUpdates: true }))
    }
  }
  openSocket(r: Request, url: URL) {
    if (r.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return json({ error: 'WebSocket required' }, 426)
    const since = cursor.parse(url.searchParams.get('since') ?? 0)
    const [client, ws] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(ws)
    if (url.searchParams.get('matchId') !== 'demo' || since > this.last.seq)
      ws.close(1008, 'Invalid cursor')
    else {
      ws.send(JSON.stringify({ type: 'replay', to: this.last.seq }))
      this.replay(ws, since)
    }
    return new Response(null, { status: 101, webSocket: client })
  }
  webSocketMessage(ws: WebSocket) {
    ws.close(1008, 'Read-only stream')
  }
  webSocketClose(ws: WebSocket) {
    ws.close(1000, 'Closed')
  }
  webSocketError(ws: WebSocket) {
    ws.close(1011, 'Socket error')
  }
  async auth(body: unknown, signup: boolean, ip: string) {
    const { email, password } = creds.parse(body)
    if (
      !this.env.JWT_SECRET ||
      this.env.JWT_SECRET.length < 32 ||
      this.env.JWT_SECRET === this.env.PASSWORD_PEPPER
    )
      fail(503, 'Authentication not configured')
    this.reserve(3, 400)
    this.db.limit('auth:' + ip, 20, 60000)
    if (signup) {
      const { name, username } = body as any
      const display = displayName.parse(name ?? username)
      const digest = await hash(password, this.env.PASSWORD_PEPPER)
      const insert = this.db.rows(
        'INSERT INTO users(id,name,email,hash) VALUES (?,?,?,?) ON CONFLICT DO NOTHING RETURNING id',
        crypto.randomUUID(),
        display,
        email,
        digest,
      )
      if (!insert.length) fail(409, 'Email or display name already in use.')
    }
    const [u] = this.db.rows('SELECT * FROM users WHERE email=?', email)
    if (!signup && !(await check(password, u?.hash, this.env.PASSWORD_PEPPER)))
      fail(401, 'Incorrect email or password.')
    return json(
      { token: await issue(u.id, this.env.JWT_SECRET), user: { id: u.id, name: u.name, role: u.role } },
      signup ? 201 : 200,
    )
  }
  async user(r: Request) {
    const id = await subject(r, this.env.JWT_SECRET)
    return (
      this.db.rows('SELECT id,name,role FROM users WHERE id=?', id)[0] ?? fail(401, 'Sign in again.')
    )
  }
  async fetch(r: Request): Promise<Response> {
    try {
      // Only the initial request starts the clock. Repair stale scheduling without manufacturing a ball on a read.
      if (
        this.last.seq &&
        Date.now() - this.last.ts > interval * 3 &&
        (await this.ctx.storage.getAlarm()) === null
      )
        await this.ctx.storage.setAlarm(Date.now() + 50)
      if (!this.last.seq) {
        await this.ctx.blockConcurrencyWhile(async () => {
          if (!this.last.seq) await this.advance()
        })
      }
      const url = new URL(r.url),
        path = url.pathname,
        post = r.method === 'POST',
        ip = r.headers.get('cf-connecting-ip') || 'local'
      const body: any = post ? await r.json().catch(() => null) : null
      if (!post) {
        if (path === '/ws') return this.openSocket(r, url)
        const { seq, ts, state } = this.last
        if (path === '/api/health') {
          const ok = seq > 0 && Date.now() - ts <= interval * 3
          return json(
            {
              ok,
              status: ok ? 'ok' : 'stale',
              seq,
              serverTime: Date.now(),
              due: ts + interval,
              backend: 'durable-sqlite',
            },
            ok ? 200 : 503,
          )
        }
        if (path === '/api/usage') {
          const day = Math.floor(Date.now() / 86400000)
          return json({
            day,
            bytes: this.db.sql.databaseSize,
            inference: this.db.rows(
              'SELECT purpose,calls,input,output,neurons FROM inference WHERE day=?',
              day,
            ),
            reservations: this.db.rows(
              'SELECT id%10 AS category,n FROM budgets WHERE id BETWEEN ? AND ?',
              day * 10,
              day * 10 + 8,
            ),
          })
        }
        if (path === '/api/matches')
          return json([
            {
              id: 'demo',
              teams: teams.map((t) => t.name),
              simulation: true,
              status: 'live',
              seq,
              state,
              overs: overs(state.legal),
              next: windowFor(state),
              streamUpdates: true,
            },
          ])
        if (path === '/api/push') return json({ key: null })
        this.db.guardRead()
        if (path === '/api/me') return json(await this.user(r))
        if (path === '/api/profile') return json(this.db.profile((await this.user(r)).id))
      }
      if (post) this.db.guardRead()
      if (post && (path === '/api/auth/signup' || path === '/api/auth/login'))
        return await this.auth(body, path.endsWith('signup'), ip)
      const root = '/api/matches/demo/'
      if (!path.startsWith(root)) return json({ error: 'Match not found' }, 404)
      const action = path.slice(root.length)
      if (!post) {
        if (action === 'balls') {
          const after = cursor.parse(url.searchParams.get('since') ?? 0),
            cycle = cursor.parse(url.searchParams.get('cycle') ?? 0)
          const events = this.db.read(after, this.last.seq, cycle)
          return json({
            balls: events,
            latestSeq: this.last.seq,
            hasMore: events.length === 500 && events.at(-1)!.seq < this.last.seq,
          })
        }
        if (action === 'leaderboard') return json(this.db.board(this.last.state.cycle))
        if (action === 'chat')
          return json({
            messages: this.db.rows('SELECT * FROM messages ORDER BY rowid DESC LIMIT 60').reverse(),
          })
      } else {
        if (action === 'ask') {
          const q = z.string().trim().min(2).max(220).parse(body?.question)
          this.reserve(4, 600)
          this.db.limit('ask:' + ip, 12, 30000)
          return json(
            await answerWith(q, this.provider('questions'), async () =>
              this.db.read(0, this.last.seq, this.last.state.cycle),
            ),
          )
        }
        const u = await this.user(r)
        if (action === 'predictions') {
          this.reserve(5, 1000)
          return json(this.db.predict(u.id, body, this.last.state), 201)
        }
        if (action === 'simulate') {
          if (u.role !== 'admin') fail(403, 'Admin access required.')
          this.reserve(6, 50)
          return json(await this.ctx.blockConcurrencyWhile(() => this.advance(true)))
        }
        if (action === 'chat') {
          const message = z.string().trim().min(1).max(240).parse(body?.message)
          this.reserve(7, 1000)
          this.db.limit('chat:' + u.id)
          await moderateWith(message, this.provider('moderation'))
          const item = { id: crypto.randomUUID(), name: u.name, message, ts: Date.now() }
          this.db.sql.exec(
            'INSERT INTO messages VALUES (?,?,?,?)',
            item.id,
            item.name,
            item.message,
            item.ts,
          )
          this.broadcast({ type: 'chat', ...item })
          return json(item, 201)
        }
      }
      return json({ error: 'Unknown endpoint' }, 404)
    } catch (e: any) {
      if (e instanceof z.ZodError) return json({ error: 'Invalid request. Check your input.' }, 400)
      if ([401, 403, 409, 422, 429, 503].includes(e?.status)) return json({ error: e.message }, e.status)
      console.warn('Request failed', e?.name)
      return json({ error: 'Service unavailable' }, 500)
    }
  }
}
