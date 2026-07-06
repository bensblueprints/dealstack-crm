# Launch Strategy — Dealstack

## Positioning
"Your pipeline. Your server. Paid once." Target: freelancers, small agencies, and small sales
teams who need a board + reminders + contacts, not an enterprise CRM with a permission system and
a seat-billing model. Price anchors: Pipedrive $14/user/mo, HubSpot Starter $15/user/mo (with its
infamous upgrade wall), Close $49/user/mo, Folk $20/user/mo.

## Target communities (rules-aware angles)

| Community | Angle |
|---|---|
| r/smallbusiness | "I run a tiny agency; my CRM needs are a board and reminders, not $168/yr/seat — built a self-hosted alternative." Lead with the math, not the product. |
| r/sales | Speak to reps who've felt CRM bloat: pipeline board + activity reminders is 90% of daily use; show the board GIF, mention CSV import from whatever they're leaving. |
| r/Entrepreneur | Build-in-public framing: "I sold a $39 one-time alternative to a $14/mo/seat SaaS — here's the math." |
| r/selfhosted (rules-aware) | Lead with the technical honesty: one SQLite file, Docker compose, no telemetry, no inbound-email server (explain why, they'll respect the reasoning). Show the board GIF. Post as a project share with source link, not a sales pitch. |
| r/smallbusiness / r/freelance crossover | Emphasize the .eml import as evidence this isn't a half-built MVP — "here's why there's no magic BCC address, and here's what works offline instead." |

## Hacker News — Show HN draft

**Title:** Show HN: Dealstack — a self-hosted, pipeline-first CRM (one SQLite file, no subscription)

**Body:**
I run a tiny agency. My CRM needs turned out to be: a drag-drop pipeline board, a "what's due
today" view, and contacts that don't vanish when a renewal lapses. I was paying $14/user/month for
that, so I built a self-hosted replacement.

It's a single Node process: Express + better-sqlite3 (WAL) serving both the API and a React admin
behind a password. Money is stored as integer cents everywhere; pipeline math (weighted-by-
probability sums) runs in SQL, not JS. The board uses fractional/gapped position values so a drag
move is a single UPDATE, not a full-column renumber. CSV import runs papaparse server-side
(BOM-safe, proper quote-escaping) with a real preview → column-mapping → dedupe-report flow. There's
a thin Electron wrapper if you'd rather run it as a desktop app than on a VPS.

Deliberate non-feature: no inbound BCC-in email address. That requires running a receiving mail
server, which is real ongoing infrastructure a "pay once" tool shouldn't push onto you. Instead,
.eml drag-and-drop import (parsed with mailparser, capped at 5MB, text body only) covers the actual
use case — export a thread, drop it in, it's matched to the contact by address.

MIT source. I sell a packaged installer for non-technical buyers ($39 one-time) — same experiment
in "pay once vs SaaS" pricing as my other self-hosted tools.

## SEO keywords (10)
1. pipedrive alternative one time
2. self hosted crm simple
3. kanban crm
4. crm without subscription
5. small business crm own data
6. self hosted pipeline crm
7. crm one time payment
8. open source sales crm
9. crm for small agency
10. drag and drop deal pipeline

## AppSumo / PitchGround pitch

Dealstack is the "pay once, own forever" answer to the CRM subscription treadmill — a self-hosted
pipeline CRM your buyers install in one click (desktop app) or one `docker compose up` (any $5
VPS). It ships the features small teams actually use daily: a real drag-drop pipeline board with
per-stage win probability, a "Today" activity view with overdue/snooze, contact and company
timelines that interleave notes/emails/stage changes, CSV import with column mapping and a
dedupe report, .eml email logging, tags, and SQL-backed reports (pipeline value, win rate, average
deal size) — with zero seat billing and zero upgrade walls. Source is MIT (auditable by your
community), the deal is a lifetime license with updates. LTV math for your audience: Pipedrive is
$168/year/seat; this pays for itself in under 3 months and there's nothing left to churn from.

## Pricing

**$39 one-time** (installer + lifetime updates).
- vs Pipedrive $14/mo → pays for itself in **2.8 months**
- vs HubSpot Starter $15/mo → pays for itself in **2.6 months**
- vs Close $49/mo → pays for itself in **0.8 months**
- 3-year saving vs Pipedrive (1 seat): **$465**

Optional later: $79 "Team bundle" (2 seats worth of onboarding help + priority support) once
reviews exist. Keep the $39 anchor at launch.
