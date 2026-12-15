## Stage 5 - Frontend foundation

- Added a Vite and React frontend with responsive overview, accounts, contacts, intent signals, and tasks pages.
- Added reusable navigation, table, badge, avatar, and feedback components plus a demo-only data adapter.
- Kept business writes disconnected because the API exposed health checks only; documented frontend setup and demo limitations in README.

## Stage 7 - Authentication & Authorization

- Added Argon2id login, MongoDB-backed server sessions, session-bound CSRF checks, atomic MongoDB login throttling, authVersion revocation, and protected current-user/logout endpoints.
- Added React login/auth state/protected routes/logout and an interactive operator-only user provisioning command; no public registration or business permissions were added.
- Added mocked/backend/frontend tests and a real-MongoDB integration suite; the integration suite starts a temporary MongoDB 7.0.14 server when no disposable `MONGODB_TEST_URI` is configured.
- Verified session-store and rate-limit/database outage handling against the isolated MongoDB integration server after stopping it; requests fail closed with a generic `503` response.
- Updated README with actual authentication behavior, setup, environment, tests, deferred work, and roadmap status.
- Corrected mojibake in dashboard labels and indicators discovered during responsive browser verification.

## Stage 8 - Core Business Modules

- Implemented authenticated Accounts, Contacts, Tasks, and append-only manual Activity workflows with active-user assignment, approved lifecycle/status values, duplicate warnings, relationship validation, and archive/restore behavior.
- Replaced fixture-backed business pages with API-backed responsive workflows, searchable selectors, operational counts, Account/Contact timelines, loading/error/empty states, and archive/restore affordances.
- Added bounded API validation, session-derived actor identity, CSRF and trusted-origin checks for writes, active-user/reference checks, and isolated MongoDB business integration coverage.
- Added a read-only legacy-data preflight and updated README with actual scope, endpoint summary, setup, security, testing, deferrals, and requirements-traceability limitation.
- Clarified that global `GET /activity` filters by event type and summary search; target-specific activity is served by the Account and Contact timeline endpoints.
- Hardened the read-only legacy preflight to loopback MongoDB hosts only, require `directConnection=true` and exact typed target confirmation, and redact connection details. Added mocked safety tests; no live preflight was run.
- Automated backend/frontend verification and production frontend build pass. No live project database URI is configured, so legacy-data preflight has not run; review remains required before deployment. No data was migrated or transformed.
- Reworked Stage 8 legacy compatibility scanning to bounded count-only aggregations for Account/Contact/Task lifecycle and relationship integrity, with minimal projected fields and User reference checks. Missing legacy `User.isActive` values are reported separately rather than inferred active or inactive.
- Added isolated mocked coverage for aggregation shape, empty/missing collections, reference categories, URI/confirmation guards, read-only behavior, redaction, and atomic failure. Verified with `node --test test/database/stage8-preflight.test.js` (12 passed) and `node --check scripts/stage-8-preflight.js`. No database connection or live preflight was performed; legacy compatibility remains unknown.
- Corrected the README Contacts feature summary to state that an Account is required; Contact ownership remains optional.
- Corrected Activity page and timeline descriptions to reflect supported manual note, call, email, and meeting entries without implying web-event tracking.

## Stage 9 - Advanced Application Features

- Added authenticated cross-entity search for active Accounts, Contacts, and Tasks with bounded, projected queries, normalized results, keyboard navigation, and direct record navigation.
- Added focused service, route, frontend interaction, and API-client tests. No database-backed tests or migrations were run.
- User accepted the cross-entity search scope and its reported implementation/verification; no further Stage 9 feature was authorized.

## Stage 10 - AI Features

- Added an on-demand AI Account Brief for active Accounts with a bounded server-side Account/activity allowlist, email/phone/URL redaction, explicit per-generation disclosure and consent, and validated non-persistent output.
- Added a server-only OpenAI Responses API adapter with structured output, timeout/provider error handling, and a per-user in-memory rate limit. Provider calls are disabled unless explicitly enabled by server configuration; no real provider request was made.
- Added focused mocked backend and frontend tests and documented configuration, data handling, and safe verification. No database-backed test, migration, deployment, CRM mutation, or provider request was performed.

## Stage 11 - Integration & Quality Assurance

- Fixed AI Account Brief summary handling to redact email addresses, phone-like strings, and URLs before truncating summaries to 240 characters. Added regression coverage for email and phone values that cross the truncation boundary.
- Verified with `node --test test/ai/*.test.js test/search/*.test.js` (16 passed), `npm.cmd run test:frontend` (15 passed), and `node --check src/modules/ai/account-brief.service.js` (passed). AI provider behavior was tested with mocked fetch; no MongoDB connection or real OpenAI request was made. Frontend build and database-backed integration suites were not run.
- Extended summary redaction to cover bare domains with a conservative common-suffix list and paths, retaining redaction before truncation. Account Brief status-check failures now have a distinct retryable UI state; retrying only checks availability and does not generate a brief.
- Added focused tests for bare domains, paths, HTTP/HTTPS and `www` URLs, truncation-boundary domains, ordinary dotted-text false positives, and Account Brief status disabled/enabled/error/retry-success/retry-failure behavior. Verified with `node --test test/ai/account-brief.service.test.js` (7 passed), `npm.cmd run test:frontend -- frontend/src/components/AccountBrief.test.jsx` (6 passed), and `node --check src/modules/ai/account-brief.service.js` (passed). No database connection or provider request was made.

## Stage 12 - Deployment & Interview Preparation

- Added production-only Express serving for the Vite build in `dist`, with API routes taking precedence, API-style 404 responses for unknown `/api` paths, and a GET/HEAD SPA fallback. Development continues to use Vite.
- Added focused routing tests for static assets, SPA navigation, API 404s, outside-build file exposure attempts, non-GET requests, and development behavior. The focused suite passed (4/4); `node --check src/app.js` and `node --check src/server.js` passed.
- Built the frontend successfully with `npm.cmd run frontend:build`. Isolated production-mode runtime verification checked startup, liveness/readiness, built assets, SPA navigation, API 404 behavior, security probes, and generic error responses using a temporary MongoDB instance; the existing Windows MongoDB service was not used. A browser-style authenticated flow was not completed because production Secure-cookie behavior requires HTTPS.
- Focused backend verification passed (63 tests), frontend verification passed (18 tests), and isolated business and authentication integration tests passed (1 test each). Integration checks used temporary MongoDB instances and synthetic records; no external AI provider was called.
- Updated README verification status and limitations. No public deployment, hosted startup, HTTPS reverse-proxy behavior, backup/restore, monitoring, alerting, or recovery procedure has been verified. Tenant and owner-level authorization gaps remain; production readiness is not established, and real customer data must not be used.
