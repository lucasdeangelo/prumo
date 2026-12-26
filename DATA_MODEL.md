# Data model proposal

## Conventions

All schema changes use numbered, immutable Supabase SQL migrations. UUIDs identify internal records. User-owned rows carry `user_id`; composite foreign keys or equivalent database triggers ensure referenced rows belong to the same user. Application authorization and RLS are additional layers. `created_at` and `updated_at` use `timestamptz`; calendar dates use `date`. Amounts and balances use `BIGINT` cents. Source payloads, secrets, and bank credentials are not retained by default.

The master's table list is the baseline: `profiles`, `pluggy_items`, `accounts`, `tags`, `tag_rules`, `transactions`, `upcoming_bills`, `subscriptions`, `subscription_history`, `alerts`, `whatsapp_links`, `webhook_events`, `idempotency_keys`, `audit_logs`, and `notification_outbox`.

## Phase 2 schema (2026-10-09)

`supabase/migrations/202610090001_initial_finance_schema.sql` creates all 15 tables, indexes, same-user composite foreign keys, amount/confidence checks, timestamps, and RLS in one atomic migration. It was applied from an empty database in isolated PostgreSQL 16 and local Supabase PostgreSQL 17. The proposed list below is historical design context; the migration is the current source of truth.

- `profiles.id` restricts deletion of an Auth user while a profile exists. All financial tables also restrict profile deletion. Account and Pluggy Item hard deletion nulls only their reference columns, preserving ledger rows. Subscription history restricts subscription deletion.
- `transactions.amount_cents` is strictly positive; `type` carries direction. `balance_cents` may be signed. Imported facts have `provider_description`; editable description has `user_description`. Provider transaction uniqueness uses `(user_id, provider_reference_scope, pluggy_transaction_id)`, where the adapter must define a stable scope from the actual provider identity. `external_reference` is unique per user and source when present.
- `subscription_history` includes `user_id` for direct ownership and composite FKs. `upcoming_bills` permits at most one non-deleted bill per matched transaction. Idempotency keys are unique per user/scope/key including null system users; outbox dedupe is unique per user/channel/key. Webhooks require an external event ID or a computed dedupe key.
- `whatsapp_links` stores hash/expiry/attempts and permits one active normalized phone. `upcoming_bills` records explicit units and intervals for custom recurrence. `accounts.balance_synced_at` distinguishes provider balance snapshots from ledger aggregates.
- Direct authenticated access is read-only in Phase 2. Mutation policies exist for later phases but table DML grants are withheld until audited application operations are implemented. Internal event, idempotency, and outbox tables have no authenticated policies. `service_role` bypasses RLS and must never be used without backend ownership checks.

Default tags are seeded per user during Phase 3 onboarding. `supabase/seed.sql` is intentionally empty; it never inserts demo financial data. No remote Supabase project migration has been applied.

## Relationships and corrections needed before migration

| Area | Proposed constraint and behavior | Reason |
| --- | --- | --- |
| Profiles | `profiles.id` references `auth.users.id`; account deletion uses a separate explicit retention/deletion workflow | `ON DELETE CASCADE` from auth to ledger-related rows would silently erase history |
| Ownership | Add `UNIQUE(user_id, id)` on referenced user-owned tables and composite `(user_id, foreign_id)` FKs, or validated triggers where composite FKs are impractical | A valid ID from another tenant must not be linkable |
| Accounts and Items | `accounts.pluggy_item_id ON DELETE SET NULL`; archive/disconnect instead of deleting; retain account row when needed for history | Keeps ledger context |
| Transactions | `account_id ON DELETE SET NULL`; provider transaction ID unique per provider/appropriate account scope; partial unique index for non-null external identity; `deleted_at` for user-visible removal | Prevents duplicate import without assuming IDs are globally unique |
| Provider fields | Keep immutable provider description/amount/date and separate user metadata override where edits are allowed | Sync must not silently overwrite user edits or hide provider facts |
| Upcoming | `matched_transaction_id` nullable and same-user; unique active link to one transaction where business rules require it; paid transition atomic | One fact cannot settle unrelated bills accidentally |
| Subscriptions | Soft delete/cancel; `subscription_history.subscription_id` must not cascade-delete financial history | Preserves charge history |
| Tags/rules | Same-user tag reference; restrict deletion while referenced or null out historical category with an audit trail | Avoids cross-tenant tagging and lost context |
| Webhooks | Unique `(provider, external_event_id)` when ID exists; otherwise documented stable fingerprint with collision window; never store raw sensitive payload in ordinary logs | Supports dedupe and privacy |
| Idempotency | Scope must include tenant or trusted external provider namespace; unique normalized `(scope, idempotency_key)`; request hash mismatch returns conflict | Prevents cross-user key collision and replay with changed intent |
| Outbox | Unique non-null `dedupe_key` in appropriate tenant/channel scope; claim/lease and retry fields | Multiple schedulers cannot enqueue/send duplicates |
| WhatsApp | Partial uniqueness of active verified normalized phone; hashed code, expiry, attempt count, and revocation | Prevents phone takeover and reuse |
| Audit | Append-only access via trusted service/database routine; sanitized metadata and retention policy | Audit cannot be silently rewritten |

Additional fields may be needed for safe operation, especially `provider`, external account scope, sync timestamp, immutable provider values, verification attempts, outbox lease/retry timestamps, and explicit event fingerprints. Introduce them in Phase 2 migrations only after naming and constraints are tested. Avoid a global `UNIQUE(pluggy_account_id)` or `UNIQUE(pluggy_transaction_id)` without verifying provider identity scope in current Pluggy documentation.

## Proposed migration order

1. Extensions and shared database helpers: UUID support, `updated_at` handling, safe ownership helper if needed.
2. `profiles`, `pluggy_items`, `accounts`, `tags`, `tag_rules` with ownership constraints.
3. `transactions`, indexes, provider identity constraints, immutable/provider metadata approach.
4. `upcoming_bills`, `subscriptions`, `subscription_history`, and same-user relationship constraints.
5. `alerts` and `whatsapp_links`.
6. `webhook_events`, `idempotency_keys`, `audit_logs`, and `notification_outbox`.
7. RLS enablement, policies, grants, and any controlled routines. RLS ships in the same Phase 2 release as tables; no user-owned table is exposed between migrations.
8. Seed default tags through a user creation routine or idempotent onboarding, never production demo transactions.

This order is logical; versioned files may split it differently to satisfy FK dependencies. Once applied, corrections require new migrations. Production changes follow expand, migrate, verify, contract when data already exists. Test a clean install and upgrade path before release.

## Indexes and checks to validate in Phase 2

At minimum: `transactions(user_id, transaction_date DESC)`, account/date and tag/date variants, `upcoming_bills(user_id, due_date)`, `subscriptions(user_id, status)` and normalized name, `audit_logs(user_id, created_at DESC)`, and `notification_outbox(status, scheduled_for)`. Prefer partial indexes for active/non-null rows. Check `amount_cents > 0`, supported enum-like values, confidence from 0 to 1, recurrence intervals greater than zero, and sane notification offsets. Decide whether `NUMERIC(4,3)` permits the desired `1.000` bound and enforce it explicitly.

## Financial state transitions

`markUpcomingBillAsPaid` locks the bill, returns the existing result when already paid, searches compatible facts, links one if appropriate, otherwise creates one manual fact, then records audit in the same transaction. Reconciliation locks both sides and uses a unique relation to make repeated runs converge. Subscription recurrence generation uses a stable key such as subscription ID plus scheduled due date. A cancelled subscription stops future forecasts but leaves existing facts/history. Precise recurrence semantics, month-end anchoring, and configurable matching thresholds are specified and tested in their implementation phases.

## Migration 202611040001 — app write paths (2026-11-04)

Adds `tags.excluded_from_totals` (transfers/investments stay out of income and spending), nullable `whatsapp_links.phone_normalized` for pending codes (verified links must have a phone; pending code hashes are unique), unique `subscriptions(user_id, normalized_name)` so detection never re-suggests a name, and `upcoming_bills.parent_bill_id` (same-user FK, unique) so a recurring bill has at most one successor. Routines: `ensure_profile`, `next_due_date`, `mark_bill_paid`, `upsert_provider_transactions`, `claim_notifications`, plus audit and provider-fact triggers. `tests/database/app_write_paths.sql` checks onboarding idempotency, double payment, cross-tenant payment, provider replay, user-tag preservation, provider immutability and outbox leasing.

Forecasts (predicted bill repetitions and subscription charges) are computed in `lib/domain/forecast.ts` and never stored.

## Migration 202611160001 — investments (2026-11-16)

Adds `investments` (one row per asset, from Pluggy `/investments` or typed by hand; unique `(user_id, provider_investment_id)`; same-user FK to `pluggy_items`; `scope` mine/ours, `visibility` private/totals/details with default `totals`, `include`, `status` active/pending/withdrawn), `investment_movements` (buys, sells, income; unique `(investment_id, provider_movement_id)`) and `investment_snapshots` (one value per asset and day, the only source of evolution charts). Owners read their rows through RLS; writes are service-role only; the partner's view is projected on the server. Provider fields are refreshed on every sync and the person's choices are never overwritten. Gains, cost basis, income tax and goal progress are computed in `lib/domain/investments.ts`. `tests/database/investments.sql` checks isolation, replay keys, same-tenant links, preserved choices and cascade. Plan: [docs/INVESTMENTS_PLAN.md](docs/INVESTMENTS_PLAN.md).

## Migration 202611190001 — card item edits (2026-11-19)

Adds `card_item_edits`: the person's tag, description and owner (`scope` mine/ours/partner) for a card purchase the bank still shows as pending. Pending items are a snapshot replaced on every sync and may be re-issued with another id once posted, so an edit is keyed by the provider id (unique per card) and by a fingerprint (date, amount, type, installment, normalized description); `lib/domain/card-edits.ts` finds it by id, then fingerprint, then by date/amount/installment when only one edit fits. Each sync puts open edits on the new snapshot (`card_pending_items` gains `user_description`, `scope`, `edited`) and, after the automatic owner rules, writes them on the posted transaction (tag as `category_source = 'user'`) and sets `applied_at`. Same-user FKs to `accounts` and `tags` (a deleted tag only clears `tag_id`); owners read their rows through RLS, writes are service-role only. `tests/database/card_item_edits.sql` checks isolation, same-tenant links, one edit per purchase and tag removal.

## Migration 202612150001 — compras (2026-12-15)

Adds Compras: `purchase_plans` (kind fixed/weekly/unforeseen/big, mode product/type, budget or ceiling, monthly saving, day of month or weekday, price alert, requirements, chosen link, status active/bought/archived), `purchase_links` (product links of a plan: store, title, https image, price, condition, details; unique per plan and URL), `purchase_link_prices` (one price per link and day, the only source of the 90-day chart), `purchase_savings` (money each person set aside for a big plan), `purchase_reserves` (the imprevistos reserve, one per person and one per couple), `shopping_lists` and `shopping_list_items` (mercado: todo → cart → bought; diversas: todo → bought or gift), and `purchase_charges` (debits that paid for a plan; one plan per debit, same-user FK to `transactions`, amount and date copied so the partner never reads the other's account). Every table carries the space: `meu` rows are their owner's, `nosso` rows belong to the household (`check ((space = 'nosso') = (household_id is not null))`); a list in modo surpresa (`hidden_from`, Nosso only) is not returned to that person at all. Reads go through RLS (`can_see_space`), writes are service-role only and checked again in `lib/application/purchases.ts`. Pasted links are read on the server by `lib/integrations/product-page.ts`, which refuses any non-public address (private, loopback, link-local, CGNAT/Tailscale) at connect time, also after redirects. The daily cron (`/api/cron/notifications`) re-checks up to 30 links and notifies when a price drops under the plan's alert. `tests/database/purchases.sql` checks Meu/Nosso/outsider visibility, the surprise list, the same-person debit link and client write privileges.

## Migration 202612230001 — planejamentos (2026-12-23)

Adds Planejamentos: `plannings` (kind trip/event/party, place, dates up to 120 days, budget, linked goal and shopping list, status active/done), `planning_days` (title and remark of a day), `planning_stops` (schedule: time, address, cost, reservation), `planning_items` (checklist: group, due date, amount, who takes care of it), `planning_payments` (instalments of an item, who paid and when, and the bank debit that paid it; one instalment per debit, same-user FK to `transactions`, merchant and account copied so the partner never reads the other's transaction; when the debit is deleted the instalment stays paid), `planning_quotes` (one chosen per item), `planning_links`, `planning_files` (photos and attachments, metadata only) and `planning_guests` (`position`, from `202612260001_guest_order.sql`, is the order chosen by dragging). The space rule is the one of Compras: `meu` rows are their owner's, `nosso` rows belong to the household. Every child carries `planning_id`, so one RLS policy covers all of them, and composite keys keep an instalment, link or file inside the planning of its item. Writes are service-role only and checked again in `lib/application/planning.ts`. File contents live in the private storage bucket `plannings` (no browser policy) and are served by `/plans/files/[id]` after the access check. `tests/database/plannings.sql` checks Meu/Nosso/outsider visibility, cross-planning links, the same-person debit link, the single chosen quote and client write privileges.
