# Krikbuzz Live

**An immersive 3D cricket match centre, powered by an edge-native real-time event engine and grounded AI.**

[**Watch the live match**](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Technical walkthrough](WALKTHROUGH.md) · [Architecture](ARCHITECTURE.md) · [Performance evidence](PERFORMANCE.md)

Krikbuzz Live brings a continuously running simulated T20 match to the browser. Watch Coastal Wolves and Metro Falcons at Meridian Oval, explore the interactive 3D stadium, replay deliveries, predict the next over and ask questions about the match. No account is required to watch.

The live deployment runs on Cloudflare Workers Free, using a SQLite-backed Durable Object, hibernation-compatible WebSockets and Workers AI. **The scoreboard is updated independently of rendering and AI inference.**

![Krikbuzz Live — production desktop stadium, live score and commentary](docs/live-1440.png)

[Desktop](docs/live-1440.png) · [Tablet](docs/live-820.png) · [Mobile](docs/live-390.png)

## Engineering highlights

These are **measured results**, not theoretical scalability claims. The production observations and independent load-test methodology are documented in [PERFORMANCE.md](PERFORMANCE.md).

| Measurement | Verified result |
|---|---:|
| Concurrent production WebSocket clients | 50 |
| Live events received in the independent Ubuntu run | 1,250 |
| Median / p95 / maximum delivery latency | 111.5 / 125.5 / 284.5 ms |
| Missing or duplicate events in that run | 0 |
| Missed deliveries recovered after reconnect | 100 |
| Consecutive production deliveries observed | 2,883 across 13 cycles |
| Average / maximum delivery interval in that window | 2.401 / 2.447 s |
| Deployment expenditure at release | ₹0 |

The independent Ubuntu run met the one-second delivery target; two calibrated Windows runs recorded six outliers across 2,500 additional samples. These observations do not guarantee universal sub-second latency or future alarm timing. [Independent CI load-test evidence](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52120906714/job/161165303730) · [Submission acceptance matrix](ACCEPTANCE.md)

## The matchday experience

| Module | What it does |
|---|---|
| **Live Stadium** | Interactive, original procedural 3D venue; broadcast, tactical and lightweight views; live shot animation and historical delivery replay. |
| **Live Match Engine** | Continuously progressing demo, persistent sequence numbers, legal-ball scorekeeping, run rates, scorecards and match-cycle transitions. |
| **Vision** | Explore historical match states, runs per over, wickets, partnerships, chase equations and a simulated shot wagon wheel. |
| **Prediction Arena** | Predict the next unstarted over using the required three buckets; server-side locks, uniqueness, points, rankings and personal history. |
| **Ask the Match** | Grounded statistical Q&A with delivery evidence. The model classifies intent; trusted application logic computes the answer. |
| **Fan Zone** | Persistent, rate-limited, AI-moderated realtime chat. |
| **Offline and recovery** | Last-known public scorecard offline, reconnect catch-up and ordered replay from the last applied sequence. |

**AI policy:** Every delivery receives factual engine commentary; selected deliveries additionally receive validated AI wording from IBM Granite. Model-generated commentary for every ball is **not** enabled on the public deployment. The [commentary coverage study](WORKERS.md#commentary-coverage-study) explains the reliability and free-tier trade-offs.

## Architecture

```mermaid
flowchart LR
    Fan["Browser / React + Three.js"]
    Assets["Workers Static Assets"]
    Gateway["Cloudflare Worker"]
    Room["MatchRoom Durable Object"]
    Alarm["Durable alarm / guarded timer"]
    DB[("SQLite event log + accounts")]
    AI["Workers AI / Granite"]

    Fan -->|"UI assets"| Assets
    Fan <-->|"HTTPS API / WSS"| Gateway
    Gateway <-->|"Route by match ID"| Room
    Alarm -->|"Simulate next delivery"| Room
    Room <-->|"Commit and replay"| DB
    Room -->|"Async commentary / Q&A / moderation"| AI
    AI -->|"Validated result"| Room
```

**Delivery path:** simulator → durable SQL commit → WebSocket fan-out → scoreboard and 3D animation. AI commentary runs outside the critical ball-publication path.

- **Single authoritative sequencer:** MatchRoom serializes delivery generation and prediction settlement. Sequence numbers remain monotonically increasing across match cycles.
- **Durable replay:** the client persists its cursor; the server returns ordered batches and a live marker after catch-up. Checkpoints every 32 deliveries bound state reconstruction work.
- **Prediction integrity:** a unique key spanning cycle, innings, over and fan prevents duplicate submissions; the first delivery locks the over. Points are settled transactionally.
- **Grounded intelligence:** intent classification never grants arbitrary database access. Numerical answers are derived from committed match facts, with evidence ranges and conservative fallbacks.
- **Free-tier controls:** compact storage, durable AI budgets, bounded reads and request limits reduce resource usage. Quota exhaustion can still interrupt service.

See [ARCHITECTURE.md](ARCHITECTURE.md) for wire formats, the data model, security boundaries and trade-offs. [WALKTHROUGH.md](WALKTHROUGH.md) explains reconnects, prediction concurrency and the proposed architecture for 100,000 spectators; that scale is design-only, not benchmarked.

### Technology

| Layer | Public deployment | Alternative profile |
|---|---|---|
| Frontend | React, TypeScript, Vite, CSS | Same shared frontend |
| 3D visualization | Three.js, React Three Fiber, Drei | Same shared scene |
| API | Cloudflare Workers | Node.js, Express |
| Storage | SQLite-backed Durable Object | PostgreSQL or local SQLite |
| Realtime | Native WSS, Durable Object replay | Native WebSockets, Redis pub/sub |
| AI | Workers AI, IBM Granite | Groq (optional) |
| Quality | Node tests, Playwright, Miniflare, GitHub Actions | Same core tests plus Docker cluster checks |

The two profiles use the shared scoring reducer and contracts, but maintain **separate data and simulators**. Do not configure them as replicas of the same live match.

## Quick start

**Requirements:** Node.js 24.16 or a newer Node 24 release, npm and Git. No paid service or remote AI key is needed for local Workers emulation.

### 1. Cloudflare Workers profile (recommended)

```sh
git clone https://github.com/thisisjeevan/krikbuzz-live.git
cd krikbuzz-live
npm ci
```

If `.dev.vars` does not exist, create separate local authentication secrets. This command refuses to overwrite an existing file and prints no secrets:

```sh
node -e "const fs=require('node:fs'),crypto=require('node:crypto');fs.writeFileSync('.dev.vars',['JWT_SECRET','PASSWORD_PEPPER'].map(k=>k+'='+crypto.randomBytes(32).toString('hex')).join('\n'),{flag:'wx',mode:384})"
```

```sh
npm run build
npm run edge:check
npm run edge:dev
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787). Load the match or request `/api/health` once to initialize the first alarm. Keep the emulator running.

Local emulation has no remote inference binding: it uses deterministic commentary, computed statistical answers and conservative moderation. Data is persisted under `.wrangler`. Keep `.dev.vars` private and preserve the same secrets across restarts.

See [WORKERS.md](WORKERS.md) for the full setup, deployment, storage, budgets and recovery runbook.

### 2. Alternative Node profile

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Without `DATABASE_URL`, Node creates `demo.sqlite` locally and applies the repeatable migration on startup. Without a configured JWT secret, development sessions expire when the server restarts.

For the PostgreSQL and Redis cluster, copy [`.env.example`](.env.example) to `.env`, set separate random values for `JWT_SECRET` and `POSTGRES_PASSWORD`, then run:

```sh
docker compose --profile scale up --build -d
docker compose ps
```

The instances listen on loopback ports 3100 and 3101 and share a PostgreSQL volume and private Redis service. Use `docker compose --profile scale stop` to stop them. Omit the scale profile for a single server.

<details>
<summary><strong>Node environment variables and optional hosting</strong></summary>

| Setting | Purpose |
|---|---|
| DATABASE_URL | PostgreSQL connection string; use private networking and verified TLS for remote databases. |
| REDIS_URL | Shared private Redis connection for cross-server fan-out. |
| JWT_SECRET | Shared random signing secret, at least 32 characters in production. |
| POSTGRES_PASSWORD | Compose database password, set before creating the volume. |
| GROQ_API_KEY, GROQ_MODEL | Optional model provider; default model is openai/gpt-oss-20b. Use a dedicated key with usage limits. |
| VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT | Optional stable Web Push keys and contact URI for the Node profile. |
| SEED | Default 73; keep the same seed across Node replicas. |
| HOST, PORT | Local defaults 127.0.0.1 and 3000; Docker binds 0.0.0.0. |
| SQLITE_PATH | Optional single-instance development database path. |
| TRUST_PROXY_HOPS | Leave unset unless a known chain of trusted proxies replaces inbound forwarding headers. |

Generate independent secrets privately using `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Keep all credentials outside Git.

The Dockerfile and Railway configuration support an optional always-on container deployment with a private PostgreSQL database and Redis. This alternative **can incur costs** and is not part of the ₹0 public deployment. Use persistent storage, enable WebSocket upgrades with an adequate idle timeout, preserve secrets across releases, disable scale-to-zero, check health and replay, and verify hosting budget before provisioning.

</details>

### Test accounts and roles

- **Spectator:** simply open the public or local application; no account required.
- **Fan:** use Log in → Create account with a unique 2–24 character name, email and password of 8–128 characters. No shared passwords or preloaded fan accounts are published.
- **Admin:** no public promotion route or shared administrator credentials. Privileged simulation is tested in an isolated local fixture. For the alternative Node profile only, register an account you control and promote it through trusted local shell access using `node server/admin.ts your-email@example.com admin`. With Compose, use `docker compose exec app node server/admin.ts your-email@example.com admin`. Replace `admin` with `fan` to revoke the role.

## API contract

The public match ID is `demo`. Authenticated operations use a bearer token. Refer to [ARCHITECTURE.md](ARCHITECTURE.md) for full response shapes, additional routes and error handling.

| Method / path | Purpose |
|---|---|
| GET `/api/health` | Health and current delivery sequence |
| POST `/api/auth/signup` | Register a fan |
| POST `/api/auth/login` | Login |
| GET `/api/matches` | Public match snapshot |
| GET `/api/matches/:id/balls?since=seq` | Ordered delivery history |
| WSS `/ws?matchId=demo&since=seq` | Replay and live events |
| POST `/api/matches/:id/predictions` | Predict `0-5`, `6-10` or `11+` runs |
| GET `/api/matches/:id/leaderboard` | Current-cycle rankings |
| POST `/api/matches/:id/chat` | Moderated chat |
| POST `/api/matches/:id/ask` | Evidence-backed answer |
| POST `/api/matches/:id/simulate` | Server-authorized admin simulation |

Try questions such as **“Top scorer?”** (current innings), **“What is the required run rate?”** or **“Who is the leading wicket-taker?”**. Prediction points: exact bucket +10, adjacent bucket +3, otherwise 0; incomplete or unopened overs at innings end are void. Predictions are points-only, with no monetary wagering.

## Verification and operational evidence

Run against a **disposable local database** unless explicitly conducting an authorized public test:

```sh
npm test
npm run build
npm run edge:check
npm run edge:test
npm run edge:load
npx playwright install chromium
npm run e2e
```

The isolated edge load harness starts its own local workerd instance and checks 50 sockets, ordering, cadence and reconnect. The default browser suite starts its own disposable Node server. To test the locally running Worker with Playwright, use `EDGE_TEST=1 npm run e2e` (PowerShell: `$env:EDGE_TEST='1'; npm run e2e`). See [WORKERS.md](WORKERS.md) for environment details.

For the alternative two-server Compose profile, run `node tests/cluster.ts` and the configured `npm run load` as described in [PERFORMANCE.md](PERFORMANCE.md). The load probe uses a common delivery window and confirmed replay cursors; it distinguishes live events from replay.

External inference probes require explicit provider authorization and can incur usage charges with a separately configured Groq account. Routine tests use local fixtures.

| Evidence | Details |
|---|---|
| [Final acceptance matrix](ACCEPTANCE.md) | Verified, partial and unavailable features |
| [Performance report](PERFORMANCE.md) | Production and local results, latency calibration, persistence and recovery |
| [Final submission CI](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52135288418) | Successful test workflow at submission readiness |
| [Independent public WSS test](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52120906714/job/161165303730) | 50 concurrent clients |

## Deployment and known limitations

The public service was deployed on Workers Free without a paid subscription, card registration or custom domain at release. It targets availability through **31 January 2027** within the documented traffic scenario. Uptime, 3-second scheduling and quota availability are best effort.

[Live application](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Health](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/health) · [Room usage](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/usage) · [Quota estimates and runbook](WORKERS.md)

- Every ball has factual commentary, but model-generated wording is reserved for selected events. Full per-ball AI coverage is unavailable in the public Free profile.
- Two public Windows load runs recorded six sub-second-target breaches; no universal latency guarantee is claimed.
- Production wicket push is unavailable. The Node profile supports VAPID; the browser notification check used a synthetic push, not verified provider delivery.
- PWA offline reload and catch-up were tested. Physical microphone, installed-app behavior, extreme slow-client scenarios, and 100,000 spectators remain unverified.
- The simulator uses fictional teams and simplified T20 rules (bowled wickets and single-run extras; no rain rules, super overs, run-outs, byes or bat runs on no-balls). The stadium and shot coordinates are simulated, not real tracking data.
- No password-reset, account-verification or abuse-review console is implemented.
- The external grader and uninterrupted availability through the evaluation date cannot be guaranteed.

## Project documentation

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, data model, API, security and trade-offs |
| [WORKERS.md](WORKERS.md) | Edge setup, release workflow, daily quota model and batching study |
| [WALKTHROUGH.md](WALKTHROUGH.md) | Two-minute technical demo and scaling discussion |
| [ACCEPTANCE.md](ACCEPTANCE.md) | Transparent feature and contract status |
| [PERFORMANCE.md](PERFORMANCE.md) | Reproducible measurements and evidence |
| [AI_USAGE_LOG.md](AI_USAGE_LOG.md) | AI-assisted implementation, decisions and verification history |
| [`.env.example`](.env.example) | Alternative profile configuration template |

Krikbuzz Live was developed for the AccioJob AI Open Full Stack Developer challenge. AI assistance and its role in implementing and testing the project are disclosed in the AI usage log.
