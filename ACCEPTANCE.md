# Delivery plan and verification matrix

The two supplied directives define this baseline. No separate official JSON examples or grader were included. Field choices beyond the supplied paths, since cursor, answer and bucket strings require external confirmation.

|Phase|Requirement|Check|
|---|---|---|
|1|Portable SQL schema and typed runtime|Apply migration twice|
|2|Public demo, roles, auth, deterministic T20|Scoring and API tests|
|3|Durable fan-out, reconnect, ordered replay|Socket tests and measured load|
|4|Next over locks, points and ranks|Races and settlement fixtures|
|5|Moderation, commentary, Q&A and recap|Policy, evidence and provider tests|
|6|Responsive stadium, analysis and account flows|Playwright desktop and mobile|
|7|Offline, voice, push and two processes|Browser and integration checks|
|8|Repository, CI, public availability and performance|Build, report and verify endpoints|

Use a single Node 24 TypeScript service with React. Serialize writes on a match row, append a delivery with its post-ball state, and maintain the head in the same transaction. Use separate tables for fans, predictions, messages, comments and push endpoints. Redis carries wake-ups between instances. SQL owns the cursor and rate window. Local SQLite allows immediate evaluation without Docker.


See PERFORMANCE.md for executed checks, README.md for deployment status and ARCHITECTURE.md for the implemented wire shapes. The remaining acceptance gaps are a hosted URL, availability through the evaluation period, provider-delivered browser push, physical microphone and installed-app verification.

Local Workers verification and its outstanding account and live-service checks are documented in [WORKERS.md](WORKERS.md). The local-only instruction supersedes public deployment for this evaluation.
