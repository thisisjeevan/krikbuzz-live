import 'dotenv/config'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import pg from 'pg'
pg.types.setTypeParser(20, Number)
const pool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : null
const local = pool ? null : new DatabaseSync(process.env.SQLITE_PATH || 'demo.sqlite')
local?.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON')
export type Query = (sql: string, ...args: (number | string | null)[]) => Promise<any[]>
export const lock = pool ? ' FOR UPDATE' : ''
pool?.on('error', () => console.warn('Idle database connection lost'))
let tail = Promise.resolve()
export async function txn<T>(fn: (q: Query) => Promise<T>): Promise<T> {
  const client = await pool?.connect()
  const run: Query = async (sql, ...args) => {
    if (client) {
      let i = 0
      return (
        await client.query(
          sql.replaceAll('?', () => '$' + ++i),
          args,
        )
      ).rows
    }
    return local!.prepare(sql).all(...args)
  }
  // Keep SQLite reads and writes outside other callers' transactions.
  let release = () => {}
  if (local) {
    const prev = tail
    tail = new Promise<void>((resolve) => (release = resolve))
    await prev
  }
  try {
    await run(local ? 'BEGIN IMMEDIATE' : 'BEGIN')
    const answer = await fn(run)
    await run('COMMIT')
    return answer
  } catch (e) {
    await run('ROLLBACK')
    throw e
  } finally {
    client?.release()
    release()
  }
}
export const query: Query = (sql, ...args) => txn((q) => q(sql, ...args))
export async function migrate() {
  const sql = readFileSync(new URL('./001.sql', import.meta.url), 'utf8')
  await txn(async (q) => {
    if (pool) await q('SELECT pg_advisory_xact_lock(934102)')
    for (const stmt of sql.split(';')) if (stmt.trim()) await q(stmt)
  })
}
export async function closeDb() {
  local?.close()
  await pool?.end()
}
