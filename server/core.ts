import { settle } from './predictions.ts'
import { query, txn, lock, type Query } from './db.ts'
import { initial, deliver, type Ball, type State } from '../src/cricket.ts'
import { z } from 'zod'
export function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status })
}
export const cursor = z.coerce.number().int().min(0).max(2147483647).default(0)
export async function head(q: Query = query, write = false) {
  const [m] = await q("SELECT * FROM matches WHERE id='demo'" + (write ? lock : ''))
  return {
    seq: m.seq as number,
    state: m.seq ? (JSON.parse(m.state) as State) : initial(),
    due: Number(m.due),
  }
}
export async function balls(from: number, to = 2147483647, cycle?: number, limit = 500) {
  const rows = await query(
    "SELECT b.body,c.line,c.source,c.recap FROM balls b LEFT JOIN comments c ON c.match=b.match AND c.seq=b.seq WHERE b.match='demo' AND b.seq>? AND b.seq<=?" +
      (cycle ? ' AND b.cycle=?' : '') +
      ' ORDER BY b.seq LIMIT ?',
    from,
    to,
    ...(cycle ? [cycle] : []),
    limit,
  )
  return rows.map(({ body, line, source, recap }): Ball => ({
    ...JSON.parse(body),
    commentary: line ?? undefined,
    source: source ?? undefined,
    recap: recap ? JSON.parse(recap) : undefined,
  }))
}
export async function tick(force = false) {
  return txn(async (q) => {
    const m = await head(q, true)
    if (!force && m.due > Date.now()) return
    const b = deliver(m.state, m.seq + 1, undefined, Number(process.env.SEED || 73))
    await q("INSERT INTO balls VALUES ('demo',?,?,?,?)", b.seq, b.cycle, b.innings, JSON.stringify(b))
    await q(
      "UPDATE matches SET seq=?,state=?,due=? WHERE id='demo'",
      b.seq,
      JSON.stringify(b.state),
      b.ts + 2500,
    )
    if (b.complete || b.state.done) await settle(q, b)
    return b
  })
}
export async function limit(scope: string, count = 5, ms = 10000) {
  await txn(async (q) => {
    await q("INSERT INTO limits VALUES (?,'[]') ON CONFLICT DO NOTHING", scope)
    const [row] = await q('SELECT times FROM limits WHERE scope=?' + lock, scope)
    const now = Date.now(),
      list: number[] = JSON.parse(row.times).filter((n: number) => n > now - ms)
    if (list.length >= count) fail(429, 'Too many requests. Try again shortly.')
    await q('UPDATE limits SET times=? WHERE scope=?', JSON.stringify([...list, now]), scope)
  })
}
