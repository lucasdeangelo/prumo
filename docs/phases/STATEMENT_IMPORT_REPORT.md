# Statement import report (2026-12-20)

Implements the "Importar extrato · sem Open Finance" screens of the design canvas "Prumo — Design System" (*ImpBancos*, *ImpArquivo*, *ImpColunas*, *ImpRevisao*, *ImpSucesso* and the "Importar extratos" row of *Ajustes*), on the web and in the Android app (2.1.0).

## What was built

| Step | Web route | What it does |
| --- | --- | --- |
| List | `/settings/import` | Accounts fed by statements: last month, import date, balance, a warning after 35 days, visibility for the partner. Formats card and "Como baixar o extrato" help per bank. |
| 1 · File | `/settings/import/new` | Choose or drop a file (OFX, CSV or PDF, up to 10 MB). The app picks it with the system file picker. |
| 1 · Account | `/settings/import/[id]` | What the file says (bank, account digits, period, lines, final balance) and which account it goes into: the likeliest one first ("Mesma conta do último extrato"), another account, or a new one. |
| 1b · Columns | `/settings/import/[id]/columns` | Only for a CSV layout the Prumo does not know: first rows, one select per field (date, description, amount, optional balance), a live count of the lines read. The choice is kept per account and used again automatically. |
| 2 · Review | `/settings/import/[id]/review` | New / already in the Prumo / to review, the balance check, the "apply your rules" switch, a tag per line to review (or leave it out). |
| 3 · Done | `/settings/import/[id]/done` | Lines in, lines left out, the account balance now equal to the statement's, the monthly reminder switch, "Ver no Mês" and "Desfazer importação". |

## Rules

- **Formats** (`lib/domain/statement.ts`):
  - OFX in either encoding (UTF-8, Windows-1252). Bank from the COMPE code, account digits, period, final balance (`LEDGERBAL`), and each line's `FITID`.
  - CSV with any separator. Columns come from the header ("Data", "Histórico"/"Descrição", "Valor", "Saldo") or are guessed from the content and confirmed by the person. Card exports with positive purchases are flipped.
  - PDF read as text lines (`unpdf`): dated lines, lines that continue the previous date, an optional balance after the amount. When the document writes debits with a minus sign, unsigned amounts are credits; otherwise the direction is guessed from the words and the line goes to review.
- **No duplicates**:
  - Each line becomes a transaction with `source = 'import'` and `external_reference = stmt:<account>:<line id>` (the FITID, or date + amount + words).
  - The same file, or an overlapping period, adds nothing.
  - A fact with the same signed amount within two days, in the account or typed without an account (WhatsApp, by hand), shows as "já no Prumo" and stays out.
- **Review**: lines whose tag fell to "Outros", or whose direction was guessed, go to "Para revisar". A tag chosen there counts as the person's choice.
- **Balance**:
  - With a final balance, the start balance is computed and shown.
  - With balances line by line (CSV, PDF), the check says whether a line is missing.
  - The statement's balance becomes the account balance, unless a newer statement already set it or the account is an Open Finance one.
- **Undo** soft-deletes the import's lines (except one that paid a bill) and frees their identity, so the file can be imported again. It also puts the previous balance back when nothing changed it since.
- **Reminder**: on the 1st, accounts with "Lembrar de importar" on get a WhatsApp message asking for last month's statement (dedupe per account and month).
- **Privacy**: new lines enter as "Meu", with the person's privacy rules applied. The account keeps its visibility for the partner.

## Data

Migration `202612200001_statement_imports.sql`:
- a new table `statement_imports`: the draft with the lines read, then the import, with RLS select-own and server-only writes;
- `transactions.import_id`;
- `accounts.statement_mapping` and `accounts.statement_reminder`.

## Gates

- `npm run lint`, `npm run typecheck`, `npm test` (156 tests, 12 new for the readers), `npm run build`.
- `npm run test:db`: every suite, including the new one, which checks isolation, same-tenant account and line identity.
- App: `npx tsc --noEmit`, `npx eslint src`.
- Local Supabase, web at 375 px:
  - OFX into a new account, with one expense already typed on WhatsApp: 4 new, 1 already there, 3 to review. One tag was changed and one line left out; 6 imported and the balance was set.
  - The same file again: nothing new.
  - Undo, then import again: the lines come back.
- Local Supabase, through `/api/mobile` like the app:
  - a CSV with an unknown layout (columns step, then remembered on the next file);
  - a PDF;
  - the list showing the newest month.

## Limits

- Images of statements (scanned PDFs) have no text and are refused with a message; PDFs with a password too.
- PDF layouts vary by bank: the reader covers the usual "date · description · amount · balance" lines, and the review is where the person catches the rest.
- New lines enter as "Meu". The design's "Foram para o Nosso" appears only when something is marked as Nosso; the automatic Nosso rules apply to card purchases, not to account statements.
- The Android app needs the new version (2.1.0, with the system file picker). Receiving a file shared from the bank app ("compartilhe com o Prumo") is not done yet: the person saves the file and picks it.

## To deploy

1. `npx supabase db push`, to apply the migration to the remote project.
2. Rebuild `app` and `nginx`. The nginx body limit went from 2 MB to 15 MB for statements.
3. Publish the 2.1.0 APK.
