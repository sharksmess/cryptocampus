---
name: rejected-options
description: Schema options rejected for cryptocampus ERD v1 with their reasons - do not repropose without new facts
metadata:
  type: project
---

- `lessons` table in DB / CHECK slug IN (...): double source of truth with repo content; migration per lesson.
- quiz_attempts history table: not required by PRD, behavioural data without purpose (GDPR).
- GREATEST for best score: cannot keep (score, total) consistent; read-then-write loses updates under concurrency.
- status / completed boolean column: redundant with row existence.
- Table named `user`: reserved word, `SELECT * FROM user` silently returns current role.
- Better-Auth default text ids, UUIDv4, `uuid` npm package (dependency for 15 lines), PG18 native uuidv7 (Neon version not fixed).
- citext extension; unique index on lower(email) only.
- Per-account login limiter in any form (HMAC-of-email table `sign_in_throttle`, failed-attempts table, user_id counter): rejected by the human, D-022 - anyone knowing an e-mail could lock that account, and with no e-mail in V1 there is no unlock path. Deferred to a pre-release decision. I had first proposed sign_in_throttle; it was removed.
- Limiter memory storage (useless on Vercel serverless); secondary storage/Redis (new dependency).
- ON DELETE RESTRICT / SET NULL / soft delete for account deletion.

**Why:** each was weighed and rejected in ERD v1 (2026-12-14); reasons are detailed in docs/02-architecture/ERD.md "Decisions".
**How to apply:** only reopen with a new fact (PRD change, new hosting constraint); see [[schema-invariants]].
