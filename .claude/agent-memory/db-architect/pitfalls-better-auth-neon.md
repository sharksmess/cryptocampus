---
name: pitfalls-better-auth-neon
description: Better-Auth and Neon/Vercel traps that affect the schema - IP-only login limiter (D-022), limiter atomicity, CLI output, neon_superuser, IP header
metadata:
  type: project
---

- Login rate limiter (CA-02.3) = Better-Auth built-in limiter, key = client IP + path (not configurable), storage "database" (rate_limits table), rule /sign-in/email max 3. Human decision D-022 (2026-12-14): IP ONLY, NO per-account limit in V1. Its counter is read-then-write (not atomic): concurrent bursts can exceed max; it counts all requests, not only failures.
- Hosting = Vercel serverless + Neon (D-017): memory storage is useless; Vercel overwrites client X-Forwarded-For. Neon scale-to-zero has no schema effect. rate_limits stores IPs and Better-Auth never purges it (purged after 24 h on each sign-in, D-045; window 15 min, D-042; sessions store no IP or user-agent, D-043).
- `@better-auth/cli generate` emits timestamp without tz and text ids: write the schema by hand.
- Neon: roles created from the console/API join neon_superuser (privileged) -> create cryptocampus_app in SQL; verify with db-catalog.test.ts against Neon.
- Better-Auth stores session tokens in clear in the DB (accepted, noted in ERD).

**Why:** verified or flagged while writing ERD v1; several are "to verify at install" (tranche 001).
**How to apply:** re-verify against the frozen Better-Auth version; do not repropose a per-account limiter before the pre-release decision, see [[rejected-options]].
