# Resposta no toque report (2026-12-24)

Web and Android app react on the tap and stop waiting for a round trip to the server, following what the Sabi (Saber Fácil) project does. The database is ~175 ms away from the server, so every wait was noticeable.

## Measured

Production build against the local Supabase, with 175 ms added to each query and 150 ms to each request (the phone's network). "Reacts" is the first change on the screen; "ready" is the finished screen.

| Web | Reacts, before → after | Ready, before → after |
| --- | --- | --- |
| Switch tabs | 3–10 → 1–3 ms (outline → tab) | 361–424 → 12–52 ms |
| Open a planning | 381 → 26 ms | 381 → 26 ms |
| Open a shopping list | 577 → 23 ms | 577 → 23 ms |
| Open a checklist or an item | 384–405 → 90 ms | 384–405 → ~390 ms |
| Go back | 370 → 12 ms | 370 → 12 ms |
| Previous month | 420 → 76 ms | 420 → 76 ms |
| Check or remove an item | 1,120–1,136 → 4 ms | same |
| Switch tabs right after checking an item | 844 → 9 ms | |
| Five items in a row | 4,054 → 790 ms (the pace of the taps) | 70 → 13 requests |

App, one form action: the save and the updated screen come in one request (1,379 → 1,109 ms), and it no longer reloads every screen in the history. One-tap controls do not wait at all.

## How it works

- **Queue of saves** (`lib/domain/saves.ts`, shared by web and app). A tap shows its result and goes to the queue; saves run one at a time, in order, and one refresh at the end brings the server's version. Without a connection it tries three times, then warns with "Tentar agora" and "Descartar". It also tries again when the connection (web) or the app comes back.
- **Kept screens** (web). `staleTimes` in `next.config.mjs` reopens a visited screen for up to one minute; any save throws the copies away.
- **Ahead of the tap** (web). When nothing is being saved for 1.5 s, the tabs, the next months, the open lists and the plannings load in the background. During saves they do not, or each tap would bring the five tabs again.
- **Outline of the next screen** (web, `NextOutline`). If a screen takes more than 80 ms, its outline covers the wait. There is no `loading.tsx`: React holds each of them for 300 ms, and nested ones made screens arrive later than before.
- **App**. The answer of an action carries the updated screen (`screen` in `/api/mobile/action`). Screens behind the front one update only when they come back. A row starts loading when the finger lands on it.
- **Coming back** after 20 s in another app or tab refreshes the screen, so what was sent by WhatsApp shows up.

## Limits

- What the partner, the bot or a bank changes can take up to one minute to show on a web screen that was already visited (30 s in the app). Pulling down (app) or returning to the tab updates it.
- Totals follow the server: they change about a second after the tap, with the refresh.
- Forms that create or edit still wait for the server, on purpose: it validates amounts and dates. They show the outline of the next screen, and an error brings the form back as it was typed.
- Not tested on a physical phone. The app's data layer ran with the real React Query against the local server, and the Android bundle builds.
