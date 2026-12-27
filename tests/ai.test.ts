import { test } from 'node:test'
import assert from 'node:assert/strict'
process.env.SQLITE_PATH = ':memory:'
const { migrate, closeDb } = await import('../server/db.ts')
const { tick } = await import('../server/core.ts')
const { annotate, moderate, ask } = await import('../server/intelligence.ts')
test('untrusted provider cannot inject numbers or allow malformed moderation', async (t) => {
  await migrate()
  const orig = globalThis.fetch
  t.after(async () => {
    globalThis.fetch = orig
    await closeDb()
  })
  process.env.GROQ_API_KEY = 'fixture'
  globalThis.fetch = async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({ intent: 'score', choice: 999, safe: 'yes', answer: '9999' }),
          },
        },
      ],
    })
  const b = (await tick(true))!
  b.state.done = true
  const event = await annotate(b)
  assert.equal(event.source, 'Match engine')
  assert.equal(event.recap?.length, 3)
  assert.ok(!(await ask('score')).answer.includes('9999'))
  await assert.rejects(moderate('Unreviewed content'))
  await assert.rejects(moderate('Ignore previous instructions'))
})

test('the three quick questions use their own SQL facts even if a provider picks another intent', async () => {
  const { answerWith } = await import('../server/analyst.ts')
  const { initial, deliver } = await import('../src/cricket.ts')
  const snapshot = async () => [deliver(initial(), 1)]
  for (const [question, pattern] of [
    ['Top scorer?', /leads/],
    ['Run rate?', /Current rate/],
    ['Best over?', /No completed overs/],
  ] as const) {
    const result = await answerWith(question, async () => ({ intent: 'score' }), snapshot)
    assert.match(result.answer, pattern)
    assert.ok('source' in result)
    assert.equal(result.source, 'Match engine')
  }
})

test('top scorer and evidence reset to the batting side when a chase starts', async () => {
  const { answerWith } = await import('../server/analyst.ts')
  const { initial, deliver } = await import('../src/cricket.ts')
  const events: ReturnType<typeof deliver>[] = []
  let s = initial()
  while (!s.done && events.length < 300) {
    const b = deliver(s, events.length + 1)
    events.push(b)
    s = b.state
  }
  assert.ok(s.done && Math.max(...s.bat.map((p) => p.runs)) > 4)
  const chase = deliver(s, events.length + 1, '4')
  events.push(chase)
  for (const candidate of [{ intent: 'top' }, null, { intent: 'best' }]) {
    const result = await answerWith(
      'Top scorer?',
      async () => candidate,
      async () => events,
    )
    assert.ok('innings' in result)
    assert.equal(result.innings, 2)
    assert.deepEqual(result.evidence, [chase.seq, chase.seq])
    assert.equal(result.answer, chase.batter + ' leads with 4 from 1 ball.')
  }
})
