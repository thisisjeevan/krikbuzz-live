import { randomBytes, randomUUID, argon2, timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import type { Express, Request } from 'express'
import { query } from './db.ts'
import { fail, limit } from './core.ts'
const secret = process.env.JWT_SECRET || randomBytes(48).toString('hex')
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || secret.length < 32))
  throw Error('Configure JWT_SECRET (at least 32 random characters)')
function hash(message: string, nonce = randomBytes(16).toString('hex')) {
  return new Promise<string>((resolve, reject) =>
    argon2(
      'argon2id',
      { message, nonce, parallelism: 1, tagLength: 32, memory: 19456, passes: 2 },
      (err, key) => (err ? reject(err) : resolve(nonce + '.' + key.toString('hex'))),
    ),
  )
}
export async function user(req: Request) {
  let id
  try {
    id = (
      jwt.verify(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || '', secret, {
        algorithms: ['HS256'],
      }) as jwt.JwtPayload
    ).sub
  } catch {
    fail(401, 'Sign in to participate.')
  }
  const [u] = await query('SELECT id,name,role FROM users WHERE id=?', id!)
  return u || fail(401, 'Sign in again.')
}
const creds = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
})
export function auth(app: Express) {
  for (const action of ['signup', 'login'])
    app.post('/api/auth/' + action, async (req, res) => {
      await limit('auth:' + req.ip, 20, 60000)
      const { email, password } = creds.parse(req.body)
      if (action === 'signup') {
        const name = z
          .string()
          .trim()
          .regex(/^[\w -]{2,24}$/)
          .parse(req.body.name ?? req.body.username)
        const inserted = await query(
          "INSERT INTO users VALUES (?,?,?,?,'fan') ON CONFLICT DO NOTHING RETURNING id",
          randomUUID(),
          email,
          name,
          await hash(password),
        )
        if (!inserted.length) fail(409, 'Email or display name already in use.')
      }
      const [u] = await query('SELECT * FROM users WHERE email=?', email)
      if (action === 'login') {
        const h = await hash(password, u?.hash.split('.')[0])
        if (!u || !timingSafeEqual(Buffer.from(h), Buffer.from(u.hash)))
          fail(401, 'Incorrect email or password.')
      }
      res
        .status(action === 'signup' ? 201 : 200)
        .json({
          token: jwt.sign({ sub: u.id }, secret, { expiresIn: '24h' }),
          user: { id: u.id, name: u.name, role: u.role },
        })
    })
}
