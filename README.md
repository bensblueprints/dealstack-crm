# 🗂️ Dealstack

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Your pipeline. Your server. Paid once.**

A pipeline-first CRM you own forever — contacts, a drag-and-drop deal board, and activity
reminders that actually work. No per-seat pricing, no upgrade walls, no vendor holding
your customer data hostage.

![Screenshot](docs/screenshot.png)

## ☕ Skip the setup — get the 1-click installer

Don't want to touch a terminal? Grab the packaged installer (Windows desktop app + guided VPS deploy) here:

**→ [https://whop.com/onetime-suite](https://whop.com/onetime-suite)** — one-time purchase, lifetime updates.

## Features

- **Contacts + companies** — full contact records (email, phone, title, company link, tags), company records (domain, size, notes), search + tag filtering everywhere
- **Pipeline board** — configurable stages (default: Lead → Qualified → Proposal → Negotiation → Won/Lost), drag-drop deal cards (`@dnd-kit`) with value + probability badge + contact initials, column headers show count + sum, Won/Lost are drop targets (Lost prompts for a reason)
- **"Today" home view** — overdue (red), today, and upcoming activity buckets; one-click complete or snooze (+1 day / +1 week)
- **Unified timeline** — notes, activities, emails, and stage changes interleaved newest-first on every contact/company/deal
- **Email logging, honestly scoped** — manual email logging (subject/body/direction/date) plus **.eml import**: drag in files exported from Gmail/Outlook/Apple Mail and Dealstack auto-matches the contact by address. We deliberately do **not** run an inbound BCC-in mail server — that requires standing up a receiving mail relay, which breaks the "one-time, self-contained app" promise. See "Honest tradeoffs" below.
- **Tags** — shared tag table with colored chips, filterable on contacts/companies/deals
- **CSV import/export** — upload → preview first 5 rows → map columns → dedupe by email (skip/update) → created/updated/skipped report. Export respects your current filters, fields properly quote-escaped.
- **Reports** — pipeline value by stage (bar chart, toggle weighted-by-probability), win rate by month (line chart), average deal size, deals won this month
- **Dual mode** — run it as a desktop app, or deploy to a $5 VPS when your team needs it public
- **100% local & private** — one SQLite file, no telemetry, no external services

## Honest tradeoffs

This is a one-time, self-hosted product, not a hosted SaaS with a mail-receiving
infrastructure team behind it. Two things are intentionally out of scope:

1. **No inbound BCC-in email address.** Tools like Streak/Copper give you `you@yourcompany.crm.com`
   to BCC — that requires operating a receiving SMTP server, which is a security and
   maintenance burden this app won't push onto you. Instead: **.eml drag-and-drop import**
   works completely offline and covers the common case (export a thread, drop it in).
2. **Single admin user, no team roles.** Multi-user auth is a different product with a
   different set of problems (permissions, audit logs, seat billing). Keeping it single-admin
   keeps the app small, fast, and yours.

## Quick start

```bash
npm i
npm run build   # builds the admin UI
npm start       # → http://localhost:5336
```

- **App:** `http://localhost:5336/admin` (default password `admin` — change via `ADMIN_PASSWORD`)
- **Health check:** `http://localhost:5336/api/health`

### Desktop mode

Run it as a desktop app, or deploy to a $5 VPS when you need it public:

```bash
npm run desktop   # Electron window, auto-logged-in, data stored per-user
```

`npm run dist` packages a Windows installer (NSIS) via electron-builder.

### Docker (VPS deploy)

```bash
cp .env.example .env   # set ADMIN_PASSWORD!
docker compose up -d   # persists SQLite in a named volume
```

Point your domain at the box, put Caddy/nginx/Traefik in front for TLS, done.

## Dealstack vs the monthly CRMs

| | **Dealstack (this)** | Pipedrive | HubSpot Starter | Close |
|---|---|---|---|---|
| Price | **$39 once** | $14/user/mo | $15/user/mo (+ upgrade wall) | $49/user/mo |
| Pipeline board (drag-drop) | ✅ | ✅ | ✅ | ✅ |
| Activity reminders | ✅ | ✅ | ✅ | ✅ |
| CSV import/export | ✅ | ✅ | Paid tier | ✅ |
| .eml email import | ✅ | ❌ | ❌ | ❌ |
| Your data, your server | **Always** | Their cloud | Their cloud | Their cloud |
| Cost over 3 years (1 seat) | **$39** | $504 | $540+ | $1,764 |

## Tech stack

- **Server:** Node 20+, Express, better-sqlite3 (WAL) — single process serves API + admin UI
- **Admin UI:** React 18, Vite, Tailwind CSS 4, Framer Motion, Lucide icons, `@dnd-kit` (board + stage drag-reorder), Recharts (reports)
- **Import/export:** `papaparse` (CSV, server-side, BOM-safe, quote-escaped), `mailparser` (.eml, text body only, 5MB cap, attachments ignored)
- **Desktop:** thin Electron wrapper reusing the exact same server on a free local port
- **Storage:** one SQLite file. Back up = copy one file.

## Data model

`companies`, `contacts`, `stages` (6 seeded by default with per-stage win probability),
`deals` (money stored as `value_cents` INTEGER everywhere), `activities`, `notes`, `emails`,
`tags` + `taggings` (polymorphic), `stage_history` (feeds reports + deal timelines).

## Configuration

| Env var | Default | Purpose |
|---|---|---|
| `PORT` | `5336` | Server port |
| `ADMIN_PASSWORD` | `admin` | Admin panel password |
| `DATA_DIR` | `./data` | SQLite db location |
| `SMTP_*` | — | Reserved for an optional daily-digest email feature (settings fields only — no SMTP client ships; see `.env.example`) |

## Development

```bash
npm start        # API + admin UI on :5336
npm run dev      # Vite dev server for the admin UI on :5337 (proxies /api)
npm test         # end-to-end smoke test against a throwaway db
```

## License

MIT © 2026 Ben ([bensblueprints](https://github.com/bensblueprints))

## macOS build

See [MAC-BUILD.md](MAC-BUILD.md). Quickest path: GitHub **Actions** tab -> run the **Mac Build** (`mac-build.yml`) workflow to get a downloadable `.dmg` (unsigned - right-click -> Open on first launch).
