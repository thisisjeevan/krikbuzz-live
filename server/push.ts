import * as webpush from 'web-push'
import type { Express } from 'express'
import { z } from 'zod'
import { query } from './db.ts'
import type { Ball } from '../src/cricket.ts'
import { fail, limit } from './core.ts'
const { VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT } = process.env
const enabled = !!(VAPID_PUBLIC && VAPID_PRIVATE && VAPID_SUBJECT)
if (enabled) webpush.setVapidDetails(VAPID_SUBJECT!, VAPID_PUBLIC!, VAPID_PRIVATE!)
const sub = z.object({
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine((v) => {
      const u = new URL(v)
      return (
        u.protocol === 'https:' &&
        !u.port &&
        !u.username &&
        !u.password &&
        /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
          u.hostname,
        )
      )
    }),
  keys: z.object({
    p256dh: z.string().regex(/^[a-zA-Z0-9_-]{87}$/),
    auth: z.string().regex(/^[a-zA-Z0-9_-]{22}$/),
  }),
})
export function pushRoutes(app: Express) {
  app.get('/api/push', (_, res) => res.json({ key: enabled ? VAPID_PUBLIC : null }))
  app.post('/api/push', async (req, res) => {
    if (!enabled) fail(503, 'Push not configured')
    await limit('push:' + req.ip)
    const data = sub.parse(req.body)
    await query(
      'INSERT INTO subscriptions VALUES (?,?) ON CONFLICT(endpoint) DO UPDATE SET body=excluded.body',
      data.endpoint,
      JSON.stringify(data),
    )
    res.status(201).json({ ok: true })
  })
}
export async function wicket(b: Ball) {
  if (!enabled || b.result !== 'W') return
  const rows = await query('SELECT * FROM subscriptions')
  for (const row of rows)
    try {
      await webpush.sendNotification(
        JSON.parse(row.body),
        JSON.stringify({
          seq: b.seq,
          body: b.batter + ' bowled by ' + b.bowler + ' · ' + b.state.runs + '/' + b.state.wickets,
        }),
        { TTL: 60, timeout: 4000 },
      )
    } catch (e: any) {
      if ([404, 410].includes(e.statusCode))
        await query('DELETE FROM subscriptions WHERE endpoint=?', row.endpoint)
    }
}
