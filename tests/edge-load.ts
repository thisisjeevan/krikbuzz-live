import { build } from 'esbuild'
import { Miniflare } from 'miniflare'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'

// Exercise the unmodified Worker, including routing, socket upgrades and real alarms.
// No test subclass, fake timers, remote AI, Wrangler inspector or asset watcher.
const bundle = await build({
  entryPoints: ['edge/worker.ts'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'esm',
  external: ['cloudflare:workers'],
})
mkdirSync('.local', { recursive: true })
const persist = mkdtempSync(resolve('.local', 'edge-load-'))
const mf = new Miniflare({
  workers: [
    {
      config: {
        name: 'probe',
        compatibilityDate: '2026-06-01',
        manifest: {
          mainModule: 'index.js',
          modulesRoot: process.cwd(),
          modules: { 'index.js': { type: 'esm', contents: bundle.outputFiles[0].text } },
        },
        env: {
          MATCH: { type: 'durable-object', worker: 'probe', exportName: 'MatchRoom' },
          JWT_SECRET: { type: 'text', value: randomBytes(32).toString('hex') },
          PASSWORD_PEPPER: { type: 'text', value: randomBytes(32).toString('hex') },
        },
        exports: { MatchRoom: { type: 'durable-object', storage: 'sqlite' } },
      },
    },
  ],
  cf: false,
  telemetry: { enabled: false },
  resourcePersistencePath: persist,
  host: '127.0.0.1',
  port: 0,
})
try {
  const url = await mf.ready
  const code = await new Promise<number>((ok, fail) => {
    const probe = spawn(process.execPath, ['tests/load.ts'], {
      env: { ...process.env, BASE: url.origin, BALLS: process.env.BALLS || '25' },
      stdio: 'inherit',
      windowsHide: true,
    })
    probe.once('error', fail)
    probe.once('exit', (v) => ok(v ?? 1))
  })
  process.exitCode = code
} finally {
  await mf.dispose()
}
