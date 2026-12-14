---
name: schema-invariants
description: Invariants of the cryptocampus schema (ERD v1, 2026-12-14) - single-user, no RLS, content outside DB, lesson_progress upsert, CHECKs on Better-Auth tables
metadata:
  type: project
---

ERD v1 written 2026-12-14 (docs/02-architecture/ERD.md, decisions E-01..E-18, proposal status pending architecture gate).

- Isolation: single-user, NO RLS (ADR-0001/D-015). Every table must therefore be listed in TEST_RLS_EXEMPT_TABLES or tests/_factory/db-catalog.test.ts fails.
- Content (lessons/questions/answers) lives in the repo; DB stores only `lesson_slug` (format CHECK only, existence checked by the app). Lesson slugs are immutable once published.
- lesson_progress: row existence = completed; (best_score, question_count) move together; single-statement upsert ON CONFLICT DO UPDATE ... WHERE strictly better pro rata (cross-multiplied as bigint). No attempt history (GDPR minimisation).
- Better-Auth tables are plural (users, not `user`: reserved word), uuid v7 ids via generateId, timestamptz, CHECK name = '', image IS NULL, email = lower(email), provider_id = 'credential'. Age = age_declared boolean CHECK true + age_declared_at DEFAULT now() (not exposed to Better-Auth).
- Cascade from users to sessions/accounts/lesson_progress; no soft delete.
- App role cryptocampus_app (DML only, per-table grants); no SECURITY DEFINER functions.

**Why:** the human decided minimal data and no RLS; the constraints close Better-Auth's public endpoints (/update-user, /sign-up/email) at the DB level.
**How to apply:** any new table needs user_id FK CASCADE, an RLS exemption entry and per-table grants; recheck [[rejected-options]] before reproposing.
