import assert from 'node:assert/strict'
process.env.SQLITE_PATH = ':memory:'
process.env.DATABASE_URL ??= ''
if (!process.env.GROQ_API_KEY || process.env.DATABASE_URL)
  throw Error('Use a disposable SQLite database and set GROQ_API_KEY')
const { migrate, closeDb } = await import('../server/db.ts')
const { tick } = await import('../server/core.ts')
const { annotate, moderate, ask } = await import('../server/intelligence.ts')
await migrate()
const b = (await tick(true))!
const a = await annotate(b)
const q = await ask('Who is the top scorer?')
console.log(a, q)
await moderate('A confident start for the opening pair')
assert.equal(a.source, 'AI commentary')
assert.ok('source' in q && q.source?.startsWith('AI'))
await closeDb()
