import { z } from 'zod'
import type { Express } from 'express'
import { user } from './auth.ts'
import { limit } from './core.ts'
import { query } from './db.ts'
import { moderate, ask } from './intelligence.ts'
export function community(app: Express, notify: (data: object) => void) {
  const path = '/api/matches/:id/'
  app.get(path + 'chat', async (_, res) => {
    const messages = await query(
      "SELECT m.id,u.name,m.body AS message,m.ts FROM messages m JOIN users u ON m.uid=u.id WHERE match='demo' ORDER BY ts DESC LIMIT 60",
    )
    res.json({ messages: messages.reverse() })
  })
  app.post(path + 'chat', async (req, res) => {
    const u = await user(req)
    await limit('chat:' + u.id)
    const message = z
      .string()
      .trim()
      .min(1)
      .max(240)
      .parse(req.body?.message ?? req.body?.text)
    await moderate(message)
    const item = { id: crypto.randomUUID(), name: u.name, message, ts: Date.now() }
    await query("INSERT INTO messages VALUES (?,'demo',?,?,?)", item.id, u.id, message, item.ts)
    notify({ type: 'chat', ...item })
    res.status(201).json(item)
  })
  app.post(path + 'ask', async (req, res) => {
    await limit('ask:' + req.ip, 12, 30000)
    res.json(await ask(z.string().trim().min(2).max(220).parse(req.body?.question)))
  })
}
