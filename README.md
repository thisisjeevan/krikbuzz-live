# Krikbuzz Live

[**Watch the live match**](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Health](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/health) · [Public verification](PERFORMANCE.md)

Open the stadium without signing in. Create a fan account for predictions and chat. The public service runs on Workers Free, one SQLite-backed Durable Object and Workers AI. [Setup, recovery and quota estimates](WORKERS.md) cover this deployment and local emulation. The Node, PostgreSQL and Redis instructions below describe the alternative profile.

Coastal Wolves meet Metro Falcons at Meridian Oval. Watch the simulated T20 without an account, rotate the 3D broadcast, select a delivery for replay, or follow the chase from the lightweight field view. Every cycle gets a new match number. The delivery cursor continues across cycles.

![Desktop stadium and commentary on Workers Free](docs/live-1440.png)

[Two-minute walkthrough](WALKTHROUGH.md) · [Mobile screenshot](docs/live-390.png) · [Architecture and API](ARCHITECTURE.md) · [Acceptance matrix](ACCEPTANCE.md) · [Test evidence](PERFORMANCE.md) · [AI usage](AI_USAGE_LOG.md)

## Verified scope

[The feature matrix](ACCEPTANCE.md) separates public results, local checks and unavailable features. The live feed covers every ball with a factual line. Granite supplies selected validated lines. [The batching study](WORKERS.md#commentary-coverage-study) explains the limits. Wicket push is unavailable on the public Worker. The 50-client Linux run met the one-second target. Two Windows runs recorded outliers.

## Run the alternative Node profile locally

Use Node 24.16 or a newer Node 24 release and npm. The server executes TypeScript directly and serves the Vite build on the same origin.

```sh
npm ci
npm run build
npm start
```

Open [the match centre](http://127.0.0.1:3000). Rebuild after changing the client. Without DATABASE_URL the development server creates demo.sqlite in the working directory. SQL migration 001 runs on startup. Local data survives restarts. Without a JWT secret, development sessions expire on restart.

**Accounts.** No preloaded fans, passwords or common admin credentials. Select Log in → Create account, choose a unique 2–24 character display name, enter an email and use an 8–128 character password. Test fixtures create disposable accounts. For administrative testing, register an account you control first. With trusted shell access to the same database, run `node server/admin.ts your-email@example.com admin`. In Compose use `docker compose exec app node server/admin.ts your-email@example.com admin`. Replace admin with fan to revoke access. Refresh the page to see the admin button in your profile. It advances one delivery without pausing the clock.

## Use the match centre

- **Live Match** shows the current score even during replay. Drag to orbit, zoom to inspect, or select Broadcast → Tactical or Lightweight. Pick a commentary entry to revisit its post-ball score and animation. Select Go live to resume. The scorecard tab has both innings once the chase starts.
- **Vision** explores past states with a delivery slider, over chart, wicket buttons, partnerships and a batter-filtered wagon wheel. Shot angles and distances are simulated. Select a shot to replay it.
- **Predictions** accepts one points-only pick for the next unstarted over. The profile aggregates exact hits, streak and points across cycles. Leaderboard rank is for the current cycle. An incomplete or unopened over at innings end is void.
- **Fan Zone** retains recent moderated messages. Without the model, try “Great shot!” or “Go Wolves!” Other text can be rejected while moderation is unavailable.
- **Ask the Match** accepts questions such as “Who is the leading wicket-taker?”, “Compare innings”, and “What is the required run rate?” **Top scorer means the current innings.** It ranks the batting side by runs, breaking ties by fewer balls faced. In the chase, first-innings batters are excluded. Answers show a delivery range. The optional microphone uses the browser speech API. Browser speech recognition may use a remote service.
- **Offline** keeps the last public cycle on that device after a successful visit. The browser can offer installation on HTTPS or localhost. Only the Node profile supports wicket subscriptions with opt-in and server keys.

## PostgreSQL and Redis

Copy .env.example to .env and set JWT_SECRET and POSTGRES_PASSWORD to separate random values. Generate each with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Hex avoids URL escaping in Compose. Keep .env private.

```sh
docker compose --profile scale up --build -d
docker compose ps
```

The two instances listen on loopback ports 3100 and 3101. Both share a named PostgreSQL volume and private Redis service. Omit the profile for one server. Use `docker compose --profile scale stop` to stop the stack. Use a dedicated test stack for probes because they register fans and post test messages.

|Setting|Purpose|
|---|---|
|DATABASE_URL|PostgreSQL connection string. Use a private database and verified TLS for remote connections. Compose supplies the internal URL.|
|REDIS_URL|Shared private Redis connection for immediate cross-server updates. Keep environments on separate Redis instances.|
|JWT_SECRET|Shared random signing secret, minimum 32 characters in production.|
|POSTGRES_PASSWORD|Compose database password. Set before creating the volume.|
|GROQ_API_KEY, GROQ_MODEL|Optional provider key and compatible model. Default openai/gpt-oss-20b. Compose passes the key. Use a dedicated key with usage limits.|
|VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT|Optional stable Web Push keys and contact URI such as a mailto address. Generate a pair privately with `npx web-push generate-vapid-keys`.|
|SEED|Default 73. Use the same integer on every server.|
|HOST, PORT|Local defaults 127.0.0.1 and 3000. The Docker image binds 0.0.0.0.|
|SQLITE_PATH|Optional single-instance development database path. Production requires explicit durable storage.|
|TRUST_PROXY_HOPS|Leave unset unless the app sits behind a fixed count of trusted proxies which replace incoming forwarding headers.|

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run e2e
node tests/cluster.ts
npm run load
```

The browser suite starts its own disposable server on 3094. CHROME_PATH can point to an existing Chromium executable. The cluster probe needs both Compose instances. The load probe defaults to port 3000. See [reproduction and results](PERFORMANCE.md) for two-server commands. With explicit provider authorization and GROQ_API_KEY set in the shell, run `node tests/provider.ts` in a development environment with no DATABASE_URL. This sends fictional match content to Groq and can incur usage charges. All other automated checks run without a model key when using the default test configuration.

## Public deployment on Workers Free

[Public stadium](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Room usage](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/usage) · [Workers runbook](WORKERS.md)

The Free deployment targets availability through 31 January 2027 within the documented traffic budget. Uptime and three-second alarm timing are best effort. The Worker uses native Workers AI with durable daily limits. No third-party key or database subscription is needed.

### Optional Node hosting instructions

This separate container profile can involve hosting charges. It is outside the free deployment.

1. Use an always-on container service with WebSocket upgrades, persistent PostgreSQL and Redis. On Railway connect this repository to a Dockerfile service, add the two databases and reference their private connection strings through DATABASE_URL and REDIS_URL. Supply JWT_SECRET in the service secret store. Set the optional AI and push variables there separately.
2. Route a public HTTPS domain to the injected PORT, preserve Host and forward /ws upgrades with an idle timeout over 45 seconds. Keep at least one replica running, disable scale-to-zero and check the account budget and expiry cover the evaluation period. Enable daily backups. Keep credentials and database ports private.
3. Check /api/health twice at least three seconds apart. Confirm seq increases, open the public URL in a signed-out browser, test registration and verify ordered reconnect. Repeat the 50-client probe from a time-synchronized machine. Monitor failed health checks, cursor age, disk use, model quota and WebSocket disconnects through the evaluation date.
4. Use rolling releases against the same database. Restore the previous image if health fails. Back up before applying any future schema change. The current repeatable migration only creates missing objects.

## Scope and limitations

The API follows the two supplied directives. No external grader schema was provided. The simulator models one match with alternating innings, a fixed five-bowler rotation, bowled wickets and single-run extras. It omits byes, run-outs, super overs, rain rules and bat runs on a no-ball. The stadium uses original procedural geometry and stylized movement. It is not measured ball tracking. The separate 3D chunk is about 261 kB gzipped.

Production uses Workers AI. The alternative Groq integration was tested with a small live sample. The default local app uses deterministic commentary, statistics and conservative chat filters without a key. Three recap facts come from the reducer and the model can order them. Speech hardware, an actual remote push delivery, OS installation and large-scale Internet performance remain unverified. The service worker test uses a synthetic push. There is no password reset, account verification or abuse review console. Check account quotas before increasing traffic or retention.
