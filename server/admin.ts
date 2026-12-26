import { query, closeDb } from './db.ts'
import { z } from 'zod'
const email = z.string().email().parse(process.argv[2]).toLowerCase()
const role = z.enum(['fan', 'admin']).parse(process.argv[3])
const rows = await query('UPDATE users SET role=? WHERE email=? RETURNING id', role, email)
console.log(rows.length ? 'Role updated' : 'No account found')
await closeDb()
