# Planejamentos report (2026-12-23)

Implements the "Planejamentos" screens of the design canvas "Prumo — Design System" (*Planos*, *PlanoNovo*, *PlanoViagem*, *PlanoRoteiro*, *PlanoItem* and *PlanoFesta*) on the web. The Android app has them since 3.1.0 (see [In the app](#in-the-app-2026-12-26)).

## What was built

| Screen | Web route | What it does |
| --- | --- | --- |
| List | `/plans` | Next planning with its countdown, filter by kind, one card per planning, "Para esta semana" from all of them, and the past ones. Opened by the new "Planos" tab. |
| New | `/plans/new` | Viagem, Evento or Festa; name, place, dates, budget, ready-made checklists, an optional savings goal, Meu or Nosso. |
| Planning | `/plans/[id]` | Cover, budget (paid, to pay, free), linked goal, schedule, checklist, "Quem pagou" with the 50/50 transfer, share. A party or an event also shows the guests. |
| Schedule | `/plans/[id]/day/[date]`, `stops/new`, `stops/[stopId]` | Stops of a day in order of time, with address, cost, reservation, links and files; the route opens in Google Maps. |
| Item | `/plans/[id]/items/[itemId]` | Amount, instalments, quotes, address, links, files, notes, and the bank debit that paid each instalment. |
| Instalment | `.../payments/[paymentId]` | Mark as paid (by whom, when), link to a debit, undo, delete. |
| Others | `checklist`, `guests`, `photos`, `edit` | Whole checklist by group; guests and their answers; album; edit, finish or delete the planning. |

The bottom bar follows the canvas: Início, Mês, Cartões, Compras, Planos. Investimentos left the bar and opens from Início.

## Rules

Calculations are in `lib/domain/planning.ts`, reads and writes in `lib/application/planning.ts`.

- **Committed** is everything with a price, paid or not, estimates included (shown with ≈). It adds the checklist and the schedule.
- **Cost of an item**: its amount, or the sum of its instalments when that is higher. With neither, the cheapest quote counts as an estimate; choosing a quote sets the amount.
- **Paid**: the instalments marked as paid. An item without instalments counts as paid by whoever ticks it.
- **50/50**: only in Nosso. Half of the difference between what each one paid.
- **Bank debits**: each person links only their own debits. The item page suggests one when the amount is within 2% and the date within five days. The partner sees the merchant and account of the linked debit, not the transaction.
- **This week**: instalments and open items due within seven days, overdue ones included.
- **Space**: a Meu planning exists only for its owner; for anyone else its pages and files answer 404. Both members see and edit a Nosso one.
- **Files**: JPG, PNG, WebP or PDF up to 10 MB, checked by content. They stay in a private bucket and pass through `/plans/files/[id]`, which checks access on each request. Deleting a planning deletes its files.

## Data

Migration `202612230001_plannings.sql`: nine tables (`plannings` and its days, stops, items, payments, quotes, links, files, guests), RLS select by space, server-only writes, and the private storage bucket `plannings`. See [DATA_MODEL.md](../../DATA_MODEL.md).

## Gates

- `npm run lint`, `npx tsc --noEmit`, `npm test` (188 tests), `npm run build`.
- `npm run test:db`: every suite, including the new one, which checks isolation, cross-planning links and the same-person debit.
- Local Supabase, in a browser at 390 px (a trip also at 1280 px), with two test accounts:
  - a trip in Nosso, a party in Meu and an event, from creation to deletion;
  - instalment suggested, linked and unlinked; the other instalment paid by the partner, with the 50/50 amount checked;
  - quotes, guests, photos, share;
  - the partner gets 404 on the Meu party, its guests, checklist and files.

## Limits

- The map of a day is a drawing of the order of the stops, not a real map. The addresses open in Google Maps.
- No reminders by notification yet.
- A planning is shared as an image; there is no public link.

## To deploy

1. `npx supabase db push`, to apply the migration (it also creates the bucket).
2. Rebuild `app`.

## Arranging the checklist and the guests (2026-12-25)

Holding an item for 0.4 s, on the planning, on the whole checklist or on the guest list, lifts it to be dragged. Every row then shows a handle and a delete button, until "Concluir" (or Esc). Code in `components/app/arrange.tsx`.

- An item moves inside its group. On the planning's own screen, which shows what is done at the end, it moves among the open ones or among the done ones.
- Deleting takes two taps, because the instalments, links and files of the item go with it.
- Order and deletions go through the queue of saves: they show at once and are retried. The order is kept in `position`. Guests got theirs in `202612260001_guest_order.sql`, starting from the alphabetical order they had; new ones go to the end. **Apply it before the new app.**
- From the keyboard: "Organizar checklist" or "Organizar convidados" (appears on focus), then the arrow keys on a handle.

## In the app (2026-12-26)

App 3.1.0 has the same screens, under a "Planos" tab. Investimentos left the bar and opens from Início, as on the web.

- **Data**: `/api/mobile/screen/plans/<id>` brings the whole planning, and most screens inside it (checklist, guests, photos, days, stops) draw from it, so they open without another request. Totals and dates use the same `lib/domain/planning.ts`. Loaders in `lib/mobile/screens/plans.ts`.
- **Files**: `/api/mobile/file/<id>` is the web's handler, with the access check, reached with the bearer token. Uploads go as base64 in the action `addPlanFile`. Photos are redrawn on the phone first, up to 1600 px, which drops the camera's metadata, the place included; one that cannot be redrawn is not sent.
- **Arranging** (`mobile/src/ui/arrange.tsx`): while it is on, each row is absolutely placed with the height it had, so nothing jumps when the order is saved. The page stops scrolling by itself and follows the drag near the edges. The phone's back button leaves the mode.

Tested with the web build of the app in a phone-sized Chrome, simulated touches and the local Supabase. **Not tested on a real Android phone**: the native date and time pickers, the file picker, photos and how the drag feels depend on it.

## WhatsApp (2026-12-24)

The bot reads plannings and changes the simple things; every change waits for "sim", like the rest of the bot (`lib/application/whatsapp-plans.ts`).

| Message | What it does |
| --- | --- |
| `planos`, `viagens`, `festas`, `eventos` | Plannings in progress, Nosso and Meu apart, with dates, countdown, checklist and money, plus what is due this week. |
| `plano salvador` | One planning: committed, paid, free in the budget, this week, the open checklist, guests and schedule. |
| `plano salvador: protetor, 2 toalhas` or `adicionar protetor no plano salvador` | Adds to the checklist (group "Outros"). |
| `feito protetor` or `feito hotel no plano salvador` | Ticks an item off. Two items with that name: it asks which. |
| `convidar Beto (2), Carla +1 no plano aniversário` | Adds guests; "(2)" is the whole row, "+1" the guest and one more. Without a name, the only party or event. |
| `Tia Lu confirmou`, `Beto não vem` | Records the answer of a guest already on a list. Nobody with that name: the message is not taken as an answer. |

The same rule as the web: a Meu planning exists only for its owner, so the partner can neither read nor change it through the bot. Instalments are still paid in the app, where who paid is recorded.
