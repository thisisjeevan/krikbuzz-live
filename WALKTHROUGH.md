# Krikbuzz Live · Two-minute technical walkthrough

[Open the stadium](https://krikbuzz-live.krikbuzz-stadium.workers.dev) · [Health](https://krikbuzz-live.krikbuzz-stadium.workers.dev/api/health) · [Test results](PERFORMANCE.md) · [Feature status](ACCEPTANCE.md)

### 1. Start with the public match

Open the site signed out. Switch from Broadcast to Tactical and replay a delivery. The scoreboard keeps following the current match. Cloudflare serves the React and Three.js assets. The Worker checks the origin and routes HTTPS and WSS to one named MatchRoom Durable Object. Its SQLite log and durable alarm keep the match running without an open browser. A 2.4-second deadline gives some margin for scheduling delays.

### 2. Show recovery

Toggle offline in browser developer tools for about ten seconds, then reconnect. The browser saves the last applied sequence with the current cycle. If that cursor is 120, it asks for events after 120. The room sends a replay marker, ordered batches of at most 128 and a live marker once caught up. New arrivals join the same durable log. Duplicate sequences are ignored and gaps trigger reconnect. A checkpoint every 32 deliveries limits the extra decoding needed to rebuild a state.

### 3. Explain the analyst

Ask “Top scorer?” The answer covers the **current innings**. In a chase it ranks the chasing side. Inspect the evidence range under the answer. Granite classifies the question and code computes the numbers from a committed snapshot. The three shortcuts have fixed meanings even when the classifier guesses wrong. The socket publishes the ball first. Commentary uses validated wording for selected events and an engine line for every other delivery. Chat passes local policy checks and moderation before storage.

### 4. Explain a prediction race

Choose a bucket under Predictions. Two simultaneous requests from the same fan cannot create two picks. After authentication the room checks the current window and inserts synchronously under a unique key spanning cycle, innings, over and fan. One insert wins and a duplicate receives 409. The first delivery locks that over even if it is a wide. The scoring transaction settles the over at 10, 3 or 0 points. Unfinished overs are void. The alternative PostgreSQL profile serializes writers with a row lock.

### 5. Scale the design to 100,000 fans

The current proof is 50 sockets. At 100,000 viewers and one ball per 2.4 seconds, the broadcaster would average about 41,700 ball sends per second, with a burst of 100,000 each tick. Commentary and reconnects add more work. One room is the bottleneck.

Keep one sequencer per match. Publish each committed event once to regional fan-out shards and let each shard own a subset of sockets. Cache snapshots and replay pages, distribute compact deltas, add reconnect jitter and cap each slow consumer’s backlog. Partition prediction intake by fan with authoritative over-close ordering, then aggregate the leaderboard. Separate AI and chat queues from scoring. Test reconnect storms, shard loss, p99 latency and cost before rollout. This scale has no verified ₹0 deployment.
