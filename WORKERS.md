# Local Workers Free evaluation

This is a separate deployment profile for the same React and Three.js client. It is local only. There is no Cloudflare account connected, public route, preview deployment, provider key, paid plan, or remote AI binding in this configuration. The original PostgreSQL and Redis profile remains available through Compose. Do not run the Node server and the edge simulator as replicas of one match. Each profile owns its own log and user records.

## Start a local match

Use Node 24 and npm. In the repository root, install the locked dependencies with `npm ci`. If .dev.vars is missing, create fresh local authentication secrets with the following command. It refuses to overwrite an existing file and prints no secrets.

```sh
node -e "const fs=require('node:fs'),crypto=require('node:crypto');fs.writeFileSync('.dev.vars',['JWT_SECRET','PASSWORD_PEPPER'].map(k=>k+'='+crypto.randomBytes(32).toString('hex')).join('\n'),{flag:'wx',mode:384})"
```

```sh
npm run build
npm run edge:check
npm run edge:dev
```

Open [the local Worker](http://127.0.0.1:8787). Visit /api/health or load the match once to schedule the first alarm. Leave the emulator running. The local development server listens only on loopback. Wrangler stores data under .wrangler. Both that directory and .dev.vars are excluded from Git and container builds. Keep the same secret pair across restarts. Losing the password pepper invalidates existing password verifiers.

## Design

- Static assets come from the Vite dist directory. /api/* and /ws go to one named MatchRoom Durable Object. The outer Worker rejects cross-origin requests. Workers.dev and preview URLs are disabled. There is no deployment automation for the edge profile.
- A 2,400 ms delivery deadline advances the existing seeded T20 reducer. Its SQL transaction inserts the next sequence, records cycle boundaries and settles pending picks. It schedules the next alarm and awaits storage synchronization before sending the score. With sockets open a single in-memory timer targets the deadline and the persisted alarm is set 150 ms later. Both enter the same concurrency gate. The timer checks the expected sequence and has no authority to advance an already completed slot. With no viewers, only the alarm is renewed. A process restart discards the local timer and the stored alarm remains available. The timestamp guard rejects an early duplicate invocation. A stale health check tries to repair a missing alarm. It does not insert artificial balls to fill downtime.
- Each delivery stores its timestamp, outcome, exact SQLite REAL shot coordinates and integer primary key. Every 32nd row starting at sequence 1 includes the full **pre-delivery** state. Reads seek to that checkpoint and replay at most 31 additional rows. The in-memory head is reconstructed from persisted events. v1 depends on the current reducer, rosters and deterministic fallback text. Preserve these semantics or version the decoder before changing them. No pre-existing PostgreSQL data is automatically migrated.
- Hibernation-compatible WebSockets carry ball, commentary, chat and ranking frames. Replay reads up to 128 deliveries per pass. While behind, socket attachments retain the cursor and each subsequent alarm sends another ordered batch. A live marker follows catch-up. This bounds per-pass work, but very old cursors can take time and consume read quota. New viewers bootstrap just the current cycle. An open edge chat does not poll every 12 seconds. Profiles refresh on actual settlement, cycle changes and reconnects.
- Signup always creates a fan. The edge profile uses independent local password and token secrets, Web Crypto HMAC, per-user salts and six domain-separated PBKDF2 stages. This verifier is specific to this profile. JWTs are HS256 with a 24-hour lifetime. Authorization rechecks the role in SQLite. No public promotion route exists. The integration test bundles an isolated fixture subclass that is never imported by the Worker.
- The same constrained analyst and moderation rules serve both profiles. The Worker has no remote AI binding by default. It computes answers locally, labels engine commentary, generates three recap facts and accepts only the conservative safe vocabulary when the provider is absent. Tests use controlled model replies. Wicket subscriptions remain a Node-only feature. The browser notification test uses a synthetic push event.

## Resource projections

Cloudflare's published limits are shared by the account. They are **not** a reading of a particular account. The production decision remains blocked. An authenticated Free-plan review would need to check other Workers, Durable Objects, AI consumption, account usage resets and headroom before enabling any route. No credit card or billing setup is part of this local workflow.

|Dimension|Published Free allowance|Projected use for one match|
|---|---|---|
|Worker requests|100,000/day|Dynamic HTTP requests and WebSocket upgrades. Static assets are served separately. Traffic dependent.|
|Durable Object requests|100,000/day|Up to about 36,000 normal alarm invocations at nominal cadence, plus dynamic requests and incoming WS traffic. Outgoing frames are not charged as requests.|
|Duration|13,000 GB-s/day|11,059.2 GB-s if continuously active for 24 hours at the documented 0.128 GB allocation. Approximately 15% spare before other usage.|
|SQLite writes|100,000 rows/day|36,000 event inserts and 36,000 alarm writes, plus cycle markers, counters, user activity, secondary indexes, retries and settlements.|
|SQLite reads|5 million rows/day|Traffic dependent. 1,000 cold opens at 250 deliveries plus at most 31 preceding rows each would read around 281,000 event rows. Replays and analytics add to this.|
|SQLite storage|5 GB/account|36 days at 2.4 seconds gives 1,296,000 rows. Estimated delivery storage is about 107 MiB, before other tables and operating overhead.|
|Workers AI|10,000 neurons/day|Zero remote usage locally. If enabled later, at most 760 calls per UTC day for this single room.|

A typical scenario with 1,000 sessions each making six dynamic requests, a WebSocket connection and one reconnect would add 8,000 requests to the 36,000 alarms. This is a planning example, not a forecast or a hard account cap. Request spikes, large historical replay ranges and competing account traffic can exhaust Free quotas. The room does not control unrelated projects.

The room reserves daily slots before writes. Caps cover 400 authentication attempts, 600 questions, 1,000 prediction attempts, 1,000 chat attempts and 50 admin advances. Excess attempts receive HTTP 429. A conservative planning allocation for those operations is about 15,000 extra writes per day including quota counters, limits, indexes, AI reservations, derived results and cycle markers. These are estimates. No provider billing counters were read.

If a binding is configured separately, AI slots are charged before a call, including malformed or failed calls. They persist through restart and reset on UTC day boundaries. The maximum daily calls are 160 commentary, 280 intent and 320 moderation. Only selected sixes and innings endings are eligible for model wording. The prompt is limited to 1,024 UTF-8 bytes and output to 80 tokens. At the published Llama 3.2 3B rate, assuming 1,280 input tokens with template overhead and 80 output tokens, 760 calls project to about 6,352 neurons. This is a token estimate, not a measured quota. The model is never asked to calculate cricket statistics. No paid fallback is configured.

[Durable Object pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Storage and runtime limits](https://developers.cloudflare.com/durable-objects/platform/limits/) · [Alarm semantics](https://developers.cloudflare.com/durable-objects/api/alarms/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Verification commands

Run `npm test` and `npm run edge:test` for unit and isolated workerd integration tests. The latter creates a disposable directory under .local and restarts Miniflare on the same disk. It checks role enforcement, rate windows, settlement, AI fixtures, duplicate alarms, history reconstruction, ordered socket replay and an additional 10,000-row SQLite growth sample.

For an isolated 50-socket test, `npm run edge:load` starts and stops the unmodified Worker in a fresh Miniflare process with a real disk database, no dev proxy, 25 live deliveries and automatic reconnects. Run this separately from CPU-intensive builds.

For browser and load tests use a disposable local emulator. They create test accounts, messages and picks. Build the assets first and start the Worker. In a separate PowerShell window run the following.

```powershell
$env:EDGE_TEST='1'
npm.cmd run e2e
$env:BASE='http://127.0.0.1:8787'
$env:BALLS='25'
npm.cmd run load
```

The probe waits for 50 ready sockets, measures a common sequence window, disconnects all clients and waits until at least two more deliveries have been committed. Only replay frames received before the live marker count as recovered. The probe checks missing and duplicate events, delivery latency, and inter-delivery gaps including the disconnected interval. Run on the same machine or with synchronized clocks.

## Measured local results, 26–27 December 2026

All times are local measurements from the same Windows host. The probe uses server timestamps at delivery creation through client JSON parsing. Display rendering, Internet latency, provider billing and Cloudflare scheduling in production are outside this measurement.

|Run|Clients|Live samples|p50 / p95 / maximum ms|Gaps / duplicates|Recovered|Longest interval ms|
|---|---:|---:|---:|---:|---:|---:|
|Node, two Docker instances with PostgreSQL and Redis|50|500|23 / 71 / 96|0 / 0|100|2,580|
|Worker, isolated workerd, initial 2.7-second target|50|1,250|34 / 138 / 332|0 / 0|100|3,103|
|Worker, 2.4-second target with alarm alone|50|1,250|32 / 82 / 204|0 / 0|100|3,085|
|Worker, 2.4-second target with local timer and durable alarm|50|1,250|7 / 42 / 45|0 / 0|100|2,418|

The earlier alarm-only runs failed the cadence assertion at sequence 27, immediately after all 50 sockets disconnected. An earlier Wrangler development run also recorded a 1,056 ms maximum and a fixed delay only caught one missed ball per client. The probe now waits for a confirmed cursor and distinguishes actual replay from newly arriving deliveries. After the timer change the full isolated run passed all assertions. A separate mixed authentication and idle integration run measured 2,619 ms maximum. Restart tests verified continued sequence progression, exact saved history, surviving login, predictions, persisted chat and exhausted AI quotas. The replay fixture delivered a 290-plus-ball backlog while new alarms fired. CPU saturation, maintenance and restarts can still delay an alarm. Cloudflare specifies at-least-once execution at or after the scheduled time. There is no hard three-second guarantee.

The standalone SQLite round trip compared 10,000 full event objects using deep equality against fresh decoding, including fractional coordinates. The database occupied 864,256 bytes (85.46 MiB projected over 36 days at three seconds, 106.82 MiB at 2.4 seconds). A second 10,000-insert measurement in the workerd SQLite database added 851,968 bytes, projecting to 105.3 MiB at 2.4 seconds. The first figure includes initial database pages and the second measures marginal growth.

The local suite also includes desktop, tablet, mobile, offline reload and synthetic push-handler tests on both profiles. No live model call, public HTTPS or WSS endpoint, account-level usage check, or public load test was performed during this local-only evaluation. These are prerequisites for any later release.
