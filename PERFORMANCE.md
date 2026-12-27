# Recorded checks · 26 December 2026

See [the Workers verification report](WORKERS.md) for the newer two-profile runs, measured alarm gaps, recovery probe and test methodology. The original baseline below used a fixed reconnect delay.


Windows build 10.0.26300, Intel Core i5-13420H, 12 logical CPUs. Node 24.16.0 client on the same host. Docker Desktop engine 29.6.2 with Linux containers, Node 24 bookworm-slim, PostgreSQL 16 Alpine and Redis 7 Alpine. The SQLite baseline used a native Node process. The provider was disabled during the load runs.

|Run|Start seq|Sockets|Live samples|Median ms|p95 ms|Max ms|Over 1 s|Missing|Duplicates|Recovered|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|SQLite baseline|6|50|500|17|98|133|0|0|0|100|
|Two Docker replicas|8|50|500|18|61|75|0|0|0|100|
|Two replicas after rebuild|156|50|500|36|62|66|0|0|0|100|

Each client requests the current sequence, receives ten new deliveries, closes for 5.3 seconds and reconnects from its last cursor. In the two-server configuration, 25 sockets connect to each replica. The measurement starts at the application's delivery timestamp immediately before SQL persistence and ends when the client parses the frame. It includes commit, fan-out and parsing. It excludes rendering. Percentiles use nearest rank. Replayed events are counted separately. Shared timestamps assume aligned clocks. These short local runs provide no Internet latency or sustained availability guarantee.

## Reproduce in PowerShell

Start the Compose scale profile as described in the README, using a disposable database. Then run the following.

```powershell
node tests/cluster.ts
$env:BASE='http://127.0.0.1:3100,http://127.0.0.1:3101'
$env:BALLS='10'
npm.cmd run load
```

The cluster probe signs up on one replica, observes the same fan's chat on the other through Redis, splits rate-limited requests across them and races two picks when the window is open. The load process exits unsuccessfully on timeouts, gaps, duplicates, insufficient recoveries or a latency above 1000 ms.

## Other evidence

- Ten Node tests passed, including 5,000 deliveries of accounting checks, an intentional lost publication, HTTP role boundaries, provider injection and idempotent settlement.
- Five Playwright tests passed in Chromium. Widths 1440, 820 and 390 covered stadium controls, lightweight mode, scorecard, analytics, account creation, chat and prediction submission. Two additional checks covered offline reload with catch-up and a simulated notification. Screenshots in docs come from the browser tests.
- A live Groq call returned a constrained commentary line, a top-scorer intent and an accepted neutral chat sample. A malformed provider response was tested separately with a fixture. No production quota, high-volume AI or live speech test was run.

- When the second Compose replica stopped, the surviving server moved from sequence 184 to 186 over 5.4 seconds.
