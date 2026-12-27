import { SignJWT, jwtVerify, base64url } from 'jose'
import { z } from 'zod'
export function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status })
}
export const creds = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
})
export const displayName = z
  .string()
  .trim()
  .regex(/^[\w -]{2,24}$/)
const enc = new TextEncoder()
function key(secret: string | undefined) {
  if (!secret || secret.length < 32) return fail(503, 'Authentication is not configured.')
  return enc.encode(secret)
}
export async function issue(id: string, secret?: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(id)
    .setIssuer('krikbuzz-edge')
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(key(secret))
}
export async function subject(r: Request, secret?: string) {
  const k = key(secret)
  try {
    const token = r.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1] || ''
    const { payload } = await jwtVerify(token, k, {
      algorithms: ['HS256'],
      issuer: 'krikbuzz-edge',
      requiredClaims: ['exp', 'sub'],
    })
    return payload.sub!
  } catch {
    return fail(401, 'Sign in to participate.')
  }
}
// Separate password pepper and JWT keys. Web Crypto bounds each PBKDF2 call to 100k iterations.
// Chain six domain-separated stages and compare with HMAC.verify.
async function derive(password: string, salt: string, pepper?: string) {
  const h = await crypto.subtle.importKey('raw', key(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  let material = await crypto.subtle.sign('HMAC', h, enc.encode(password))
  for (let i = 0; i < 6; i++) {
    // Let pending alarms and spectator reads run between CPU-heavy stages.
    await scheduler.wait(1)
    const k = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveBits'])
    material = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt + ':' + i), iterations: 100000 },
      k,
      256,
    )
  }
  return crypto.subtle.importKey('raw', material, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
}
const label = enc.encode('krikbuzz:password:v1')
export async function hash(password: string, pepper?: string) {
  const salt = crypto.randomUUID()
  const k = await derive(password, salt, pepper)
  return salt + '.' + base64url.encode(new Uint8Array(await crypto.subtle.sign('HMAC', k, label)))
}
export async function check(password: string, stored: string | undefined, pepper?: string) {
  const [salt, digest] = (stored || crypto.randomUUID() + '.').split('.')
  const k = await derive(password, salt, pepper)
  return crypto.subtle.verify('HMAC', k, base64url.decode(digest), label)
}
