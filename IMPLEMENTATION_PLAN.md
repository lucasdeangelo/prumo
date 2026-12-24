# Implementation plan

The repository starts from a Create Next App template. Build one phase per execution. Every phase closes with applicable lint, typecheck, tests, build, documentation, checklist update, and a `docs/phases/PHASE_N_REPORT.md` report. A phase is `PASS` only when its applicable gates pass; missing future gates remain pending. Do not advance automatically.

## Checklist

Phases 3–15 were delivered together on 2026-11-04 (see [PHASE_3_15_REPORT.md](docs/phases/PHASE_3_15_REPORT.md)). `[x]` means code and automated gates pass; `[~]` means code is in place but a gate needs an external environment that was not available.

- [x] Phase 0 — Discovery
- [x] Phase 1 — Foundation
- [x] Phase 2 — Database + RLS
- [x] Phase 3 — Auth
- [x] Phase 4 — Transactions
- [x] Phase 5 — Accounts
- [x] Phase 6 — Dashboard
- [x] Phase 7 — Monthly
- [x] Phase 8 — Upcoming
- [x] Phase 9 — Subscriptions
- [~] Phase 10 — Pluggy (contract checked against official docs; no sandbox credentials to run it live)
- [x] Phase 11 — Reconciliation
- [x] Phase 12 — Categorization (deterministic; AI only parses WhatsApp text)
- [~] Phase 13 — WhatsApp Worker (bridge and conversation tested; not run against a real WhatsApp session)
- [x] Phase 14 — WhatsApp Agent
- [x] Phase 15 — Notifications
- [x] Couple — households, Meu/Nosso, visibility, privacy, guided Open Finance, cards and shared invoice, budget, goals, combinados, free money, look back ([COUPLE_REPORT.md](docs/phases/COUPLE_REPORT.md))
- [x] Investments — 5 phases: data model, sync, web screens, goals and links, manual investments and estimates, app 2.0.0 ([INVESTMENTS_PLAN.md](docs/INVESTMENTS_PLAN.md), [INVESTMENTS_REPORT.md](docs/phases/INVESTMENTS_REPORT.md))
- [x] Statement import — OFX, CSV and PDF files for banks outside Open Finance, review, undo and monthly reminder ([STATEMENT_IMPORT_REPORT.md](docs/phases/STATEMENT_IMPORT_REPORT.md))
- [~] Planejamentos — trips, events and parties on the web: checklist, schedule, instalments linked to debits, quotes, guests, photos ([PLANNING_REPORT.md](docs/phases/PLANNING_REPORT.md)). Android app pending
- [x] Resposta no toque — web and app react on the tap: queue of saves, kept and preloaded screens, outline of the next one, screen in the answer of an action ([CONTINUITY_REPORT.md](docs/phases/CONTINUITY_REPORT.md))
- [ ] Phase 16 — Hardening
- [ ] Phase 17 — Deploy

## Sequence and acceptance gates

| Phase | Delivery | Gate beyond standard commands |
| --- | --- | --- |
| 0 | Repository inventory, architecture, data/security plan, risks | Documents reflect actual code; no product feature added |
| 1 | Strict TypeScript, UI/tooling, Vitest, Zod, env validation, Supabase clients | Clean lint/typecheck/test/build; secrets server-side |
| 2 | Versioned schema, constraints, RLS, seed strategy | A/B tenant isolation passes for every required resource; migration clean install/upgrade passes |
| 3 | Email/password auth, session, recovery, route protection, onboarding tags | Authorization and session tests pass |
| 4 | Money/domain/repository, manual transaction CRUD, filters, audit | Cent arithmetic and ledger invariant tests pass |
| 5 | Manual accounts and archive | Archiving/removal preserves transactions |
| 6 | `/overview` aggregates and mobile layout | Server-side totals, 375×667 review |
| 7 | `/monthly/[year-month]`, filters, CSV | Timezone/month boundary and export tests |
| 8 | Upcoming CRUD, recurrence, manual reconciliation/payment | Repeated payment/reconciliation creates no duplicate fact |
| 9 | Manual subscriptions, detection, history, forecasts | Repeated recurrence generation is stable |
| 10 | Pluggy sandbox connect, sync, webhook | Official contract verified; repeated sync/webhook stable; multi-account Item |
| 11 | Automatic reconciliation and confidence | Ambiguous matches require confirmation; replay stable |
| 12 | Rules, normalization, heuristics, optional AI | Manual rules win; validated low-confidence fallback |
| 13 | Isolated WhatsApp worker and secure link/bridge | Tenant ownership, replay, rate-limit, offline core checks |
| 14 | Structured finance intents | Message replay cannot duplicate writes; no arbitrary tool execution |
| 15 | Outbox scheduler, retries, dedupe | Repeated cron sends/enqueues once |
| 16 | Security and reliability audit | `SECURITY_AUDIT.md`, `PRE_DEPLOY_REPORT.md`, critical gates pass |
| 17 | Staging then production deployment | Backup/restore, secrets, HTTPS, webhook, bot persistence, operations verified |

## Test strategy

Use Vitest for pure money, recurrence, normalization, subscription detection, categorization, and reconciliation tests. Use an isolated Supabase/Postgres instance for migration, repository, RLS, same-user FK, and transaction/idempotency integration tests. Route handlers and worker bridge get boundary tests with mocked external adapters. Pluggy fixtures are fictional and based on the official contract at implementation time. Add a small browser/mobile check for core flows and accessibility at 375×667. CI runs lint, typecheck, unit/integration/security suites, and build; production credentials are never used in tests.

Financial property cases include webhook replay, sync replay, account removal preserving history, duplicate bill payment, duplicate reconciliation, repeated cron, and N-fold provider event replay. Tests must assert resulting database state, not only function return values. Do not create tests that merely mirror implementation.

## Migration and release strategy

Phase 2 adds numbered migrations in dependency order documented in [DATA_MODEL.md](DATA_MODEL.md), with RLS and grants in the same release. Never modify an applied migration. Test from an empty database and test upgrade from the preceding version. Later production changes use expand/migrate/verify/contract where needed. Keep development, staging, and production databases separate. Restore testing and retention decisions are mandatory before production.

## Known blockers for future phases

The Phase 2 schema and A/B isolation tests passed against disposable PostgreSQL 16 and local Supabase PostgreSQL 17. No remote project has been migrated. Provider credentials, webhook contract, and WhatsApp hosting/session storage are not configured. Phases 10 and 13 require their respective environments. Before implementing Pluggy or other external adapters, read current official documentation. Financial retention and account deletion semantics require a product/legal decision before production.
