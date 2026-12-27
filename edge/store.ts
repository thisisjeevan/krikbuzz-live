import { initial, windowFor, type Ball } from '../src/cricket.ts'
import { anchor, pack, unpack, enrich, insertSQL, schemaSQL, type Row } from './codec.ts'
import { award, choices, schema } from '../server/points.ts'
import { fail } from './identity.ts'

export class Log {
  sql: SqlStorage
  constructor(sql: SqlStorage) {
    this.sql = sql
    sql.exec(schemaSQL)
    sql.exec(`
 CREATE TABLE IF NOT EXISTS cycles(id INTEGER PRIMARY KEY,start INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE,email TEXT UNIQUE,hash TEXT,role TEXT DEFAULT 'fan');
 CREATE TABLE IF NOT EXISTS limits(scope TEXT PRIMARY KEY,times TEXT) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS budgets(id INTEGER PRIMARY KEY,n INTEGER);
 CREATE TABLE IF NOT EXISTS inference(day INTEGER,purpose TEXT,calls INTEGER,input INTEGER,output INTEGER,neurons REAL,PRIMARY KEY(day,purpose)) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS messages(id TEXT,name TEXT,message TEXT,ts INTEGER);
 CREATE TABLE IF NOT EXISTS picks(cycle INTEGER,innings INTEGER,ov INTEGER,uid TEXT,bucket TEXT,actual INTEGER,points INTEGER,PRIMARY KEY(cycle,innings,ov,uid)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS personal ON picks(uid,cycle,innings,ov);`)
  }
  // Reserve blocks durably. Eviction discards remaining credit. Count actual scans,
  // including auth and settlement lookups, but keep the match clock independent.
  private day = -1
  private credit = 0
  guardRead() {
    const day = Math.floor(Date.now() / 86400000)
    if (day !== this.day) {
      this.credit = 0
      this.day = day
    }
    if (this.credit > 0) return
    const blocks = 1 + Math.floor(-this.credit / 4096)
    const grant = this.sql
      .exec(
        'INSERT INTO budgets VALUES (?,?) ON CONFLICT(id) DO UPDATE SET n=n+excluded.n WHERE n+excluded.n<=800 RETURNING n',
        day * 10 + 8,
        blocks,
      )
      .toArray()
    if (!grant.length) fail(429, 'Daily read allowance reached.')
    this.credit += blocks * 4096
  }
  rows(sql: string, ...args: (number | string | null)[]): any[] {
    const cursor = this.sql.exec(sql, ...args)
    const rows = cursor.toArray()
    this.credit -= cursor.rowsRead
    return rows
  }
  latest() {
    const seq = this.rows('SELECT seq FROM v1 ORDER BY seq DESC LIMIT 1')[0]?.seq || 0
    const state = seq ? this.read(seq - 1, seq)[0] : undefined
    return { seq: seq as number, state: state?.state ?? initial(), ts: state?.ts ?? 0 }
  }
  read(after: number, head: number, cycle = 0, limit = 500) {
    let end = head
    if (cycle) {
      const [start, next] = this.rows(
        'SELECT start FROM cycles WHERE id BETWEEN ? AND ? ORDER BY id',
        cycle,
        cycle + 1,
      )
      if (!start) return []
      after = Math.max(after, start.start - 1)
      if (next) end = Math.min(end, next.start - 1)
    }
    if (after >= end) return []
    const rows = this.rows(
      'SELECT * FROM v1 WHERE seq BETWEEN ? AND ? ORDER BY seq',
      anchor(after + 1),
      Math.min(end, after + limit),
    ) as Row[]
    return unpack(rows)
      .filter((b) => b.seq > after)
      .map(enrich)
  }
  append(prev: ReturnType<typeof initial>, b: Ball) {
    this.sql.exec(insertSQL, ...pack(prev, b))
    if (b.seq === 1 || b.cycle !== prev.cycle)
      this.sql.exec('INSERT INTO cycles VALUES (?,?)', b.cycle, b.seq)
    if (b.complete) {
      for (const choice of choices)
        this.sql.exec(
          'UPDATE picks SET actual=?,points=? WHERE cycle=? AND innings=? AND ov=? AND bucket=? AND points IS NULL',
          b.state.overRuns,
          award(b.state.overRuns, choice),
          b.cycle,
          b.innings,
          b.over,
          choice,
        )
    }
    if (b.state.done)
      this.sql.exec(
        'UPDATE picks SET points=-1 WHERE cycle=? AND innings=? AND points IS NULL',
        b.cycle,
        b.innings,
      )
  }
  limit(scope: string, n = 5, ms = 10000) {
    const now = Date.now()
    const times: number[] = JSON.parse(
      this.rows('SELECT times FROM limits WHERE scope=?', scope)[0]?.times || '[]',
    ).filter((x: number) => now - x < ms)
    if (times.length >= n) fail(429, 'Too many requests. Try again shortly.')
    this.sql.exec(
      'INSERT INTO limits VALUES (?,?) ON CONFLICT(scope) DO UPDATE SET times=excluded.times',
      scope,
      JSON.stringify([...times, now]),
    )
  }
  predict(uid: string, input: unknown, state: ReturnType<typeof initial>) {
    const p = schema.parse(input)
    const n = windowFor(state)
    if (
      !n ||
      Object.entries(n).some(
        ([k, v]) => p[k as keyof typeof n] !== undefined && p[k as keyof typeof n] !== v,
      )
    )
      return fail(409, 'That prediction window is closed.')
    const added = this.rows(
      'INSERT INTO picks(cycle,innings,ov,uid,bucket) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING bucket',
      n.cycle,
      n.innings,
      n.over,
      uid,
      p.bucket,
    )
    if (!added.length) fail(409, 'You already predicted this over.')
    return { ...n, bucket: p.bucket }
  }
  board(cycle: number) {
    const rows = this.rows(
      'SELECT u.id,u.name,SUM(p.points) points,COUNT(*) played,SUM(p.points=10) hits FROM picks p JOIN users u ON u.id=p.uid WHERE p.cycle=? AND p.points>=0 GROUP BY u.id ORDER BY points DESC,hits DESC,name',
      cycle,
    )
    return { cycle, leaderboard: rows.map((p, i) => ({ ...p, rank: i + 1 })) }
  }
  profile(uid: string) {
    const picks = this.rows(
      'SELECT cycle,innings,ov,bucket,actual,points FROM picks WHERE uid=? ORDER BY cycle DESC,innings DESC,ov DESC LIMIT 100',
      uid,
    )
    const [stats] = this.rows(
      'SELECT COUNT(*) played,COALESCE(SUM(points),0) points,COALESCE(SUM(points=10),0) hits FROM picks WHERE uid=? AND points>=0',
      uid,
    )
    const miss = this.rows(
      'SELECT cycle,innings,ov FROM picks WHERE uid=? AND points BETWEEN 0 AND 9 ORDER BY cycle DESC,innings DESC,ov DESC LIMIT 1',
      uid,
    )[0]
    const streak = miss
      ? this.rows(
          'SELECT COUNT(*) n FROM picks WHERE uid=? AND points=10 AND (cycle,innings,ov)>(?,?,?)',
          uid,
          miss.cycle,
          miss.innings,
          miss.ov,
        )[0].n
      : stats.hits
    return {
      picks,
      points: stats.points,
      played: stats.played,
      streak,
      accuracy: stats.played ? Math.round((100 * stats.hits) / stats.played) : 0,
    }
  }
}
