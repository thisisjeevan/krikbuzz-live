# Public verification · 27 December 2026

[HTTPS stadium](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Room health](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/health) · [Daily counters](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/usage) · [Release CI](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52119944093)

The public Worker ran version 4ae1ef45-d000-4953-921d-f5c235e48fa0 from commit 43f288b after the analyst and timing corrections. The first upload had 19 static files. The Worker bundle compressed to 140.4 KiB and Wrangler reported 9 ms startup for the updated version. The release passed all 13 unit and API tests, both type checks, the SQLite restart and replay suite and the two-server CI job.

## Production observations

- Fresh Chromium contexts with no login passed all five browser tests. The 1440, 820 and 390 px runs checked advancing local match data, an active WebGL2 context, the 3D canvas, tactical and replay views, the lightweight field, scorecard, analyst and shot chart. Offline reload and catch-up passed. The notification test used a synthetic push event. [Desktop capture](docs/live-1440.png) · [Tablet capture](docs/live-820.png) · [Mobile capture](docs/live-390.png)
- The production API probe ran 35 HTTP checks. It covered health, matches, cursor history and errors, CORS, signup, duplicate signup, incorrect and correct login, identity, private routes, fan role enforcement, prediction validation and deduplication, chat and evidence. The test fan earned 10 points, matching the leaderboard. The fan, accepted message and pick are persistent test data. There was no public admin promotion or forced delivery. The isolated suite tested privileged simulation.
- The first direct health follow-up returned one HTTP 404 shortly after initial deployment. Later diagnostics and 20 consecutive health samples succeeded with increasing sequence values. Deliveries 1–14 arrived without any WebSocket test client at 2,400–2,401 ms intervals. Between sequences 157 and 220 a code rollout preserved the exact first timestamp, two AI commentary records, chat message, ten leaderboard points and usage counters. No reinitialization was necessary.
- Live inference classified a score question and the test compared the answer with the stored delivery at the evidence cursor. The chat test rejected an insult, blocked a hostile message and accepted a longer cheer outside the local fallback list. Granite initially interpreted the top scorer as the best over. After clarifying the prompt and pinning the three shortcut intents, all three shortcuts and the score question returned the correct category with an AI classifier result. The regression tests include a deliberately wrong provider reply.

## Fifty simultaneous spectators

Each run counted 25 shared deliveries after all sockets caught up. The probe disconnected all clients, waited for at least two additional confirmed deliveries and reconnected with per-client cursors. Recovery counts can exceed 100 when another ball arrives during reconnection. These are message arrivals at one test machine, excluding browser painting.

|Environment|Start|Live samples|p50 / p95 / maximum ms|Over 1 s|Gaps / duplicates|Replayed|Maximum ball interval ms|
|---|---:|---:|---|---:|---:|---:|---:|
|Local workerd release candidate|1|1,250|31 / 98 / 169|0|0 / 0|100|2,883|
|Public WSS, calibrated|232|1,250|80.5 / 175.5 / 1,296.5|5|0 / 0|153|2,401|
|Public WSS, isolated Windows client|307|1,250|114.5 / 191.5 / 1,159.5|1|0 / 0|108|2,401|
|[Public WSS, standard Ubuntu runner](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52120906714/job/161165303730)|388|1,250|111.5 / 125.5 / 284.5|0|0 / 0|100|2,401|

An earlier uncalibrated public run at sequence 51 received all 1,250 events without gaps or duplicates and replayed 150. Its raw median was 5,881 ms and its maximum was 7,302 ms. The test host was about 5.8 seconds ahead of the room clock. Raw differences across those clocks cannot establish network delay.

The updated probe takes six HTTPS samples before and after a run using serverTime from the same room as the delivery timestamp. It selects the smallest round trip at each end and subtracts the mean midpoint offset. Uncertainty adds half the larger round trip and half the measured offset change. The assertion requires the maximum plus uncertainty to be at most 1,000 ms. This is an estimate under stable clocks. Asymmetric network paths and scheduling can affect individual estimates.

At sequence 232 the offsets were 5,807.5 and 5,769.5 ms with 343 and 241 ms round trips. The raw maximum was 7,085 ms and uncertainty was 190.5 ms. Five deliveries breached the target and the assertion failed. At 307 the offsets were 5,743.5 and 5,741.5 ms with 199 and 205 ms round trips. The raw maximum was 6,902 ms and uncertainty was 103.5 ms. One sample breached the limit. Neither Windows run passed the strict maximum.

The independent Ubuntu run used the same script and public URL. Its offsets were −9.5 and 24.5 ms with 189 and 181 ms round trips, a 292 ms raw maximum and 111.5 ms uncertainty. Its estimated maximum plus uncertainty was 396 ms, so the strict assertion passed. This verifies a second network path. The tail latency on the Windows connection remains a limitation. The three calibrated runs combined had 3,750 live samples and 361 replayed events with no gaps or duplicates. Six latency estimates exceeded one second. The load job is opt-in on a main-branch push with the public-load marker in square brackets. Routine CI does not send production traffic.

## Persistence and quota observations

A complete paginated history check verified sequences 1–2,883 across 13 cycles. The first delivery was committed at 13:57:35.598 UTC and sequence 2,883 at 15:52:55.371 UTC on 27 December. Over 6,919.773 seconds the mean gap was 2,401.03 ms, p95 was 2,402 ms and maximum was 2,447 ms at sequence 212. No gaps, duplicates or intervals above 3,000 ms were observed. This spans the deployment change and a long unattended period after the final load job. A single sample cannot guarantee future timing.

Account-level GraphQL counters below use 00:00–15:40 UTC, queried at 15:53 UTC to allow for reporting delay. The account had no paid subscriptions.

|Counter|Measured value|
|---|---|
|Worker requests, errors and CPU p99|570 requests, zero errors, 1.747 ms CPU p99|
|Durable Object invocations|3,417 including 2,430 successful alarms, 413 hibernation events, 161 successful HTTP records and 413 disconnects|
|Durable Object errors by status|404 responseStreamDisconnected and 9 clientDisconnected. No failed alarms, CPU or memory overruns or fatal internal errors.|
|Duration and CPU|55.517 GB-s, 433.725 active seconds, 3.474 CPU seconds|
|SQLite counters|10,707 rows read and 2,727 rows written. Allow separately for setAlarm in planning. The SQL counter alone is insufficient for a billing projection.|
|WebSocket messages|12,893 outgoing, zero incoming application messages|
|Account-wide Workers AI|46 calls, 7,750 input tokens, 823 output tokens, 20.3082 neurons including preflight|

At sequence 2,883 SQLite reported 315,392 bytes. The room had recorded 42 production inferences, 7,627 input and 839 output tokens and 20.2811 neurons. Of 29 commentary attempts, 25 produced accepted lines in the saved history. Eleven questions and two moderation calls account for the remaining attempts. The other balls have deterministic commentary. Adding eight direct preflight calls gives 50 calls and approximately 22.7326 neurons as of that later snapshot. These are overlapping time windows. Do not sum them. See [the operating budget](WORKERS.md) for a full day under higher traffic.

## Final readiness checks · 27 December 2026

- After revoking the deployment OAuth session, the previously accepted authorization check changed from HTTP 200 to 403. Wrangler reported signed out. The public site returned HTTPS 200 and health advanced from 3,121 to 3,129. Nine missed deliveries replayed before live sequence 3,131. No application secrets were rotated and the deployed version stayed in place.
- In cycle 14, [the public history](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/matches/demo/balls?since=3235) shows Zayn Mehta finishing the first innings on 41 from 22 at sequence 3,236. The quick question at sequence 3,244 identified Arya Roy on 13 from six. Its evidence began at 3,237, the first ball of the chase. This verifies the current-innings scope even when the other team has a higher individual score.
- The final local review suite passed 14 tests, including a new two-innings scope regression. [The earlier release run](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52119944093) had 13. The commentary budget check exercises six hypothetical batch sizes offline and makes no claim about successful generation.

## Historical local baseline · 26 December 2026

See [the Workers verification report](WORKERS.md) for the newer two-profile runs, measured alarm gaps, recovery probe and test methodology. The original baseline below used a fixed reconnect delay.


Windows build 10.0.26300, Intel Core i5-13420H, 12 logical CPUs. Node 24.16.0 client on the same host. Docker Desktop engine 29.6.2 with Linux containers, Node 24 bookworm-slim, PostgreSQL 16 Alpine and Redis 7 Alpine. The SQLite baseline used a native Node process. The provider was disabled during the load runs.

|Run|Start seq|Sockets|Live samples|Median ms|p95 ms|Max ms|Over 1 s|Missing|Duplicates|Recovered|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|SQLite baseline|6|50|500|17|98|133|0|0|0|100|
|Two Docker replicas|8|50|500|18|61|75|0|0|0|100|
|Two replicas after rebuild|156|50|500|36|62|66|0|0|0|100|

Each client requests the current sequence, receives ten new deliveries, closes for 5.3 seconds and reconnects from its last cursor. In the two-server configuration, 25 sockets connect to each replica. The measurement starts at the application's delivery timestamp immediately before SQL persistence and ends when the client parses the frame. It includes commit, fan-out and parsing. It excludes rendering. Percentiles use nearest rank. Replayed events are counted separately. Shared timestamps assume aligned clocks. These short local runs provide no Internet latency or sustained availability guarantee.

### Reproduce the local baseline in PowerShell

Start the Compose scale profile as described in the README, using a disposable database. Then run the following.

```powershell
node tests/cluster.ts
$env:BASE='http://127.0.0.1:3100,http://127.0.0.1:3101'
$env:BALLS='10'
npm.cmd run load
```

The cluster probe signs up on one replica, observes the same fan's chat on the other through Redis, splits rate-limited requests across them and races two picks when the window is open. The load process exits unsuccessfully on timeouts, gaps, duplicates, insufficient recoveries or a latency above 1000 ms.

### Additional local evidence

- Ten Node tests passed, including 5,000 deliveries of accounting checks, an intentional lost publication, HTTP role boundaries, provider injection and idempotent settlement.
- Five Playwright tests passed in Chromium. Widths 1440, 820 and 390 covered stadium controls, lightweight mode, scorecard, analytics, account creation, chat and prediction submission. Two additional checks covered offline reload with catch-up and a simulated notification. Screenshots in docs come from the browser tests.
- A live Groq call returned a constrained commentary line, a top-scorer intent and an accepted neutral chat sample. A malformed provider response was tested separately with a fixture. This early Node test did not measure production quota. Workers measurements appear above. High-volume AI and live speech remain untested.

- When the second Compose replica stopped, the surviving server moved from sequence 184 to 186 over 5.4 seconds.
