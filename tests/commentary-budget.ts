// Offline feasibility study. No account, inference, network, database or production writes.
import assert from 'node:assert/strict'
import { deliver, initial } from '../src/cricket.ts'
import { caps, maxBytes, maxOutput, prompt } from '../edge/budget.ts'

const scheduled = 86400000 / 2400
const deliveries = scheduled + 50
const baseWrites = 87101 - 3 * caps.commentary // replace reservations, usage records and variants
const perCall = ((maxBytes + 256) * 1542 + maxOutput * 10158) / 1e6
const otherAI = (caps.questions + caps.moderation) * perCall
const observed = 19.181959748268127 / 32
const single = {
  calls: deliveries,
  neuronsAtObservedMean: deliveries * observed + otherAI,
  projectedWrites: baseWrites + 3 * deliveries,
}
console.log({ deliveries, baseWrites, perCall, otherAI, single })
assert.ok(single.projectedWrites > 100000 && single.neuronsAtObservedMean > 10000)

// Try a compressed list of facts near the end of the 36-day horizon. One output
// letter per item would select an approved phrasing. No model success is assumed.
let state = initial()
const facts: (string | number)[][] = []
for (let i = 1; i <= deliveries; i++) {
  const b = deliver(state, i)
  state = b.state
  facts.push([35 * deliveries + i, b.batter, b.bowler, b.result])
}
for (const size of [8, 12, 16, 24, 32, Math.ceil(deliveries / caps.commentary)]) {
  let overLimit = 0
  const batches = Math.ceil(deliveries / size)
  for (let i = 0; i < facts.length; i += size) {
    const p = prompt(
      'For each [seq,batter,bowler,result] choose A (bowler first) or B (batter first). Return one JSON string of A/B letters in order.',
      facts.slice(i, i + size),
    )
    if (!p) overLimit++
  }
  const neurons = otherAI + batches * perCall
  const perBallWrites = baseWrites + 2 * batches + deliveries
  const packedWrites = baseWrites + 3 * batches
  const waitSeconds = (size - 1) * 2.4
  console.log({ size, batches, overLimit, neurons, perBallWrites, packedWrites, waitSeconds })
  assert.ok(perBallWrites > 100000)
  assert.ok(overLimit > 0 || batches > caps.commentary || neurons > 10000 || packedWrites > 100000)
}
