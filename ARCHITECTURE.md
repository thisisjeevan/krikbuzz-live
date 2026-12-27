# System design

## Production on Cloudflare

The [public app](https://krikbuzz-live.krikbuzz-stadium.workers.dev) serves Vite assets directly from Cloudflare. The Worker accepts same-origin API requests and WSS upgrades. It routes all match traffic to one named SQLite Durable Object. The object authenticates fans, validates roles, allocates prediction windows, moderates chat and serializes the simulation. Password and signing secrets are separate Worker secrets. Production has no public admin provisioning endpoint.

A durable alarm drives play even with zero connections. A guarded local deadline assists active sockets. After eviction the room decodes the most recent checkpoint and up to 31 more deliveries. Durable chat, predictions, accounts and daily reservations survive runtime replacement. Reconnecting sockets request ordered batches from their cursor. No Redis channel is needed within this single room.

Granite selects commentary, classifies questions and reviews chat. Only validated phrases and SQL-backed stats reach the match feed. The object records aggregate usage and enforces daily limits. Worker logs omit automatic invocation details. [Operational limits and recovery](WORKERS.md) describe the capacity assumptions.

```mermaid
flowchart LR
 Browser[React and Three.js] -->|Static files| Assets[Vite assets]
 Browser <-->|HTTPS and WSS| Worker[Same-origin Worker]
 Worker <-->|demo| Room[MatchRoom]
 Alarm[Durable alarm] --> Room
 Room <-->|Commit and replay| DB[(SQLite)]
 Room <-->|Bounded inference| AI[Granite]
```

The deployed v1 table uses seq as the primary key and stores timestamp, result, exact shot coordinates, optional checkpoint and accepted commentary. Each 32-ball block begins with its pre-delivery state. Cycle boundaries, users, picks, accepted messages, limits, budgets and daily inference totals are separate. The shared reducer reconstructs state without regenerating shot coordinates. Preserve the decoder when changing scoring rules. See [the runbook](WORKERS.md) and [walkthrough](WALKTHROUGH.md).

## Alternative Node deployment

```mermaid
flowchart LR
 Browser[React match centre] -->|HTTP and WS| Edge[HTTPS proxy]
 Edge --> A[Node A]
 Edge --> B[Node B]
 A <--> DB[(PostgreSQL)]
 B <--> DB
 A <--> Bus[(Redis pub/sub)]
 B <--> Bus
 A -->|bounded requests| Groq
 B -->|bounded requests| Groq
 A --> Push[Web Push]
 B --> Push
```

A single TypeScript project shares scoring types and formatting across the server and client. Node 24 supplies HTTP, Argon2id, SQLite and type stripping. React Three Fiber, Three.js and Drei load after the public snapshot. The render loop reads a delivery without producing score events. Lightweight mode projects the same shot in SVG. The browser service worker caches static assets and excludes API requests.

## Node data and event flow

The repeatable migration in server/001.sql runs under a PostgreSQL advisory lock. Each app polls for a due match every 125 ms. A short transaction locks the demo row, checks the deadline and derives the next delivery from the committed head, sequence and seed. It inserts the ball, updates the head, settles picks and commits. A competing process then reads the new deadline and skips the tick. The target interval is 2.5 seconds plus polling and scheduling overhead. Time comes from synchronized app clocks. A long outage pauses play and recovery resumes from the head without generating a burst of fictional missed play.

|Relation|Key and responsibility|
|---|---|
|matches|id. Last committed seq, next due time and materialized state.|
|balls|match and seq. Immutable delivery JSON, shot data and post-ball snapshot. Indexed by cycle.|
|comments|match and seq foreign key. Commentary, provenance and optional three-item recap.|
|users|UUID, unique normalized email, unique name, salted password hash, role.|
|picks|Fan, match, cycle, innings and over form one primary key. Stores bucket, actual runs and points.|
|messages|UUID, match, author, accepted text and time.|
|limits|Scope and recent accepted attempt timestamps. A row lock serializes the sliding window across app replicas.|
|subscriptions|Browser endpoint and push key material. Restrict DB access and protect backups.|

SQLite uses BEGIN IMMEDIATE plus an in-process promise queue for local calls. PostgreSQL transactions use a checked-out connection and parameterized statements. The only variable SQL fragments come from internal controls for locking, paging and optional filters.

## Cricket and prediction rules

The reducer in src/cricket.ts uses a per-sequence seeded generator. Wides and no-balls add one extra without advancing legal balls. No-balls set a free hit which survives extra deliveries. Odd runs exchange batters, and the sixth legal ball exchanges ends. Each bowler receives at most four overs. Innings end on 120 legal deliveries, ten wickets or reaching the target. The next delivery begins innings two or a fresh cycle. Match sequence never resets. The first team's total plus one is the target.

The over number is one-based in the API. The board shows completed overs and remaining legal balls as floor(legal/6).(legal mod 6). A first extra sets started even when legal is zero. In production the single room checks the current window and performs a unique insert without yielding after the check. The key covers cycle, innings, over and fan within the room. Duplicate submissions return 409. On PostgreSQL the prediction route holds the same row lock as the scorer. It checks any supplied cycle, innings and over against the next unstarted over. Clients should send all three to reject a stale selection. Picks are immutable. The sixth legal delivery settles all unresolved picks with extras included. Exact earns 10, adjacent 3 and opposite 0. The points-is-null predicate makes settlement repeatable. Prematurely ended and never-started overs receive -1 as a void marker and are excluded from stats. Pending picks use null. The leaderboard orders by points, hits and name. The profile shows the last 100 picks with all-time aggregates.

## HTTP contract

JSON requests are limited to 16 KiB. Protected routes use Authorization Bearer with a JWT. Replace :id with demo. The following shapes document this implementation of the two directives.

|Path|Input|Output|
|---|---|---|
|GET /api/health|Public|ok, status, seq and due. Workers also return serverTime and backend. Stale health returns 503.|
|GET /api/usage|Public, Workers only|UTC day, database bytes, inference totals and budget reservations.|
|POST /api/auth/signup|email, password, name or username|201 with token and user containing id, name and role. Always fan.|
|POST /api/auth/login|email and password|token and user|
|GET /api/me|Bearer|id, name, role|
|GET /api/matches|Public|Array including id, teams, simulation, status, seq, state, overs and next|
|GET /api/matches/:id/balls?since=0|Exclusive integer cursor. Optional cycle.|balls, latestSeq, hasMore. Page size 500. Advance with the last returned seq.|
|POST /api/matches/:id/predictions|Bearer, bucket 0-5, 6-10 or 11+. Optional cycle, innings, over.|201 with cycle, innings, over, bucket|
|GET /api/matches/:id/leaderboard|Public|cycle and leaderboard rows with rank, name, id, played, hits, points|
|GET /api/profile|Bearer|picks, played, accuracy, points, streak|
|GET /api/matches/:id/chat|Public|messages, latest 60 in chronological order|
|POST /api/matches/:id/chat|Bearer, message|201 with id, name, message and ts|
|POST /api/matches/:id/ask|question|answer, evidence and, when available, seq, cycle, innings, source|
|POST /api/matches/:id/simulate|Admin, empty object|One committed ball|
|GET and POST /api/push|Node subscription routes|Node returns a key or accepts a subscription. Workers GET returns a null key and POST is unavailable.|

Failures have an error message. Typical codes are 400 validation, 401 missing session, 403 role, 404 match, 409 duplicate or locked pick, 422 moderation and 429 throttling.

## WebSocket contract and recovery

Connect to /ws?matchId=demo&since=123. The cursor means the last applied ball. Each JSON frame has type. A ball carries matchId, seq, cycle, innings, over, ball, result, runs, legal, complete, batter, bowler, shot, state and ts. Commentary references seq. Chat contains the accepted message. Workers leaderboard frames carry ranked rows. Node sends an invalidation and periodic heartbeat. Only ball frames advance the delivery cursor.

**Public Worker.** The room accepts a hibernation-compatible socket, announces the replay head and reads ordered batches of up to 128 deliveries. A socket attachment stores its cursor while behind. The next delivery continues the replay against the new head. Ball frames carry any saved enrichment. The room skips separate live broadcasts to replaying sockets until it emits the live marker. This avoids an unbounded live-event buffer. Clients reconnect on a sequence gap or after 33 seconds of silence. A very old cursor can hit the read budget. HTTP history pages remain limited to 500.

**Alternative Node profile**

1. Each process remembers a committed high sequence and scans for later rows in order. Immediate local notification and Redis wake-ups trigger that scan. A 500 ms poll repairs lost publications. The durable ball log doubles as the recovery queue.
2. Register a new socket in buffering mode before reading its high-water mark. Send a replay frame with to, then read the exclusive range in pages of 64. Live arrivals during replay go into a bounded 256-ball buffer.
3. Drain buffered rows, drop sequences already sent and disconnect on any gap. Switch to live mode synchronously and send live with seq. Backpressure pauses replay above 128 kB and terminates a socket above 1 MB. Ping every 15 seconds, drop unresponsive peers and let them resume from their applied cursor.

**Both profiles.** The browser bootstraps the current cycle over HTTP. It stores the public cycle with its cursor in localStorage, ignores old sequences and reconnects on gaps. Backoff doubles from 500 ms up to 12 seconds. Replay progress uses the actual high-water mark. Early commentary is held by sequence. Last-known data stays visible offline.

Score delivery is durable. Commentary and notifications are best effort after commit. A crash before enrichment can leave a missing line, in which case the UI derives a deterministic description. Only Node uses Redis to notify peers and polls chat history every 12 seconds. Redis failure can delay those cross-process updates. Workers stream accepted chat through the room. Ranking refresh also occurs at over transitions. The socket stream never depends on a model request.

## Trust boundaries

Workers use separate signing and password secrets, per-user salts, a pepper and six domain-separated PBKDF2 stages via Web Crypto. The Node profile uses Argon2id with a random salt, 19 MiB memory, two passes and one lane. A 24-hour HS256 token carries the subject. Authenticated requests re-read the role from SQL. Public signup ignores any requested role. The client holds the token in sessionStorage, which remains sensitive to script injection. React escapes text and the app uses one HTTP origin. Node also sets a content security policy. Keep TLS termination and trusted proxy configuration consistent. Before a large launch add revocation, bot defenses, account recovery and audited admin operations.

Ask routes natural language to a finite tool set. Top scorer ranks the current innings by runs and then fewer balls faced. Exact ties retain roster order. The scorer evidence covers only that innings. A separate comparison intent reports both team totals. A model can choose an intent. The application formats every numerical claim from the same committed sequence. Unsupported and injection-like questions get an explanation. Evidence identifies the relevant sequence interval. The deterministic fallback recognizes a narrower vocabulary. No model generates SQL. Commentary is accepted only when the entire line matches a valid statement for the delivery. The three recap facts cover the total, leading batter and bowling outcome. The model can reorder that fixed set. Workers use a 4.5-second deadline and no inline retry. A late response still counts. Node uses 1.8 seconds per attempt and one transient retry.

Chat reserves a slot before moderation, including rejected attempts. The sixth attempt in a rolling ten seconds is throttled. A deterministic deny list precedes a strict boolean model verdict. If the provider is missing, fails or returns malformed output, only a restricted short cheer vocabulary passes. Model checks can still misclassify slang. Workers AI, or Groq on configured Node instances, receives submitted questions, chat text and fictional match context for the relevant task. It receives no account password or bearer token. Node wicket notifications are opt-in and use allowlisted HTTPS push endpoints. An expired endpoint is removed on a 404 or 410.

## Scaling and operations

The first likely bottleneck at 100,000 spectators is event-loop and network fan-out. One production room serializes the delivery once and must send it to every live socket. Node uses a separate fan-out loop per process. Reconnect bursts also create repeated SQL range reads. Next risks are the popular match row lock, a burst of leaderboard requests, per-message history reloads and model quota. Measure each before scaling. Pre-encode frames, send compact deltas with periodic checkpoints, cache replay pages and rankings, introduce reconnect jitter, partition fan-out by match, shard writes where ordering permits and move enrichment and push to durable worker queues. Keep one authoritative match writer with a failover lease if polling contention grows.

The Node profile at a 2.5-second interval produces about 34,560 rows per day before overhead. Provision storage for snapshots, indexes, WAL and backups. Partition by time or cycle as history grows. Preserve archived events and test restore before relying on replay guarantees. The production target is 2.4 seconds, or 36,000 nominal deliveries per day. Both local and public tests cover 50 concurrent clients. The [scaling walkthrough](WALKTHROUGH.md) describes a proposed sharded design.
