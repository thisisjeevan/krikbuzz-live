# AI usage

Codex was asked to implement and test both Krikbuzz Live directives. It authored the code and documentation. The challenge contract was inferred where examples were absent. No human review is implied.

1. Selected Node 24 native TypeScript execution, pg and SQLite with one shared migration. This reduces runtime setup and lets the browser import scoring types.

2. Implemented a seeded immutable delivery reducer, transactional head and server-side user lookup. Tests cover accounting and signup privilege escalation.

3. Implemented per-socket replay buffers, SQL recovery scan and a same-clock load probe. Socket test recovers a missed wake-up.

4. Used the match lock for picks and scoring, with -1 to identify void picks. Added bucket-edge, duplicate race and history checks.

5. Bound the model to intent selection and constrained phrasing. Tested hostile model output, prompt injection, policy rejection and five attempts per ten seconds with offline fixtures.

6. Generated original crests, procedural venue, orbit cameras, score panels and responsive navigation. Desktop and mobile browser flows passed. The initial model was unavailable. Confirmed commentary, intent and moderation on a small authorized Groq test with openai/gpt-oss-20b.

7. Tested the offline cache, reconnect and a synthetic service worker push. Real VAPID delivery and microphone hardware remain unverified. Two Docker servers passed the shared chat and picks probe.

8. Added negative tests, isolated test databases, checked the final container rebuild, inspected screenshots and wrote the operations guide. Local Groq tests used an authorized development key only for fictional provider probes. The Groq key remained local. The subsequent public release uses the Workers AI binding.

9. The Linux Headless Shell returned an empty notification list. Selected full Chromium for the CI test to exercise the same API used locally, keeping the assertion intact.

10. Full Chromium passed in CI. Docker exposed the app port before Node was ready, causing a reset on the first health probe. Added bounded startup retries and separated the cluster job from browser verification.

11. Added a local Cloudflare Workers profile, compact checkpoint storage and per-purpose AI budgets. Shared the scoring and grounded answer logic across runtimes. Tested local workerd restart, provider fixtures, offline reload and 50 sockets. Recorded initial timing failures and the timer-assisted correction in WORKERS.md. This initial emulator phase preceded the live checks below.

12. Verified the Free account and model catalog on 27 December 2026. Replaced unavailable Llama 3.2 3B with IBM Granite 4.0 H Micro. Eight direct inference calls with simulated match data consumed 2.45156 neurons. The first four exposed an unexpected choices array. Repeating the cases with the corrected parser verified factual commentary, score classification and both moderation outcomes. Integration fixtures cover both response formats.

13. Added production bindings, a read budget, persisted token totals and public verification probes. Separated browser tests that stay signed out from the opt-in test that creates one fan. Corrected a CI timing assumption after a fast runner restarted within the persisted ten-second chat limit. See PERFORMANCE.md for production usage.

14. Verified genuine Granite commentary and SQL-grounded answers on the HTTPS deployment. Corrected a top-scorer classification error, added shortcut regression tests and retested all three shortcuts. At ball 2,883 the room counted 29 commentary attempts, 11 analyst classifications and 2 moderation decisions, consuming 20.2811 neurons. Twenty-five saved lines passed the commentary validator. Account preflight consumed another 2.4516 neurons. No production API key is sent to the browser. See PERFORMANCE.md for the independent account metrics and testing windows.

15. Rechecked the public analyst in cycle 14. With the first innings complete at sequence 3,236, its leader had 41. At sequence 3,244 the model classified the top-scorer question and the application returned the second-innings leader with 13 from six, citing sequences 3,237–3,244. Verified both batting cards from public history. Added a regression test covering absent, correct and conflicting model intents.

16. Evaluated commentary coverage offline against 36,050 seeded deliveries with the current prompt size and call limits. See [the budget study](WORKERS.md#commentary-coverage-study). No batch inference or new cloud resources were used. Production continues to label validated provider wording separately from deterministic lines.
