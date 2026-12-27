// Local adapter smoke test. Never reads production credentials or contacts a provider.
process.env.GROQ_API_KEY = 'fixture'
process.env.DATABASE_URL = ''
process.env.SQLITE_PATH = ':memory:'
globalThis.fetch = async (_url, init) => {
  const messages = JSON.parse(String(init?.body)).messages
  const data = JSON.parse(messages[1].content)
  let reply
  if (data.facts) reply = { line: data.prefixes[0] + data.outcome, order: [0, 1, 2] }
  else if (data.question) reply = { intent: 'top' }
  else reply = { safe: true }
  return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] })
}
await import('./provider.ts')
export {}
