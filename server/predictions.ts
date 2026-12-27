import { windowFor, type Ball } from '../src/cricket.ts'
import { query, txn, type Query } from './db.ts'
import { award, choices, schema } from './points.ts'
export { award } from './points.ts'
import { head, fail } from './core.ts'
export async function settle(q: Query, b: Ball) {
  const key = [b.cycle, b.innings, b.over]
  if (b.complete) {
    for (const choice of choices)
      await q(
        "UPDATE picks SET actual=?,points=? WHERE match='demo' AND cycle=? AND innings=? AND ov=? AND bucket=? AND points IS NULL",
        b.state.overRuns,
        award(b.state.overRuns, choice),
        ...key,
        choice,
      )
  }
  if (b.state.done)
    await q(
      "UPDATE picks SET points=-1 WHERE match='demo' AND cycle=? AND innings=? AND points IS NULL",
      b.cycle,
      b.innings,
    )
}
export async function predict(uid: string, input: unknown) {
  const pick = schema.parse(input)
  return txn(async (q) => {
    const n = windowFor((await head(q, true)).state)
    if (
      !n ||
      Object.entries(n).some(
        ([k, v]) => pick[k as keyof typeof n] !== undefined && pick[k as keyof typeof n] !== v,
      )
    )
      return fail(409, 'That prediction window is closed.')
    const [p] = await q(
      "INSERT INTO picks(uid,match,cycle,innings,ov,bucket) VALUES (?,'demo',?,?,?,?) ON CONFLICT DO NOTHING RETURNING bucket",
      uid,
      n.cycle,
      n.innings,
      n.over,
      pick.bucket,
    )
    if (!p) fail(409, 'You already predicted this over.')
    return { ...n, bucket: pick.bucket }
  })
}
export async function board() {
  const {
    state: { cycle },
  } = await head()
  const rows = await query(
    "SELECT u.name,u.id, SUM(p.points) AS points, COUNT(*) AS played, SUM(CASE WHEN p.points=10 THEN 1 ELSE 0 END) AS hits FROM picks p JOIN users u ON p.uid=u.id WHERE match='demo' AND cycle=? AND points>=0 GROUP BY u.id,u.name ORDER BY points DESC,hits DESC,u.name",
    cycle,
  )
  return { cycle, leaderboard: rows.map((r, i) => ({ ...r, rank: i + 1 })) }
}
export async function profile(uid: string) {
  const picks = await query(
    'SELECT cycle,innings,ov,bucket,points,actual FROM picks WHERE uid=? ORDER BY cycle DESC,innings DESC,ov DESC',
    uid,
  )
  const played = picks.filter((p) => p.points != null && p.points >= 0)
  const hits = played.filter((p) => p.points === 10).length
  const streak = played.findIndex((p) => p.points !== 10)
  return {
    picks: picks.slice(0, 100),
    played: played.length,
    accuracy: played.length ? Math.round((hits * 100) / played.length) : 0,
    points: played.reduce((a, b) => a + b.points, 0),
    streak: streak < 0 ? played.length : streak,
  }
}
