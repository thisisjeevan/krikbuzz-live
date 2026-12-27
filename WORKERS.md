# Krikbuzz Live on Workers Free

[Watch the demo](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Health](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/health) · [Today’s room usage](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/usage)

The production profile in wrangler.production.jsonc serves the compiled React and Three.js client on workers.dev with HTTPS, same-origin WSS, SQLite-backed MatchRoom and the Workers AI binding. The separate wrangler.jsonc configuration keeps development on loopback with no inference binding. The original PostgreSQL and Redis profile remains available through Compose. Do not run the Node server and the edge simulator as replicas of one match. Each profile owns its own log and user records.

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

- Static assets come from the Vite dist directory. /api/* and /ws go to one named MatchRoom Durable Object. The outer Worker rejects cross-origin requests. Production enables workers.dev and disables preview URLs. The local profile disables both. GitHub Actions performs tests only.
- A 2,400 ms delivery deadline advances the existing seeded T20 reducer. Its SQL transaction inserts the next sequence, records cycle boundaries and settles pending picks. It schedules the next alarm and awaits storage synchronization before sending the score. With sockets open a single in-memory timer targets the deadline and the persisted alarm is set 150 ms later. Both enter the same concurrency gate. The timer checks the expected sequence and has no authority to advance an already completed slot. With no viewers, only the alarm is renewed. A process restart discards the local timer and the stored alarm remains available. The timestamp guard rejects an early duplicate invocation. A stale health check tries to repair a missing alarm. It does not insert artificial balls to fill downtime.
- Each delivery stores its timestamp, outcome, exact SQLite REAL shot coordinates and integer primary key. Every 32nd row starting at sequence 1 includes the full **pre-delivery** state. Reads seek to that checkpoint and replay at most 31 additional rows. The in-memory head is reconstructed from persisted events. v1 depends on the current reducer, rosters and deterministic fallback text. Preserve these semantics or version the decoder before changing them. No pre-existing PostgreSQL data is automatically migrated.
- Hibernation-compatible WebSockets carry ball, commentary, chat and ranking frames. Replay reads up to 128 deliveries per pass. While behind, socket attachments retain the cursor and each subsequent alarm sends another ordered batch. A live marker follows catch-up. This bounds per-pass work, but very old cursors can take time and consume read quota. New viewers bootstrap just the current cycle. An open edge chat does not poll every 12 seconds. Profiles refresh on actual settlement, cycle changes and reconnects.
- Signup always creates a fan. The edge profile uses independent password and token secrets, Web Crypto HMAC, per-user salts and six domain-separated PBKDF2 stages. This verifier is specific to this profile. JWTs are HS256 with a 24-hour lifetime. Authorization rechecks the role in SQLite. No public promotion route exists. The integration test bundles an isolated fixture subclass that is never imported by the Worker.
- The same constrained analyst and moderation rules serve both profiles. Production uses Granite. Local development has no remote AI binding. It computes answers locally, labels engine commentary, generates three recap facts and accepts only the conservative safe vocabulary when the provider is absent. Tests use controlled model replies. Wicket subscriptions remain a Node-only feature. The browser notification test uses a synthetic push event.

## Free plan and operating budget

On 27 December 2026 the account subscriptions API showed no subscriptions. Cloudflare grants [Workers Free by default](https://developers.cloudflare.com/workers/platform/pricing/). Before deployment there were no Workers, Pages projects or Durable Object namespaces. Account GraphQL returned no current UTC day Worker, Durable Object or inference activity before preflight. After the eight REST inference checks it showed 984 input tokens, 92 output tokens and 2.45156 neurons. The model catalog listed Granite 4.0 H Micro. The old Llama 3.2 3B model was unavailable. No paid gateway, automatic upgrade, credit package, card or custom domain is required.

### One-room daily planning scenario

These are estimates for a full UTC day. Cloudflare applies the quotas across the account. The scenario includes 1,000 sessions, each with six dynamic reads, a WebSocket upgrade and one reconnect. Add 3,050 POST requests via the HTTP API at its configured operation caps. Static assets bypass the Worker. Requests rejected by the app still count.

|Dimension|Free allowance|Scenario and margin|
|---|---:|---|
|Worker requests|100,000/day|11,050 including both upgrades per session. 88,950 left.|
|Durable Object requests|100,000/day|11,050 forwarded + up to 36,000 regular alarms + 1,000 retries + a conservative allowance for 2,000 socket lifecycle events = 50,050. Incoming application messages add one request per 20. The stream is read-only. Outgoing frames are free.|
|Active duration|13,000 GB-s/day|One room at 0.128 GB for 86,400 seconds gives 11,059.2 GB-s, leaving 1,940.8 even without hibernation. Concurrent viewers share that room.|
|CPU|10 ms per Free Worker invocation|The router checks origins and forwards traffic. At the limit, 11,050 invocations represent 110.5 CPU seconds. The Durable Object has a separate documented 30-second default per invocation.|
|SQLite writes|100,000 rows/day|87,101 planned including retry and index allowances. 12,899 left.|
|SQLite reads|5,000,000 rows/day|About 1,289,000 modeled. A separate application guard throttles expensive reads around 3,276,800 scanned rows.|
|SQLite storage|1 GB per object, 5 GB total|1,296,000 nominal balls over 36 days add about 105.3 MiB. A further 200 MiB allowance covers accounts, indexes, messages, prediction history, AI text and page overhead.|
|Workers AI|10,000 neurons/day|1,000 reserved attempts at 1,280 input and 80 output tokens each project to 2,786.4 neurons. 7,213.6 left before other account activity.|

The first 36,050 deliveries of the seeded reducer produced 151 cycle starts, 301 innings endings, 5,901 over or innings completions and a longest cycle of 252 balls. Later days vary. The storage allowance assumes at most 14,400 signups, 36,000 messages, 36,000 picks and 14,400 saved commentary variants in 36 days. At an illustrative 2 KiB each these consume about 197 MiB. The test database measurement only covers the compact delivery log and cycles.

|Writes including indexes and counters|Rows/day|
|---|---:|
|36,000 scheduled and 50 forced balls, each with one insert and one setAlarm|72,100|
|Cycle starts and 1,000 spare alarm repairs|1,151|
|400 auth attempts with counter, rate record, user row and three indexes|2,400|
|600 questions with counter and rate record|1,200|
|1,000 predictions with counter, row, personal index and settlement|4,000|
|1,000 chat attempts with counter, rate record and accepted message|3,000|
|Admin counter for 50 advances|50|
|1,000 AI reservations and 1,000 usage updates plus 400 saved variants|2,400|
|Read budget reservations, up to 800 blocks|800|

The read estimate includes 285k rows for cycle opens with checkpoints and bounds, 50k for reconnects, 171k for questions, 60k for chat history, 300k for 1,000 profile visits scanning 300 rows each, 100k for 1,000 leaderboard visits, 100k for automatic rankings, 100k for pick settlements, 40k for authorization and limits, 50k for counters and monitoring and 33k for 1,000 room reconstructions. Query plans and the age of each account affect scans. Profiles aggregate history. Cursor scans consume blocks of 4,096 rows reserved in SQLite. Eviction discards unused credit. A final in-flight query can exceed the block. Internal alarm work, direct SQL mutations, rejected requests and traffic outside the app prevent a hard account-wide ceiling. Heavy use can return 429 or interrupt replay. Keep a single room and recheck the dashboard before adding workloads.

AI calls debit the durable counter before inference. The first delivery, innings endings and selected sixes are eligible. Daily caps are 400 commentary, 280 classifier and 320 moderation attempts. The prompt limit is 1,024 UTF-8 bytes plus template overhead. Granite is priced at 1,542 and 10,158 neurons per million input and output tokens respectively. The 1,280-token input assumption is a planning margin. The provider has 4.5 seconds to answer before the application uses deterministic facts or conservative moderation. Late responses still count. Check /api/usage for today's application totals and database bytes. The neuron field uses response usage when supplied and otherwise estimates from token counts. Reservations 0–2 track the three AI purposes, 3–7 track authentication, questions, picks, admin and chat, and 8 tracks read blocks. Compare against account analytics, which include independent test calls and can lag.

[Durable Object pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Storage and runtime limits](https://developers.cloudflare.com/durable-objects/platform/limits/) · [Alarm semantics](https://developers.cloudflare.com/durable-objects/api/alarms/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Granite model](https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/)

## Commentary coverage study

**Decision on 27 December 2026 — retain the deployed policy.** Production publishes the ball before starting commentary. The engine can describe every ball. A successful model response must match an allowed factual line to carry the AI label. A provider deadline, refusal, unavailable quota or invalid response leaves the deterministic line available.

Run `node tests/commentary-budget.ts` with Node 24. This offline calculation generates 36,050 deliveries including the allowance for 50 admin advances. It tests prompt lengths with long sequence IDs and does not send inference requests. The post-logout room counter showed 19.182 neurons over 32 commentary calls. Extrapolating that small, selected sample to all deliveries and reserving 1,671.84 neurons for questions and moderation gives about 23,282 neurons/day. With a reservation, usage write and accepted variant per delivery, the same workload projects to 194,051 writes/day.

[Cloudflare's asynchronous Batch API](https://developers.cloudflare.com/workers-ai/features/batch-api/) queues requests for polling. That alone gives no guaranteed live deadline or reduction in token volume. The study therefore also models combining several facts into **one** prompt with one style choice per ball. That is substantially less work than writing individual lines. It assumes 2.7864 neurons per prompt under the existing input and output planning limits. The write baseline removes the 1,200 existing commentary-related writes from the 87,101-row scenario. Each replacement batch adds a reservation and usage update. The packed design would save all its choices in a third row.

|Balls per prompt|Calls per day|Projected neurons including other features|Writes with per-ball updates|Writes with packed results|First ball waits before inference|
|---|---:|---:|---:|---:|---:|
|8|4,507|14,230|130,965|99,422|16.8 s|
|12|3,005|10,045|127,961|94,916|26.4 s|
|16|2,254|7,952|126,459|92,663|36 s|
|24|1,503|5,860|124,957|90,410|55.2 s|
|32|1,127|4,812|124,205|89,282|74.4 s|
|91|397|2,778|122,745|87,092|216 s|

Full prompts of 24, 32 and 91 balls exceeded the current 1,024-byte input cap in this test. Only 91 met the 400-call cap. The 16-ball case fits the account estimates only with a new packed format and a higher application cap. Its first delivery waits 36 seconds at normal cadence, before queueing or generation. No live batch model support, output validity, retry cost, restart recovery or replay compatibility was established. The estimates exclude extra polling, retries and recovery writes. No new binding, queue, storage format or production behavior was enabled.

## Production operations

The live script is krikbuzz-live, the SQLite class is MatchRoom and the room name is demo. Keep both names and the v1 migration stable across releases. Cloudflare restarts the object on demand or for a pending alarm. There is no required browser session or paid scheduler. The public hostname has no configured end date. The target through 31 January 2027 is best effort. The [workers.dev guidance](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) describes this as hobby hosting. Quotas, late alarms, outages and changes to the Free offering or AI catalog can affect availability.

For an authorized update, check account subscriptions, UTC usage and storage, then run the build, edge checks and a dry run with the production config. Use the existing secret bindings. Do not regenerate the signing key or pepper on a routine deploy. The first release supplied independent random secrets using Wrangler's secrets-file option from a transient ignored file. Disk debug logs should stay disabled for credential operations. Never put a secret in a Vite variable, argument, wrangler file or test report.

```powershell
$env:WRANGLER_WRITE_LOGS='false'
npm run build
npm run edge:check
npm run edge:test
npm run edge:load
npx wrangler deploy -c wrangler.production.jsonc --dry-run
```

The release session is signed out. An authorized future release requires a fresh login and a Free-plan check. The update command after approval is the last command without the dry-run flag. A push only runs CI. For a failed rollout, redeploy the last compatible code with the same namespace and secrets. Check /api/health for increasing seq and compare /api/usage with account analytics. The latter may be delayed. Do not start a duplicate simulator. Worker error logs omit request details. No external uptime or alert service is configured.

To reproduce browser and WSS checks against the public release, set EDGE_TEST=1 and EDGE_URL to the HTTPS origin for npm run e2e. Set BASE to the same origin and BALLS=25 for npm run load. The separate node tests/production.ts probe uses EDGE_URL and writes a persistent fan, pick and chat message. Reserve quota and use it only with explicit permission.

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

The probe waits for 50 ready sockets, measures a common sequence window, disconnects all clients and waits until at least two more deliveries have been committed. Only replay frames received before the live marker count as recovered. The probe checks missing and duplicate events, delivery latency, and inter-delivery gaps including the disconnected interval. For loopback use the same host clock. For production HTTPS the probe calibrates against the room clock before and after each run and includes uncertainty in its pass criterion.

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

The local suite also includes desktop, tablet, mobile, offline reload and synthetic push-handler tests on both profiles. The original tests above were local. See [production measurements](PERFORMANCE.md) for separate public results.
