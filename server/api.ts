import { board, predict, profile } from './predictions.ts'
import { pushRoutes } from './push.ts'
import { community } from './community.ts'
import express from 'express'
import { ZodError } from 'zod'
import { auth, user } from './auth.ts'
import { balls, head, cursor, fail, tick } from './core.ts'
import { teams, windowFor, overs } from '../src/cricket.ts'
export function api(advance = () => tick(true), notify: (data: object) => void = () => {}) {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS))
  app.use(express.json({ limit: '16kb' }))
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    )
    if (req.path.startsWith('/api')) res.set('Cache-Control', 'no-store')
    if (
      req.headers.origin &&
      (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)
    )
      return res.sendStatus(403)
    next()
  })
  app.get('/api/health', async (_, res) => {
    const m = await head()
    const ok = m.seq > 0 && m.due > Date.now() - 10000
    res.status(ok ? 200 : 503).json({ ok, status: ok ? 'ok' : 'stale', seq: m.seq, due: m.due })
  })
  auth(app)
  app.get('/api/me', async (req, res) => res.json(await user(req)))
  app.get('/api/matches', async (_, res) => {
    const { seq, state } = await head()
    res.json([
      {
        id: 'demo',
        teams: teams.map((t) => t.name),
        simulation: true,
        status: 'live',
        seq,
        state,
        overs: overs(state.legal),
        next: windowFor(state),
      },
    ])
  })
  app.use('/api/matches/:id', (req, res, next) => {
    if (req.params.id !== 'demo') fail(404, 'Match not found')
    next()
  })
  app.get('/api/matches/:id/balls', async (req, res) => {
    const since = cursor.parse(req.query.since),
      cycle = cursor.parse(req.query.cycle)
    const { seq } = await head()
    const events = await balls(since, seq, cycle)
    res.json({
      balls: events,
      latestSeq: seq,
      hasMore: events.length === 500 && events.at(-1)!.seq < seq,
    })
  })
  app.post('/api/matches/:id/simulate', async (req, res) => {
    if ((await user(req)).role !== 'admin') fail(403, 'Admin access required.')
    res.json(await advance())
  })
  app.post('/api/matches/:id/predictions', async (req, res) =>
    res.status(201).json(await predict((await user(req)).id, req.body)),
  )
  app.get('/api/matches/:id/leaderboard', async (_, res) => res.json(await board()))
  app.get('/api/profile', async (req, res) => res.json(await profile((await user(req)).id)))
  pushRoutes(app)
  community(app, notify)
  app.use('/api', () => fail(404, 'Unknown endpoint'))
  app.use(express.static('dist'))
  const errors: express.ErrorRequestHandler = (err, req, res, next) => {
    const status = err instanceof ZodError ? 400 : err.status || 500
    if (status >= 500) console.error('Request failed', err.code || err.name)
    res
      .status(status)
      .json({
        error:
          status >= 500
            ? 'Service unavailable'
            : status === 400
              ? 'Invalid request. Check your input.'
              : err.message,
      })
  }
  app.use(errors)
  return app
}
