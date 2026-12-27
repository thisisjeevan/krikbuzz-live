import { bucket } from '../src/cricket.ts'
import { z } from 'zod'
export const choices = ['0-5', '6-10', '11+'] as const
export const schema = z.object({
  bucket: z.enum(choices),
  cycle: z.number().int().optional(),
  innings: z.number().int().optional(),
  over: z.number().int().min(1).max(20).optional(),
})
export function award(runs: number, pick: string) {
  return [10, 3, 0][
    Math.abs(choices.indexOf(bucket(runs)) - choices.indexOf(pick as (typeof choices)[number]))
  ]
}
