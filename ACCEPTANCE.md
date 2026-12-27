# Submission readiness · 27 December 2026

[Open the live match](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Public repository](https://github.com/thisisjeevan/krikbuzz-live) · [Technical walkthrough](WALKTHROUGH.md) · [Test evidence](PERFORMANCE.md)

**Ready for independent review with disclosed limitations.** The deployed app runs on Cloudflare Workers Free. No application has been submitted. This assessment uses the two supplied directives. No separate grading schema or external acceptance result was supplied.

## Feature matrix

**Verified** means the stated behavior passed in the environment named in the row. **Partial** marks limited coverage, a failed target or missing end-to-end evidence. **Unavailable** means the public deployment does not offer the feature. Local and public checks are identified separately.

|Capability|Status|Evidence and scope|
|---|---|---|
|Signed-out match discovery|Verified|The HTTPS landing page opens directly into one live simulated T20 called `demo`. No login or preview token required.|
|Live stadium and responsive navigation|Verified|Signed-out Chromium rendered WebGL2 at [1440](docs/live-1440.png), [820](docs/live-820.png) and [390](docs/live-390.png) px. Camera changes, replay, return to live and lightweight mode passed. Physical device coverage remains unverified.|
|Continuous simulator and persistence|Verified|2,883 consecutive public balls over 13 cycles, longest observed gap 2.447 s. A release preserved the first timestamp, commentary, messages, picks and counters. Local workerd also passed disk restart and duplicate-alarm tests.|
|Scorekeeping and replay state|Verified|Reducer tests cover extras, legal balls, rotation, wickets, innings endings and chases. The 10,000-event codec check compared exact reconstructed deliveries. See README for simplified cricket rules.|
|WebSocket ordering and recovery|Verified|50 concurrent public sockets, exclusive cursors, catch-up and reconnect with zero gaps or duplicates in the measured windows. Local replay also crossed live writes.|
|Every delivery below one second|Partial|[Independent Linux run](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52120906714/job/161165303730) passed. Two calibrated Windows runs had six outliers in 2,500 samples. No universal latency guarantee.|
|Very slow receivers and deep reconnects|Partial|Workers pages replay in groups of 128. Large backlogs consume read quota. The Node profile additionally enforces explicit buffered-byte thresholds. Extreme slow-client behavior on Workers is unverified.|
|Authentication and fan authorization|Verified|Public signup ignored an admin request. Login, duplicate handling, identity, invalid passwords, origin checks and unauthorized mutations were exercised.|
|Privileged simulation|Partial|Public 401 and 403 responses verified. Successful admin advances were tested with an isolated local fixture. No public promotion endpoint or shared admin credentials.|
|Predictions, scoring and leaderboard|Verified|Public fan pick settled to ten points. Profile and board agreed. Local duplicate races, first-ball locks, bucket boundaries and void overs passed.|
|Fan history, rank, accuracy and streak|Partial|Derived fields are implemented. Profile and points were checked. A full multi-cycle browser test of every derived field remains outstanding.|
|Fan chat and moderation|Verified|Accepted chat persisted. Abuse and a hostile phrase were rejected. Local tests cover the five-attempt window, invalid provider replies and conservative fallback.|
|Grounded analyst|Verified|Live score checked against its evidence cursor. Top scorer, best over and rate shortcuts passed after correction. The scorer is scoped to the current innings. Free-form classification can still be wrong.|
|Commentary and three-fact innings recap|Partial|Every ball has a deterministic line. Selected balls get asynchronous, validated Granite wording. The engine constructs exactly three recap facts and the model can reorder them. The edge job has a timeout and fallback, without a durable retry queue.|
|Model-written commentary on every ball|Unavailable|The [batch study](WORKERS.md#commentary-coverage-study) failed the release criteria. Production keeps its 400-attempt daily commentary cap.|
|Scorecards and Vision|Partial|Scorecard and shot chart were exercised in the browser. Over charts, wickets, partnership, chase, batter filters and timeline exist. Individual interactions and all derived values were not exhaustively checked on production.|
|Offline reload and catch-up|Verified|Signed-out Chromium retained the score offline and caught up when reconnected.|
|PWA installation and voice input|Partial|Manifest, service worker and browser speech controls exist. OS installation and a physical microphone have not been verified. Text questions work independently.|
|Remote wicket push|Unavailable|Public Workers return a null push key. The Node profile supports VAPID. The browser test used a synthetic event, with no provider-delivered push verified.|
|Two-server PostgreSQL and Redis alternative|Verified|[Docker CI](https://github.com/thisisjeevan/krikbuzz-live/actions/runs/52120906714) exercised shared chat, predictions and replay across two local instances. Production runs one SQLite room.|
|Exact external contract and end-date availability|Partial|All eleven requested paths are mapped below. Field names follow the directives. External grader compatibility, uninterrupted service until 31 January 2027 and indefinite retention on finite storage cannot be certified.|
|100,000 simultaneous fans|Unavailable|Design exercise only. Performance evidence stops at 50 concurrent sockets.|

## Required endpoints

The [wire reference](ARCHITECTURE.md) documents request bodies, responses and failure codes. Use `demo` for `:id`.

|Routes|Verification|
|---|---|
|GET /api/health · GET /api/matches · GET /api/matches/:id/balls?since=seq|Public health, snapshot, history, invalid cursor and missing match. Local 500-row pagination and cycle bounds.|
|POST /api/auth/signup · POST /api/auth/login|Public success and failure cases, role enforcement.|
|GET /ws?matchId=demo&since=seq with WebSocket upgrade|Public WSS, ordered replay, live delivery and reconnect.|
|POST /api/matches/:id/predictions · GET /api/matches/:id/leaderboard|Public settlement, duplicates and invalid bucket. Local concurrency checks.|
|POST /api/matches/:id/chat · POST /api/matches/:id/ask|Public moderation, evidence checks and injection refusal.|
|POST /api/matches/:id/simulate|Public denial and local privileged success.|

The deployed stack uses React, Vite, TypeScript, plain CSS, native sockets, JWT, Workers AI and a SQLite Durable Object. Node, PostgreSQL, Redis, Groq and Argon2id are available in the alternative profile. Python, FastAPI, SQLAlchemy, Alembic, Tailwind and Pytest are not part of this implementation. TypeScript shares the scoring reducer and contracts across the browser and both backends.
