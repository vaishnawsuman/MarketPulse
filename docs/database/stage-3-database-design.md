# MarketPulse — Stage 3 Database Design Specification

**Status:** Proposed, awaiting human review  
**Scope:** MongoDB/Mongoose data model for the provisional MVP. This document specifies the database design; it does not implement models, services, connection code, or migrations.

## 1. Repository inspection and evidence

The repository was inspected before preparing this specification. The available top-level files were:

| File | Observed state |
|---|---|
| `README.md` | Empty (0 bytes) |
| `Baseline.md` | Empty (0 bytes) |
| `changelog.md` | Empty (0 bytes) |
| `Agents.md` | Empty (0 bytes) |

The repository file listing contained no Stage 1 requirements, Stage 2 architecture document, package manifest, application source, existing models, or `docs` directory. Thus there was no repository implementation or detailed architecture to verify. The project context supplied in the conversation establishes that Stage 1 was accepted with limitations, Stage 2 was provisionally accepted, and Stage 3 was approved with documented assumptions. A prior Stage 3 report is present in conversation context, but this document is a new specification and is not claimed to reproduce that report verbatim.

The design below uses the confirmed project context and previously stated scoring values. It labels recommended choices as proposals wherever the source material does not establish them.

## 2. Source-of-truth categories

### Confirmed

- MongoDB with Mongoose is the persistence stack; the application architecture is a modular monolith.
- The established core collections are `users`, `accounts`, `contacts`, `activityEvents`, `intentScores`, `campaigns`, `tasks`, and `notifications`.
- Activity events are append-only; intent scores are a current-score read model.
- In-app notifications persist and belong to their intended user.
- Dashboard analytics should derive primarily from application data; no analytics-specific duplicate collection is established.
- Score values and tiers are fixed as specified in §8.
- Repeat-visit semantics, deduplication, attribution, score target, decay, and recalculation behavior are unresolved.

### Proposed

- Use MongoDB `ObjectId` references for independently managed entities, with bounded embedded values only for small score breakdowns.
- Treat `contacts` as the person record and represent lead lifecycle through a field, subject to confirmation that leads are not a distinct entity.
- Use a one-organization MVP boundary unless multi-tenant support is approved before implementation.
- Keep one current `intentScores` document for each scored target, with a polymorphic target key.

### Unresolved

- Tenant boundary and corresponding data isolation policy.
- User roles, permissions, and record visibility rules.
- Whether a lead is a contact lifecycle state or a separate entity.
- Whether scores target contacts, accounts, or both, and how events roll up between them.
- Repeat-visit, idempotency/deduplication, attribution, decay, and recalculation rules.
- Campaign audience membership/delivery requirements and personal-data retention policy.

### Deferred

- Campaign delivery, notification delivery mechanisms, background processing, and external integrations.
- Score history/audit snapshots beyond the current score read model.
- A dedicated audit-log collection, analytics warehouse, and event-retention automation unless requirements establish their need.

## 3. Collection inventory

| Collection | Purpose / relationships | Status and rationale |
|---|---|---|
| `users` | Team identities; owners/assignees and notification recipients | Core. Authentication and assignment require independently managed user records. |
| `accounts` | Company records; parent of contacts and related operational records | Core. Company lifecycle is independent. |
| `contacts` | People associated with accounts; proposed to include leads | Core. People have identity and assignment independent of their account. |
| `activityEvents` | Immutable web/conversion events associated with a known account/contact or anonymous visitor | Core. Event volume and retention differ from parent records; embedding an unbounded event list is unsafe. |
| `intentScores` | Current score projection for an account or contact | Core. Separates dashboard reads from event history. One document per target, not a history collection. |
| `campaigns` | Campaign metadata and lifecycle | Core. No recipient membership behavior is established. |
| `tasks` | Assigned work, optionally related to an account/contact | Core. Independent status, due date, and assignment lifecycle. |
| `notifications` | Persistent per-user in-app messages with individual read state | Core. Separate documents support recipient-specific read state and inbox queries. |
| `campaignMembers` | Many-to-many campaign/contact membership and per-recipient state | **Not included in the proposed MVP.** No approved audience-membership requirement was found. Reconsider only if campaign targeting/status is confirmed. |

No additional collection is proposed. Dashboard figures can be derived from these collections and the current score projection.

## 4. Field-level schema specifications

Types below use BSON/Mongoose terminology. `R` means required; `O` means optional. Unless otherwise specified, Mongoose timestamps (`createdAt`, `updatedAt`) are enabled. Proposed enums are recommendations, not confirmed business requirements. All strings should have practical maximum lengths and be trimmed where appropriate.

### 4.1 `users`

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `name` | String | R | Trim, non-empty, bounded length. |
| `email` | String | R | Trim and lowercase before storage; valid email format; unique index. |
| `passwordHash` | String | R | Hash only; exclude from ordinary query selection and response serialization. Never accept a plaintext password as a stored field. |
| `role` | String | R | Role vocabulary and permissions are unresolved. Validate against an approved enum before production; do not invent access rights. |
| `isActive` | Boolean | R | Proposed default `true`; deactivation blocks authentication at the application layer. |
| `lastLoginAt` | Date | O | Updated by authentication flow, outside this database-only stage. |
| `createdAt`, `updatedAt` | Date | R | Mongoose timestamps. |

### 4.2 `accounts`

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `name` | String | R | Trim, non-empty, bounded length. |
| `website` | String | O | Validate URL/hostname and normalize consistently. Do not assume uniqueness. |
| `industry` | String | O | Free text until a controlled industry taxonomy is approved. |
| `size` | String | O | Size bands are unresolved; no enum should be asserted yet. |
| `status` | String | R | Lifecycle values unresolved. Proposed values may be `prospect`, `customer`, `inactive`, pending approval. |
| `ownerUserId` | ObjectId ref `User` | O | Assigned representative; existence and authorization checked by service. |
| `description` | String | O | Plain text, bounded length; avoid sensitive notes. |
| `archivedAt` | Date | O | Missing/null means not archived. Archive policy is proposed; no hard-delete policy is confirmed. |
| `createdAt`, `updatedAt` | Date | R | Mongoose timestamps. |

### 4.3 `contacts`

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `accountId` | ObjectId ref `Account` | R | Required parent account under the proposed model. Verify existence. |
| `firstName` | String | R | Trim, non-empty, bounded length. |
| `lastName` | String | R | Trim, non-empty, bounded length. |
| `email` | String | O | Normalize lowercase; validate format. Uniqueness policy unresolved; do not impose global uniqueness. |
| `phone` | String | O | Bounded string; normalize only with an approved format policy. Personal data; restrict access. |
| `jobTitle` | String | O | Bounded string. |
| `lifecycleStage` | String | R | Proposed lead/contact lifecycle field. Values such as `lead`, `qualified`, `customer`, `inactive` need approval and depend on lead modeling decision. |
| `ownerUserId` | ObjectId ref `User` | O | Assigned representative; validate existence and authorization in service. |
| `archivedAt` | Date | O | Proposed soft archive marker; missing/null means active. |
| `createdAt`, `updatedAt` | Date | R | Mongoose timestamps. |

### 4.4 `activityEvents`

Events are append-only. No unbounded event array is embedded on accounts or contacts.

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `eventType` | String enum | R | Confirmed event vocabulary: `homepage_visit`, `product_page_visit`, `pricing_page_visit`, `brochure_download`, `contact_form_submission`. |
| `occurredAt` | Date | R | Event occurrence time, distinct from document creation time. Validate plausible bounds at application boundary. |
| `accountId` | ObjectId ref `Account` | O | Optional until attribution policy resolves. |
| `contactId` | ObjectId ref `Contact` | O | Optional until identity policy resolves. |
| `anonymousVisitorId` | String | O | Pseudonymous identifier only if approved; avoid embedding raw PII. |
| `pageUrl` | String | O | Validate scheme/length; strip or reject sensitive query parameters. |
| `source` | String | O | Channel/source label; controlled vocabulary only if reporting requires it. |
| `metadata` | Map of bounded primitive values / Mixed | O | Prefer allowlisted fields; bound document size and keys; never persist arbitrary request bodies. |
| `createdAt` | Date | R | Mongoose creation timestamp. `updatedAt` is disabled or treated as immutable because events are append-only. |

The event’s applicable base points are derived from `eventType` using shared constants. Persisting `pointsApplied` is a proposal only: it can aid auditability but risks stale historical values if scoring rules change. If included, treat it as an ingestion snapshot, never as client-authoritative input. A trusted source event ID/deduplication key is also unresolved and should not be added as a required field until its source and semantics are defined.

Cross-field requirement: event identity/attribution must be defined. The schema can permit zero or more of `accountId`, `contactId`, and `anonymousVisitorId` while policy is unresolved, but a service must enforce the approved combination. MongoDB does not enforce ref existence.

### 4.5 `intentScores`

One current-score document per target; no historical snapshots in the MVP.

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `targetType` | String enum | R | Proposed values: `account`, `contact`; score target remains unresolved. |
| `targetId` | ObjectId | R | Polymorphic reference resolved by `targetType`; validate referenced collection in service. |
| `score` | Number | R | Default `0`; integer in inclusive range 0–100. Derived only; never trust client-submitted totals. |
| `tier` | String enum | R | Values `low`, `medium`, `high`; must match score thresholds. |
| `scoringVersion` | Number | R | Proposed default `1`; increment only when a scoring definition is approved and changed. |
| `calculatedAt` | Date | R | Time current projection was calculated. |
| `eventCount` | Number | O | Non-negative integer; optional operational summary. |
| `scoreBreakdown` | Map/Object | O | Small aggregate by event type; bounded size. No unbounded event ID array. |
| `createdAt`, `updatedAt` | Date | R | Mongoose timestamps; updates reflect projection refresh. |

Unique compound index `(targetType, targetId)` enforces a single current projection per target. Tier consistency is validated by shared scoring logic and schema validation where feasible.

### 4.6 `campaigns`

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `name` | String | R | Trim, non-empty, bounded length. |
| `description` | String | O | Bounded plain text. |
| `status` | String | R | Campaign lifecycle is not confirmed. Proposed values: `draft`, `active`, `paused`, `completed`, `archived`. |
| `channel` | String | O | No fixed enum until supported channels are established. |
| `startAt` | Date | O | If both dates supplied, must not be later than `endAt`. |
| `endAt` | Date | O | Date-order validation. |
| `createdByUserId` | ObjectId ref `User` | R | Actor reference; verify existence. |
| `archivedAt` | Date | O | Optional soft archival marker. |
| `createdAt`, `updatedAt` | Date | R | Mongoose timestamps. |

No recipients, sends, or delivery status fields are specified because campaign delivery and membership requirements are not established.

### 4.7 `tasks`

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `title` | String | R | Trim, non-empty, bounded length. |
| `description` | String | O | Bounded plain text. |
| `status` | String | R | Proposed enum: `open`, `in_progress`, `completed`, `cancelled`; requires approval. |
| `priority` | String | O | Proposed enum: `low`, `normal`, `high`; omit or approve before enforcing. |
| `dueAt` | Date | O | No restriction that due date must be in future. |
| `assignedToUserId` | ObjectId ref `User` | O | Assignee; verify existence and permission. |
| `createdByUserId` | ObjectId ref `User` | R | Creator/actor. |
| `accountId` | ObjectId ref `Account` | O | Related account. |
| `contactId` | ObjectId ref `Contact` | O | Related contact. If both contact and account are set, service verifies the contact belongs to that account. |
| `completedAt` | Date | O | Set/cleared according to an approved status transition policy. |
| `archivedAt` | Date | O | Optional archive marker; lifecycle policy to confirm. |
| `createdAt`, `updatedAt` | Date | R | Mongoose timestamps. |

### 4.8 `notifications`

| Field | Type | R/O | Default / validation / notes |
|---|---|---:|---|
| `userId` | ObjectId ref `User` | R | Intended recipient; required. |
| `type` | String | R | Application-defined notification kind; central controlled vocabulary should be approved. |
| `title` | String | R | Bounded plain text. |
| `body` | String | O | Bounded plain text; minimize personal/sensitive details. |
| `readAt` | Date | O | Missing/null means unread. |
| `relatedEntityType` | String enum | O | Proposed values: `account`, `contact`, `task`, `campaign`; only supported targets should be allowed. |
| `relatedEntityId` | ObjectId | O | Polymorphic reference; validate existence when provided. |
| `expiresAt` | Date | O | Do not set a TTL without an approved retention policy. |
| `createdAt` | Date | R | Creation timestamp; `updatedAt` unnecessary unless notification content is editable. |

## 5. Relationship and reference design

- One `Account` has many `Contacts`; each proposed `Contact` belongs to one account.
- A `User` may own many accounts and contacts; assignments are references, not embedded user snapshots.
- Accounts and contacts may have many activity events. Activity can remain anonymous until identity resolution is approved.
- Each scored account/contact has at most one current `IntentScore` through the unique polymorphic target key.
- A campaign may exist without recipients. A campaign-to-contact many-to-many relation is not part of this MVP proposal because no such requirement was confirmed.
- A task may refer to an account, contact, or both; if both, service validation checks consistency.
- A user has many notifications; each notification has exactly one recipient and individual read state.

References are appropriate for records with independent lifecycles, growing cardinality, or shared access. Embed only bounded values such as a small score breakdown. Mongoose `ref` and `populate()` aid retrieval but do not create foreign keys or enforce existence. Services must validate references and cross-document rules on writes. Avoid broad/deep population; use explicit projections, especially for users.

**Deletion and orphan policy (proposal):** soft archive accounts, contacts, campaigns, and tasks when historical reporting or references should remain. Do not cascade-delete event history by default. Define privacy-driven hard deletion/anonymization and event retention separately. When a referenced record is deleted or anonymized, use an explicit service workflow to handle dependent records; do not assume MongoDB cascade behavior. User deactivation should generally preserve historical actor/assignee references.

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : owns
    USER ||--o{ CONTACT : owns
    ACCOUNT ||--o{ CONTACT : contains
    ACCOUNT ||--o{ ACTIVITY_EVENT : associated
    CONTACT ||--o{ ACTIVITY_EVENT : associated
    ACCOUNT ||--o{ TASK : related
    CONTACT ||--o{ TASK : related
    USER ||--o{ TASK : creates_or_assigned
    USER ||--o{ CAMPAIGN : creates
    USER ||--o{ NOTIFICATION : receives
    ACCOUNT ||--o| INTENT_SCORE : current_score
    CONTACT ||--o| INTENT_SCORE : current_score
```

The diagram shows logical references; actual MongoDB documents do not enforce these cardinalities.

## 6. Index strategy and query support

Index choices below are proposed from likely MVP queries. Confirm actual query shapes before adding low-value indexes. Each index consumes storage and adds write cost, especially on high-volume `activityEvents`.

| Collection / index | Purpose and query pattern | Notes |
|---|---|---|
| `users: { email: 1 }` unique | Exact normalized-email lookup for login and duplicate prevention | Required; resolve existing duplicate data before creating if data already exists. |
| `accounts: { archivedAt: 1, name: 1 }` | Active account listing sorted by name | Could use partial index on `{ archivedAt: null }` if archive representation/query is consistent. |
| `accounts: { ownerUserId: 1, archivedAt: 1, updatedAt: -1 }` | Owner’s accounts, newest updated first | Supports assignment view. |
| `contacts: { accountId: 1, archivedAt: 1, lastName: 1 }` | Contacts for an account | Account-scoped filtering and stable name ordering. |
| `contacts: { ownerUserId: 1, archivedAt: 1, updatedAt: -1 }` | Owner’s contact list | Assignment view. |
| `contacts: { email: 1 }` non-unique, optional | Find possible duplicate contacts | Add only if lookup is used; no uniqueness assumption. |
| `activityEvents: { accountId: 1, occurredAt: -1, _id: -1 }` | Account activity history with cursor pagination | High-value timeline query. |
| `activityEvents: { contactId: 1, occurredAt: -1, _id: -1 }` | Contact activity history | Add if contact timeline exists in MVP. |
| `intentScores: { targetType: 1, targetId: 1 }` unique | Fetch/upsert one current score per target | Core integrity index. |
| `intentScores: { tier: 1, score: -1, calculatedAt: -1 }` | Find/sort high-intent targets for dashboards | Return target type and ID, then resolve target records. |
| `campaigns: { status: 1, startAt: -1 }` | Campaign list filtered by status and date | Add if list UI uses this query; avoid indexing unused filters. |
| `tasks: { assignedToUserId: 1, status: 1, dueAt: 1 }` | Assigned open tasks ordered by due date | Main task inbox query. |
| `tasks: { accountId: 1, status: 1, dueAt: 1 }` | Tasks associated with an account | Add if account task panel is in MVP. |
| `notifications: { userId: 1, readAt: 1, createdAt: -1 }` | User unread/recent inbox | Supports per-user unread and newest-first views. |

No TTL index is proposed for events or notifications until retention is approved. No broad text index, geospatial index, or `campaignMembers` indexes are justified by confirmed requirements. Use cursor pagination for growing event history (sort by `occurredAt`, then `_id`) rather than deep `skip` pagination.

## 7. Validation and integrity

### Schema/database-level constraints

- Required fields, BSON types, enum membership once approved, string bounds, numeric bounds, and basic date comparisons belong in Mongoose schema validation.
- Use a unique index for normalized user email and for `(targetType, targetId)` in `intentScores`.
- Scores are integers from 0 through 100. Tier values are only `low`, `medium`, and `high`.
- Event vocabulary and base points should come from shared constants, not duplicated literals.
- Validate URLs/emails and trim/normalize strings at the boundary and before persistence.
- Mongoose validation does not validate existing records when indexes change; index creation on populated data needs a duplicate-data check.

### Service-level responsibilities

- Verify referenced user/account/contact/campaign documents exist and are usable.
- Enforce authorization and visibility on every read/write; Mongoose references do not grant access.
- Verify `Task.contactId` belongs to `Task.accountId` when both are set.
- Validate polymorphic `IntentScore` and notification references against the collection named by type.
- Enforce event attribution combinations and idempotency only after those policies are approved.
- Keep score and tier consistent, and prevent client-supplied totals from becoming authoritative.
- Use a MongoDB transaction only when a multi-document operation requires atomicity and the deployment supports transactions (replica set/sharded cluster). Otherwise design explicit operation ordering and recovery.

## 8. Security and privacy

- Store only password hashes produced by a suitable password-hashing library. Exclude `passwordHash` from default selection and serialization; API-level filtering remains necessary.
- No role names or role permissions are confirmed by the available repository sources. The model should not encode invented access policy. Define a small approved enum and enforce authorization in services before production.
- Minimize contact PII. Do not store raw form payloads or sensitive URL query parameters in event metadata. Use bounded allowlists for `metadata`.
- Notifications should contain only what the recipient needs; apply access control by `userId` on every query and update.
- Use soft archive for operational history where appropriate, but establish a separate privacy deletion/anonymization policy. No retention period is confirmed; do not expire records by TTL by default.
- Never log credentials, password hashes, full contact payloads, or database connection strings.
- **Tenant isolation is unresolved.** There is no confirmed multi-tenant requirement in the available repository materials. A one-organization MVP is the proposed default. If multiple customer organizations must share an instance, tenant scope must be approved before implementation and consistently applied to every relevant collection, unique index, query, and authorization check. Merely adding `tenantId` without comprehensive enforcement is unsafe.

## 9. Buying intent data model

### Confirmed scoring values

| Activity | Points |
|---|---:|
| Homepage visit | 5 |
| Product page visit | 10 |
| Pricing page visit | 20 |
| Brochure download | 15 |
| Contact form submission | 30 |
| Repeated visits | +10 |
| Maximum | 100 |
| Low / Medium / High | 0–39 / 40–69 / 70–100 |

### Recommended separation

- Write each observed activity as an append-only `activityEvents` document.
- Maintain an `intentScores` current projection for fast dashboard reads; it is derived data, not the event source of truth.
- Cap the current score at 100 and derive tier from the confirmed thresholds.
- Keep the projection target unique. The schema supports account or contact targets, but the choice of target and roll-up rules require approval.
- A score breakdown may summarize points by event type to help explain a score. Avoid storing an unbounded event list in the score document.

### Unresolved mechanics and recommendation

Not finalized: what qualifies as repeated, bonus frequency, duplicate event handling, attribution to account/contact, whether both receive credit, anonymous identity resolution, score decay, recalculation schedule, and historical score audit.

**Proposal for an initial implementation boundary:** accept only the specified base points and score cap until repeat semantics are approved; append events, and do not assume deduplication absent a trusted event identity. Use a deterministic, idempotent update/rebuild strategy before enabling retries or asynchronous processing. This is a proposal, not an established scoring rule. Do not implement a scoring pipeline in Stage 3.

Future decay can be considered if business requirements establish a time window and recalculation policy; it should not be inferred from the present rules.

## 10. Notification data model

`notifications` stores one durable document per recipient. `userId` is required, `readAt` represents unread/read state, and optional `relatedEntityType`/`relatedEntityId` provide a contextual link. Creation time supports recent-first inbox ordering. `expiresAt` is optional and should remain unset until a retention policy is approved. This design covers persistence only; it does not prescribe delivery, email/push channels, retries, or background workers.

## 11. Likely MVP query patterns

| Query | Supporting fields/indexes | Notes |
|---|---|---|
| Account listing/filtering | `accounts.status`, `archivedAt`, `ownerUserId`; indexes in §6 | Add status index only if status is a common filter. |
| Contact lookup | `contacts.accountId`, `ownerUserId`, normalized `email` | Email index need not be unique. |
| Account/contact activity history | `activityEvents.accountId/contactId`, `occurredAt`, `_id` | Cursor pagination; do not fetch full metadata unless needed. |
| Current score lookup | `intentScores.targetType`, `targetId` unique | Direct lookup. |
| High-intent account/contact list | `intentScores.tier`, `score`; resolve target by type | Dashboard can query projection; no duplicated dashboard collection. |
| Campaign listing | `campaigns.status`, `startAt` | Membership/recipient queries deferred. |
| Assigned tasks | `tasks.assignedToUserId`, `status`, `dueAt` | Sort due date ascending; optional account view index. |
| User notifications | `notifications.userId`, `readAt`, `createdAt` | Restrict query by authenticated recipient. |
| Dashboard aggregation | Aggregate counts from accounts, contacts, tasks and activity; use current `intentScores` for score ranking | Define dashboard KPIs before tuning; avoid speculative materialized collections. |

## 12. Mongoose organization mapping

Keep the modular monolith’s model layer simple and aligned with existing conventions (none were present to inspect):

- One model/schema per core collection in a model area.
- Shared constants for event types, scoring point values, score tiers, and any approved enums.
- Database connection/configuration kept separate from model definitions.
- Request validation at API boundaries and cross-document business validation in the relevant service modules.
- Explicit projections and shallow population; do not expose password hashes or load unbounded related records.
- Avoid a repository abstraction unless repeated query complexity justifies it. No factories, inheritance system, or extra analytics model is needed.

## 13. ADR-style decisions

### ADR 1 — Store activity as append-only records

- **Decision:** Use one `activityEvents` document per event; do not embed event histories.
- **Context:** Event count grows independently and powers timelines/scoring.
- **Alternatives:** Embed events on account/contact; keep only counters.
- **Rationale:** Independent growth, timeline querying, and replay/recalculation support.
- **Trade-offs:** More documents and indexes; retention and pagination need attention.
- **Status:** Confirmed.

### ADR 2 — Keep a current intent-score read model

- **Decision:** Store one current `intentScores` record per target, with raw events remaining the history.
- **Context:** Dashboard needs efficient current-score retrieval.
- **Alternatives:** Recompute every dashboard request; store only score on account/contact; keep all snapshots in same document.
- **Rationale:** Separates event history from a compact query model.
- **Trade-offs:** Projection can lag or become stale; update/rebuild behavior must be designed.
- **Status:** Confirmed (current read model); target and update mechanics unresolved.

### ADR 3 — Reference independently managed entities

- **Decision:** Use ObjectId references for users, accounts, contacts, tasks, and notifications; embed only bounded values.
- **Context:** Records have separate lifecycles and can grow independently.
- **Alternatives:** Broad denormalization or nested operational records.
- **Rationale:** Avoids unbounded documents and duplicate mutable data.
- **Trade-offs:** Additional reads and explicit service-level integrity checks.
- **Status:** Proposed.

### ADR 4 — Do not add campaign membership to the MVP yet

- **Decision:** Keep `campaigns`; defer `campaignMembers` until audience membership or recipient state is confirmed.
- **Context:** Campaign management is listed, but no approved membership/delivery workflow is available.
- **Alternatives:** Embed recipient IDs; add a join collection now.
- **Rationale:** Avoids an unneeded collection and unconfirmed business rules.
- **Trade-offs:** If recipient tracking is approved later, schema and UI work will be needed.
- **Status:** Proposed; requires confirmation if campaign targeting is in MVP.

### ADR 5 — Do not assume tenant fields or permissions

- **Decision:** Tenant isolation and role policy remain explicit pre-implementation decisions; one-organization MVP is proposed.
- **Context:** No repository source establishes tenants or access rules.
- **Alternatives:** Add tenant IDs everywhere now; assume per-owner-only visibility.
- **Rationale:** Avoids silently asserting product/security requirements; the boundary must be consistently enforced if multi-tenancy is chosen.
- **Trade-offs:** Changing to multi-tenancy later requires a coordinated schema/index/query migration.
- **Status:** Unresolved, with single-organization MVP recommendation proposed.

### ADR 6 — Preserve scoring values and defer mechanics

- **Decision:** Preserve the given points, cap, and tiers; do not finalize repeat, attribution, deduplication, or decay rules.
- **Context:** Values are known but operational semantics are not.
- **Alternatives:** Invent frequency/identity rules or omit score modeling.
- **Rationale:** Keeps known business rules intact without fabricating missing ones.
- **Trade-offs:** Full scoring behavior cannot be completed until mechanics are approved.
- **Status:** Values confirmed; mechanics unresolved.

## 14. Stage 4 implementation readiness

The collection inventory and core persistence patterns are specified, but a faithful Stage 4 implementation needs approval of model-affecting choices. Work can be split safely:

**Can be implemented after approval of this document:** base schemas for `accounts`, `contacts`, `campaigns`, `tasks`, and `notifications` using the stated fields and clearly approved proposed enums; immutable `activityEvents`; user email/password-hash storage; current-score schema and confirmed score constants. These still require policy choices where indicated.

**Requires clarification/approval before finalizing behavior or security constraints:**

1. Single-organization versus multi-tenant boundary.
2. User role vocabulary and record access policy.
3. Lead as contact lifecycle versus a separate business entity.
4. Intent score target (account/contact/both) and attribution/roll-up behavior.
5. Repeat-visit meaning, deduplication/idempotency, and recalculation behavior.
6. Campaign recipient membership if it is an MVP requirement.
7. Retention and hard-deletion/anonymization policy for personal and event data.

These do not prevent documenting the database design, but decisions 1–5 affect safe or consistent implementation. A narrow schema-only implementation could proceed with those behaviors explicitly deferred only if the project owner accepts the limitations; no such implementation authorization is given here. Stage 4 should begin only after the stage approval gate and any required decisions are satisfied.

## 15. Stage 3 completion gate

This specification is a coherent proposed MVP design based on available evidence. It does not claim that unresolved proposals are approved, and it does not implement any application code.

**STAGE 3 STATUS: PROPOSED — AWAITING HUMAN REVIEW**

