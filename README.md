# MarketPulse

**MarketPulse** is a B2B sales and marketing intelligence platform prototype built as a modular monolith with MongoDB, Mongoose, Express, React, and Node.js. Stage 8 delivers authenticated, persisted workflows for Accounts, Contacts, Tasks, and manually logged activity, with operational dashboard counts.

> **Stage 8 implementation status:** the code, automated suites, and production frontend build are complete. The read-only legacy-data preflight has not been run. It now refuses remote targets, requires an explicitly confirmed local target, and only reads projected fields. Review its report before deployment; incompatible records require a separate human decision and any approved migration. Original requirements/interviewer and architecture documents were unavailable, so complete requirements traceability cannot be claimed.

## Contents

- [Feature status](#feature-status)
- [Architecture](#architecture)
- [Business rules](#business-rules)
- [API](#api)
- [Security](#security)
- [Getting started](#getting-started)
- [Stage 12 verification](#stage-12-verification)
- [Database preflight](#database-preflight)
- [Testing and verification](#testing-and-verification)
- [Accessibility and limitations](#accessibility-and-limitations)
- [Roadmap](#roadmap)

## Feature status

| Area | Current implementation | Status |
|---|---|---|
| Authentication | Password login, Mongo-backed sessions, CSRF and origin checks, protected routes | Implemented in Stage 7 |
| Accounts | Search/filter, create/edit, optional active-user owner, duplicate warnings, archive/restore, detail timeline | Implemented; Mongo-backed |
| Contacts | Search/filter, create/edit, lifecycle, required Account and optional owner, same-Account email warnings, archive/restore, detail timeline | Implemented; Mongo-backed |
| Tasks | Search/filter, assignee, optional Account/Contact, due date and priority, completion time, archive/restore | Implemented; Mongo-backed |
| Activity | Global activity feed and Account/Contact timelines; manual note/call/email/meeting entries | Implemented; append-only |
| Overview | Persisted active Account/Contact counts and open/overdue Task counts | Implemented |
| Global search | Authenticated cross-entity search for active Accounts, Contacts, and Tasks | Implemented in Stage 9 |
| Data safety | Read-only legacy-data preflight command | Implemented; live project-DB run outstanding |
| Intent scoring, campaign membership/delivery, persistent notifications, AI and advanced automation/analytics | Deferred | Not part of Stage 8 |

## Architecture

The Express application mounts modular business routers and services under `/api/v1`; Mongoose models remain the persistence layer. The frontend uses same-origin relative API requests and the existing authenticated session. The API derives the acting user from the authenticated session. Business access is single-organization and role-neutral: any authenticated active user may view and mutate business records and assign records to any active user. This does not add tenant isolation or owner-level privacy or RBAC.

Modules: `accounts`, `contacts`, `tasks`, `activity`, `users` (assignable-user lookup), and `overview`. Shared request validation and response helpers live under `src/modules/business`. Existing health, auth, and model behavior is preserved.

In development, Vite serves the React application and proxies `/api` requests to the local Express API. In production, Express serves frontend assets only from the fixed `dist` directory and handles the API under the same origin. Unknown `/api` paths remain API errors; non-API browser navigation falls back to the SPA entry point for GET/HEAD requests. The project root is not served as static content.

## Business rules

- Account lifecycle: `prospect`, `qualified`, `customer`, `inactive`. Contact lifecycle: `lead`, `qualified`, `customer`, `inactive`. Task status: `open`, `in_progress`, `completed`, `cancelled`; priorities: `low`, `normal`, `high`.
- Account and Contact owners are optional. Task assignee is required. Assignments must reference an active user. Any active authenticated user may assign or reassign to any active user.
- Lead is a Contact lifecycle value, not a separate collection. Contact email is not globally unique. Duplicate warnings do not block creation: Account normalized name or website; Contact normalized email within its Account.
- Activities support `note`, `call`, `email`, and `meeting`; they require a short summary, permit bounded optional details, and default `occurredAt` to now. At least one Account or Contact target is required. When both are supplied, the Contact must belong to that Account. Logging an email/call does not send it. Activity entries are append-only and record the session actor.
- Account timelines include direct Account activity and activity attached to its Contacts. Contact timelines include only activity for that Contact.
- Task Account/Contact references are optional; when both are set they must agree. Completing a Task sets `completedAt`; reopening or cancelling clears it.
- Accounts, Contacts, and Tasks are archived/restored, not hard-deleted. Default lists exclude archived records. Archive retains relationships and does not cascade. New assignments/relationships cannot target archived records. Restore is available.
- The overview counts persisted, non-archived Accounts and Contacts, open/in-progress Tasks, and overdue open/in-progress Tasks.

## API

Base path: `/api/v1`. All business endpoints require an authenticated active session. All writes require the existing trusted-origin and CSRF checks. List endpoints use bounded pagination and search and exclude archived records by default; `includeArchived=true` includes them.

| Method | Path | Purpose |
|---|---|---|
| `GET`, `POST` | `/accounts` | List/filter and create Accounts |
| `GET`, `PATCH` | `/accounts/:id` | Read and update Account |
| `POST` | `/accounts/:id/archive`, `/accounts/:id/restore` | Archive or restore Account |
| `GET`, `POST` | `/accounts/:id/activity` | Account timeline and manual activity creation |
| `GET`, `POST` | `/contacts` | List/filter and create Contacts |
| `GET`, `PATCH` | `/contacts/:id` | Read and update Contact |
| `POST` | `/contacts/:id/archive`, `/contacts/:id/restore` | Archive or restore Contact |
| `GET`, `POST` | `/contacts/:id/activity` | Contact timeline and manual activity creation |
| `GET`, `POST` | `/tasks` | List/filter and create Tasks |
| `GET`, `PATCH` | `/tasks/:id` | Read and update Task |
| `POST` | `/tasks/:id/archive`, `/tasks/:id/restore` | Archive or restore Task |
| `GET` | `/activity` | Paginated global activity feed; supports event-type and summary search filters |
| `GET` | `/users/assignable` | Search active users for assignment selectors |
| `GET` | `/overview/summary` | Persisted operational counts |
| `GET` | `/search?q=...` | Cross-entity search across active Accounts, Contacts, and Tasks |
| Existing | `/health/*`, `/auth/*` | Health and authentication endpoints |

Mutations accept allowlisted JSON fields; client-supplied actor identity is ignored. There are no hard-delete endpoints. The global `/activity` feed does not accept Account or Contact target filters; use `/accounts/:id/activity` or `/contacts/:id/activity` for the approved target-specific timeline behavior.

### Global search

The authenticated `GET /api/v1/search?q=...` endpoint accepts a trimmed query from 2 through 100 characters. It searches Account name, website, and industry; Contact first name, last name, email, and job title; and Task title. Results use a shared `{ type, id, title, subtitle }` shape. Each entity query returns at most five matches, so one search returns no more than 15 results; archived records are excluded. Search queries use field projections, lean reads, and a one-second MongoDB execution limit. They use escaped case-insensitive regular expressions rather than a text index, so very large collections may need a separately reviewed indexing strategy. The frontend debounces input and supports keyboard selection. Account and Contact results open their detail pages; Task results open a read-only task detail page.

## Security

Stage 8 uses Stage 7 session authentication and existing CSRF/origin defenses for state-changing routes. The API derives activity creator/task creator from the authenticated user and validates active assignees, Accounts, Contacts, and relationship consistency. The User role field grants no permissions. Error responses use the existing centralized handling; list/search inputs and payloads are bounded. Activity has no update/delete route.

Sessions are stored in MongoDB. Production session cookies are Secure, HttpOnly, SameSite=Lax, scoped to `/`, and use the `__Host-` prefix; production also requires an HTTPS `APP_ORIGIN`. State-changing routes validate the trusted origin and a session-bound CSRF token. Helmet and centralized error handling are enabled. These controls do not replace authorization: the product remains single-organization with no tenant boundary, owner-level privacy, or role-based permissions. Any active authenticated user can access shared business records. Do not use real customer data.

Review the actual deployment's trusted-origin/proxy configuration and the preflight report before deployment.

## Getting started

Requirements: Node.js `>=20.19.0`, npm, and MongoDB. Install dependencies with `npm install`. Configure `.env` from `.env.example` with a safe MongoDB URI, session secret, and application origin. Start the API with `npm start`; it connects to MongoDB before listening. Provision an initial operator-created user with `npm run auth:provision-user`. Start the frontend separately using `npm run frontend:dev`. Vite proxies `/api` to the local API. Do not use production data for tests or preflight.

## Production mode

Production mode serves the frontend and API from one origin. Set the existing `NODE_ENV` to `production`, configure `APP_ORIGIN` to the HTTPS application origin, and provide `MONGODB_URI` and a `SESSION_SECRET` of at least 32 bytes. Set `TRUST_PROXY_HOPS` to match the actual reverse-proxy topology; do not guess this value. `PORT` uses the existing default when not supplied. The backend connects to MongoDB before listening, and authentication sessions are stored in MongoDB.

Build the frontend before starting the production server. Vite writes the bundle to `dist` and replaces that directory's previous contents (`emptyOutDir` is enabled):

```sh
npm run frontend:build
npm start
```

The build output in `dist` is served by Express only when `NODE_ENV=production`. The `start` script loads the local `.env` file; hosted startup with platform-injected environment variables has not been verified. Production mode requires `MONGODB_URI`, a `SESSION_SECRET` of at least 32 bytes, an HTTPS `APP_ORIGIN`, and a suitable `PORT`; configure `TRUST_PROXY_HOPS` only to match the actual proxy topology. The build and isolated local runtime have been verified as described under [Stage 12 verification](#stage-12-verification). This does not establish deployment readiness.

For a future portfolio deployment, the recommended pattern is one Node/Express service for the frontend and API, plus a separately managed MongoDB database restricted to that service. This preserves the same-origin session and API design. It is a recommendation only; hosting, secrets, database access, and recovery have not been configured or verified.

Health endpoints are `/api/v1/health/live` (process liveness) and `/api/v1/health/ready` (MongoDB connection state only). Readiness does not verify a full business request or all session-store operations.

## Stage 12 verification

**Verified:** the Vite production build completed; focused production routing tests passed 4/4; focused backend tests passed 63; frontend tests passed 18; isolated business and authentication integration tests passed 1 each. Production-mode startup was checked with an isolated temporary MongoDB instance, including liveness/readiness responses, built assets, SPA navigation, API 404 behavior, and security/error responses. These checks did not use an existing database or call an AI provider.

**Partially verified:** production-mode startup and HTTP health/routing behavior were checked locally, but the production Secure-cookie behavior prevented completing a browser-style authenticated flow. HTTPS reverse-proxy behavior was not verified.

**Not verified:** public hosting or deployment, DNS/TLS configuration, hosted startup, backup/restore, monitoring/alerting, and recovery procedures. No deployment readiness is claimed. Use synthetic data in an isolated database for demonstrations. The absence of tenant and owner-level authorization makes this prototype unsuitable for real customer data.

## Database preflight

Before rollout against a database containing existing records, configure `MONGODB_URI` to a local MarketPulse development database and run from PowerShell:

```sh
$env:NODE_ENV = "development"
$env:MONGODB_URI = "mongodb://127.0.0.1:27017/marketpulse?directConnection=true"
npm run stage8:preflight
```

The script accepts only `NODE_ENV=development`, a single loopback host (`localhost`, IPv4 `127.0.0.0/8`, or IPv6 `::1`), one of the approved database names (`marketpulse`, `marketpulse_local`, `marketpulse_dev`, or `marketpulse_development`), and `directConnection=true`. It rejects SRV, remote, multi-host, ambiguous, malformed, and unsupported URI configurations before connecting. It prints only the sanitized host and database name, then requires typing `READ ONLY <host>:<port>/<database>` exactly before it connects. `directConnection=true` prevents MongoDB topology discovery from redirecting the client to remote replica-set members.

The script lists collection names and runs bounded, read-only aggregation pipelines for `accounts`, `contacts`, and `tasks`, with lookups into `users`. It returns counts only and projects only lifecycle/status, normalized Account duplicate keys, and relationship/user reference fields needed for compatibility checks. It does not return names, emails, phone numbers, identifiers, or documents. Task Account and Contact references are optional and are checked only when supplied; Contacts require an Account. Existing archived Accounts and Contacts remain valid historical references because archive status is not used to classify dangling links. Task assignees are checked for missing/dangling references and inactive status; records whose referenced User lacks `isActive` are reported separately because the schema default does not prove a stored legacy value. Any required aggregation failure suppresses the complete report and returns a sanitized failure with compatibility undetermined. The scan performs no writes, mappings, index operations, or migration.

Loopback validation and `directConnection=true` prevent the MongoDB driver from using a remote replica-set member discovered through topology. This relies on the machine's `localhost` resolution and local routing; it cannot detect a local port forward, tunnel, proxy, or MongoDB process that itself forwards elsewhere. The local-only policy also does not prove that local data is non-sensitive; verify the selected local database before confirming. Aggregation work is bounded by `maxTimeMS` and has disk use disabled; very large collections may time out and require investigation rather than a partial report. Review findings; do not transform incompatible records or run a migration without separate approval. Mocked preflight tests have been run; live legacy compatibility remains unknown because no live preflight has been run.

## Testing and verification

Run the focused Stage 9 search tests without starting MongoDB or connecting to a database:

```sh
node --test test/search/search.service.test.js test/search/search.routes.test.js
npm run test:frontend
npm run frontend:build
```

The broader suites are:

```sh
npm test
npm run test:frontend
npm run frontend:build
```

Backend tests use Node's test runner and include API, schema, preflight, auth, and temporary-Mongo business workflow coverage. Frontend tests use Vitest/Testing Library. The build command produces the Vite production bundle. `npm run test:integration` runs the dedicated real-Mongo auth integration suite. The Stage 8 live legacy-data preflight is an operational check, not a migration and not substituted by synthetic tests.

## AI Account Brief (Stage 10)

The Account detail page can generate an on-demand brief for an active Account. Before each request, the user must review the disclosure and consent. The server sends OpenAI only the Account name, industry, company size, lifecycle status, and up to eight recent activity types, dates, and summaries. Email addresses, phone-like strings, HTTP/HTTPS URLs, `www`-prefixed domains, and bare domains with common suffixes are redacted before the 240-character summary limit is applied, including values that cross that truncation boundary. Suffix recognition is limited; this does not guarantee anonymization, and names or other identifying context may remain. Account IDs, descriptions, owner data, Contact fields, and activity details are excluded. Generated output is validated, labeled as AI-generated, and is not stored or written to CRM records.

AI provider requests are disabled by default. To prepare local configuration, set `OPENAI_API_KEY` on the server and optionally `OPENAI_MODEL` (default `gpt-5.4-mini`) and `AI_REQUEST_TIMEOUT_MS` (default 15000; allowed 1000–30000). The application makes no provider request unless `AI_PROVIDER_REQUESTS_ENABLED=true` is also set. Keep this flag false unless external provider transmission is separately authorized. Never put the API key in a frontend environment variable. Node’s built-in `fetch` is used; no provider SDK is required. The endpoint applies a per-user in-memory limit of five requests per 15 minutes and does not log prompts, responses, or credentials.

Safe focused verification that does not access MongoDB or call OpenAI:

```sh
node --test test/ai/*.test.js
npm run test:frontend
npm run frontend:build
```

Stage 11 verification for the redaction-boundary fix passed with `node --test test/ai/*.test.js test/search/*.test.js` (16 tests), `npm.cmd run test:frontend` (15 tests), and `node --check src/modules/ai/account-brief.service.js`. AI provider tests use a mocked fetch; no database connection or real provider request was made for this verification. The broader `npm test` suite includes database-backed suites and is not part of this safe AI feature verification.

Follow-up Stage 11 checks for common-suffix bare-domain redaction and Account Brief status retries passed with `node --test test/ai/account-brief.service.test.js` (7 tests), `npm.cmd run test:frontend -- frontend/src/components/AccountBrief.test.jsx` (6 tests), and `node --check src/modules/ai/account-brief.service.js`. These checks use stub data and mocked component API calls; they did not connect to MongoDB or call an AI provider. Bare-domain recognition uses a limited common-suffix list and does not guarantee anonymization.

## Accessibility and limitations

The UI uses shared forms, searchable relationship pickers, loading/empty/error states, confirmations for archive actions, keyboard-operable dialogs and global search, responsive layouts, and API-backed workflows. Automated tests/build establish functional implementation; manual visual, assistive technology, physical-device, and production deployment checks are separate verification steps and should not be inferred from automated results.

Original requirements/interviewer and architecture source documents were unavailable during this work. The repository's Stage 3 database design and approved Stage 8 decisions informed implementation; complete requirements traceability is not claimed. Stage 8 did not add automated lifecycle transitions, score calculation, campaign workflows, persistent notifications, AI, advanced analytics, or broad automation.

## Roadmap

The established numbering and names are preserved. Execution order previously placed Stage 6, then Stage 5, then Stage 7; Stages 9 and 10 have only the user-approved features recorded below, while Stage 11 and later remain deferred.

| Stage | Name | Status |
|---:|---|---|
| 1 | Requirement Analysis & Project Planning | Initial scope; original requirements document unavailable |
| 2 | System Architecture | Modular monolith/MERN reviewed provisionally; architecture document unavailable |
| 3 | Database Design | Documented; see `docs/database/stage-3-database-design.md` |
| 4 | Database Layer Implementation | Eight core models, constants, exports, schema tests |
| 5 | Frontend Planning & Development | Frontend implemented and extended for Stage 8 workflows |
| 6 | Backend API Foundation & Service Layer | API foundation and Stage 8 business services implemented |
| 7 | Authentication & Authorization | Authentication implemented; Stage 8 uses role-neutral authenticated access |
| 8 | Core Business Modules | Implementation and automated verification complete; live legacy-data preflight outstanding |
| 9 | Advanced Application Features | Cross-entity search implemented and accepted by the user; other advanced features remain deferred |
| 10 | AI Features | On-demand Account Brief implemented; provider requests remain disabled pending separate authorization |
| 11 | Integration & Quality Assurance | Stage 8 automated integration included; broader future-stage QA remains |
| 12 | Deployment & Interview Preparation | Deferred; not authorized in this work |

Stage 8 authorization does not approve work on Stages 9–12.
