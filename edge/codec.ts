import { deliver, initial, line, type Ball, type Item, type State } from '../src/cricket.ts'
import { highlights } from '../server/analyst.ts'

// v1. INTEGER PRIMARY KEY aliases rowid. Checkpoints are inline, never indexed.
// Keep the scoring semantics stable. A future ruleset must add a new decoder.
export const span = 32
export const anchor = (seq: number) => seq - ((seq - 1) % span)
export const schemaSQL =
  'CREATE TABLE IF NOT EXISTS v1(seq INTEGER PRIMARY KEY,ts INTEGER NOT NULL,result TEXT NOT NULL,angle REAL NOT NULL,distance REAL NOT NULL,checkpoint TEXT,ai TEXT)'
export const insertSQL = 'INSERT INTO v1 VALUES (?,?,?,?,?,?,NULL)'
export type Row = {
  seq: number
  ts: number
  result: Item
  angle: number
  distance: number
  checkpoint: string | null
  ai: string | null
}
export function pack(prev: State, b: Ball): [number, number, string, number, number, string | null] {
  return [
    b.seq,
    b.ts,
    b.result,
    b.shot.angle,
    b.shot.distance,
    b.seq === anchor(b.seq) ? JSON.stringify(prev) : null,
  ]
}
export function unpack(rows: Row[]): Ball[] {
  if (!rows.length) return []
  if (!rows[0].checkpoint) throw Error('Missing scoring checkpoint')
  let state: State = initial(),
    seq = rows[0].seq
  return rows.map((row) => {
    if (row.seq !== seq++) throw Error('Discontinuous score log')
    if (row.checkpoint) state = JSON.parse(row.checkpoint)
    const b: Ball = deliver(state, row.seq, row.result)
    b.ts = row.ts
    b.shot = { angle: row.angle, distance: row.distance }
    if (row.ai) Object.assign(b, JSON.parse(row.ai))
    state = b.state
    return b
  })
}
export function enrich(b: Ball): Ball {
  if (b.commentary) return b
  return {
    ...b,
    source: 'Match engine',
    commentary: line(b),
    ...(b.state.done ? { recap: highlights(b.state) } : {}),
  }
}
