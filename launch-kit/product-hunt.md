# Product Hunt Launch — Dealstack

## Name
Dealstack — a pipeline-first CRM you own forever

## Tagline (60 chars)
Self-hosted CRM. Pay $39 once, own it forever.

## Description (260 chars)
Contacts, a drag-drop deal board, and reminders that actually work — self-hosted, one SQLite file. CSV import/export, .eml email logging, tags, reports. No per-seat pricing, no upgrade wall. Run it as a desktop app or on a $5 VPS. MIT source.

## Full description

Dealstack is a pipeline-first CRM for people who are done paying per-seat, per-month, for a
kanban board and some reminders.

**What you get:**
- A real drag-and-drop pipeline board (`@dnd-kit`) — configurable stages, value + win-probability
  badges, Won/Lost as drop targets that prompt for a lost reason
- A "Today" home screen — overdue (red), today, and upcoming activities, one-click complete/snooze
- Contacts + companies with a unified timeline (notes, activities, emails, stage changes — newest first)
- CSV import with a real 3-step wizard (upload → map columns → created/updated/skipped report) and
  CSV export that respects your filters
- .eml email import — drag in files exported from Gmail/Outlook/Apple Mail, auto-matched to
  contacts by address. No inbound BCC-in mail server required (see the honest tradeoff below)
- Tags with colored chips, filterable everywhere
- Reports: pipeline value by stage (weighted-by-probability toggle), win rate by month, average
  deal size, deals won this month — all real SQL, rendered with Recharts

**Two ways to run it:** double-click it as a desktop app (Electron), or `docker compose up` on a
$5 VPS when your team needs it public.

Source is MIT on GitHub. The paid version is the 1-click installer for people who'd rather not
touch a terminal — pay once, own it forever.

## Maker first comment

Hey PH 👋

I run a tiny agency. My CRM needs are: a board, some reminders, and contacts that don't disappear
if I miss a renewal. That's it. I was paying Pipedrive $14/user/month for that, and once I actually
counted it up over 3 years it was real money for a kanban board.

So I built Dealstack: a self-hosted CRM with the actual features small teams use daily — pipeline
board, activity reminders, notes, tags, CSV import/export — and skipped the stuff that turns CRMs
into monthly treadmills (multi-user permission systems, seat billing, an inbound-email server you
now have to maintain).

Honest limitation: there's no magic BCC-in email address. That requires running a receiving mail
server, which is exactly the kind of ongoing infrastructure burden a "pay once" product shouldn't
push onto you. Instead, .eml import covers the real use case — export a thread, drag it in, it's
matched to the contact automatically.

MIT on GitHub if you want to run it yourself. The $39 version is the packaged installer for people
who'd rather click than clone. No subscription, ever. Happy to answer anything!

## Gallery shots (5)

1. **Hero:** the pipeline board mid-drag — a $12,000 deal card lifted between "Proposal" and
   "Negotiation" columns, dark UI, headline "Your pipeline. Your server. Paid once."
2. **Today screen:** overdue activities in red, today's tasks, upcoming — with a quick-complete
   checkmark being clicked.
3. **Contact detail:** timeline interleaving a note, a logged email, and a stage change, contact
   info card with tag chips on the left.
4. **Import wizard:** step 2 (column mapping) showing a CSV preview table with dropdowns mapping
   "Full Name" → name, "E-mail" → email.
5. **Reports:** the pipeline-by-stage bar chart next to the win-rate line chart and stat tiles.
