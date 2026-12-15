# MarketPulse — Agent Instructions

## Project Context
MarketPulse is an AI-powered B2B Sales & Marketing Intelligence Platform. The intended stack is MERN: MongoDB, Express.js, React.js, and Node.js.

## Source of Truth and Continuity
1. Before starting any task, read this file and `Baseline.md`, `README.md`, and any relevant architecture, requirements, roadmap, changelog, or module documentation.
2. Treat repository documentation and explicitly approved user decisions as the source of truth. Do not rely on assumed memory from previous chats or sessions.
3. If documents conflict, do not silently choose one. Explain the conflict and ask for a decision.
4. At the end of work, provide a concise handoff: what changed, decisions made, files affected, checks performed, limitations, and the next recommended step. Update the relevant documentation when the user approves doing so.

## Permission and Change Policy
- Do not modify, create, delete, rename, install, migrate, deploy, or commit anything unless the user explicitly authorizes that action.
- First inspect and explain the proposed approach, scope, files likely to be affected, risks, and dependencies.
- Wait for approval before implementation whenever the request does not explicitly authorize implementation.
- Never expand scope or add optional features without asking.
- Preserve existing behavior unless a change is explicitly approved.
- Highlight material changes and document them in the appropriate project notes/README when authorized.
- Do not claim a task, test, deployment, or verification succeeded unless it was actually performed.

## Engineering Practices
- Prefer small, modular, maintainable changes consistent with the current repository structure and conventions.
- Avoid unnecessary dependencies; explain and obtain approval before adding one.
- Keep secrets, credentials, tokens, and private environment values out of source control. Use environment variables and update example configuration only with placeholders.
- Validate inputs and handle errors appropriately.
- Add or update tests for approved behavior changes where practical.
- Do not weaken security, authentication, authorization, or validation to make a demo work.
- Never fabricate API contracts, database fields, product requirements, or test results.

## Workflow
1. Inspect the repository and relevant documentation.
2. Summarize understanding, unknowns, and proposed scope.
3. Identify mandatory requirements versus optional ideas; flag unresolved decisions.
4. Request approval when needed.
5. Implement only the approved scope.
6. Run appropriate checks and report exact outcomes.
7. Provide a handoff summary and identify documentation that needs updating.

## Planning and Stage Gates
MarketPulse is being developed in explicit stages. Do not proceed to the next stage or treat a proposal as accepted until the user approves the scope and roadmap for that stage.
