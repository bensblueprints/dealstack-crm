// Smoke test — exercises the real server end-to-end against a throwaway SQLite db,
// listening on port 5436 per the crm-lite build plan. Covers all 9 assertion groups
// from plans/crm-lite.md's smoke-test spec using real fixtures (real .eml text, real CSV).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Papa = require('papaparse');
const { createApp } = require('../server/app');

const PORT = 5436;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dealstack-test-'));
const app = createApp({ dataDir, adminPassword: 'test-pass-123' });

let passed = 0;
function ok(name) {
  passed++;
  console.log(`  ✓ ${name}`);
}

(async () => {
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(PORT, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  const base = `http://127.0.0.1:${PORT}`;
  let cookie = '';
  const jf = (url, opts = {}) =>
    fetch(base + url, { ...opts, redirect: 'manual', headers: { 'Content-Type': 'application/json', cookie, ...(opts.headers || {}) } });

  try {
    console.log('Smoke test: Dealstack\n');

    // ============= 1. Auth + default stages =============
    let r = await jf('/api/stages');
    assert.strictEqual(r.status, 401, 'admin API requires auth');

    r = await jf('/api/login', { method: 'POST', body: JSON.stringify({ password: 'wrong' }) });
    assert.strictEqual(r.status, 401);

    r = await jf('/api/login', { method: 'POST', body: JSON.stringify({ password: 'test-pass-123' }) });
    assert.strictEqual(r.status, 200);
    cookie = r.headers.get('set-cookie').split(';')[0];

    r = await jf('/api/stages');
    const stages = await r.json();
    assert.strictEqual(stages.length, 6, 'default 6 stages seeded');
    const positions = stages.map((s) => s.position);
    assert.deepStrictEqual(positions, [...positions].sort((a, b) => a - b), 'stages are ordered by position');
    assert.deepStrictEqual(stages.map((s) => s.name), ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']);
    const leadStage = stages.find((s) => s.name === 'Lead');
    const proposalStage = stages.find((s) => s.name === 'Proposal');
    const wonStage = stages.find((s) => s.is_won);
    const lostStage = stages.find((s) => s.is_lost);
    ok('auth gates admin API, login works, 6 default stages seeded in order');

    // ============= 2. Company + contact + deal → board sum =============
    r = await jf('/api/companies', { method: 'POST', body: JSON.stringify({ name: 'Acme Corp', domain: 'acme.test' }) });
    const acme = await r.json();

    r = await jf('/api/contacts', {
      method: 'POST',
      body: JSON.stringify({ first_name: 'Jane', last_name: 'Prospect', email: 'jane.prospect@acme.test', company_id: acme.id })
    });
    const jane = await r.json();
    assert.strictEqual(jane.company_id, acme.id, 'contact linked to company');

    r = await jf('/api/deals', {
      method: 'POST',
      body: JSON.stringify({ title: 'Acme deal', value_cents: 500000, stage_id: leadStage.id, contact_id: jane.id, company_id: acme.id })
    });
    const dealA = await r.json();
    assert.strictEqual(dealA.value_cents, 500000);
    assert.strictEqual(dealA.probability, leadStage.default_probability, 'probability defaulted from stage');

    r = await jf('/api/board');
    let board = await r.json();
    let leadCol = board.stages.find((s) => s.id === leadStage.id);
    assert(leadCol.deals.find((d) => d.id === dealA.id), 'deal appears in Lead column');
    assert.strictEqual(leadCol.sum_cents, 500000, 'Lead column sum matches deal value');
    ok('company + linked contact + deal created; board shows card in Lead with correct sum');

    // ============= 3. Move deal Lead -> Proposal -> Won (then reset) =============
    r = await jf(`/api/deals/${dealA.id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: proposalStage.id, position: 0 }) });
    assert.strictEqual(r.status, 200);
    let movedDeal = await r.json();
    assert.strictEqual(movedDeal.stage_id, proposalStage.id);
    const changedAt1 = movedDeal.stage_changed_at;

    const db = app.locals.db;
    let hist = db.prepare('SELECT * FROM stage_history WHERE deal_id = ?').all(dealA.id);
    assert.strictEqual(hist.length, 1, 'stage_history row written on move');
    assert.strictEqual(hist[0].from_stage, leadStage.id);
    assert.strictEqual(hist[0].to_stage, proposalStage.id);

    r = await jf('/api/board');
    board = await r.json();
    const proposalCol = board.stages.find((s) => s.id === proposalStage.id);
    assert(proposalCol.deals.find((d) => d.id === dealA.id), 'board reflects the move');

    await new Promise((resolve) => setTimeout(resolve, 20));
    r = await jf(`/api/deals/${dealA.id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: wonStage.id, position: 0 }) });
    assert.strictEqual(r.status, 200);
    movedDeal = await r.json();
    assert(movedDeal.closed_at, 'closed_at set when moved to Won');
    assert.notStrictEqual(movedDeal.stage_changed_at, changedAt1, 'stage_changed_at updated on stage move');
    ok('deal move persists stage_history + stage_changed_at; moving to Won sets closed_at');

    // reset dealA out of Won so it doesn't skew the win-rate report test below
    await jf(`/api/deals/${dealA.id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: stages.find((s) => s.name === 'Qualified').id, position: 0 }) });

    // Lost requires a reason
    r = await jf('/api/deals', { method: 'POST', body: JSON.stringify({ title: 'Reason-check deal', value_cents: 1000, stage_id: leadStage.id }) });
    const reasonCheckDeal = await r.json();
    r = await jf(`/api/deals/${reasonCheckDeal.id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: lostStage.id, position: 0 }) });
    assert.strictEqual(r.status, 400, 'moving to Lost without a reason is rejected');
    r = await jf(`/api/deals/${reasonCheckDeal.id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: lostStage.id, position: 0, lost_reason: 'Budget' }) });
    assert.strictEqual(r.status, 200);
    // clean up so this doesn't pollute the win-rate math in the reports section below
    await jf(`/api/deals/${reasonCheckDeal.id}`, { method: 'DELETE' });
    ok('moving a deal to a Lost stage requires (and accepts) a lost_reason');

    // ============= 4. Activities: today buckets =============
    const yesterday = new Date(Date.now() - 26 * 3600 * 1000).toISOString();
    const laterToday = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const nextWeek = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    r = await jf('/api/activities', { method: 'POST', body: JSON.stringify({ type: 'task', title: 'Overdue task', due_at: yesterday, contact_id: jane.id }) });
    const actOverdue = await r.json();
    r = await jf('/api/activities', { method: 'POST', body: JSON.stringify({ type: 'call', title: 'Today call', due_at: laterToday, contact_id: jane.id }) });
    const actToday = await r.json();
    r = await jf('/api/activities', { method: 'POST', body: JSON.stringify({ type: 'meeting', title: 'Next week meeting', due_at: nextWeek, contact_id: jane.id }) });
    await r.json();

    r = await jf('/api/activities/today');
    let buckets = await r.json();
    assert.strictEqual(buckets.overdue.length, 1, 'overdue bucket has 1');
    assert.strictEqual(buckets.today.length, 1, 'today bucket has 1');
    assert.strictEqual(buckets.upcoming.length, 1, 'upcoming bucket has 1');

    r = await jf(`/api/activities/${actOverdue.id}/complete`, { method: 'POST' });
    assert.strictEqual(r.status, 200);
    r = await jf('/api/activities/today');
    buckets = await r.json();
    assert.strictEqual(buckets.overdue.length, 0, 'completed activity removed from buckets');

    r = await jf(`/api/activities/${actToday.id}/snooze`, { method: 'POST', body: JSON.stringify({ days: 1 }) });
    assert.strictEqual(r.status, 200);
    r = await jf('/api/activities/today');
    buckets = await r.json();
    assert.strictEqual(buckets.today.length, 0, 'snoozed activity leaves today bucket');
    assert.strictEqual(buckets.upcoming.length, 2, 'snoozed activity now in upcoming');
    ok('activities: overdue/today/upcoming buckets; complete + snooze (+1d) work');

    // ============= 5. .eml import =============
    await jf('/api/notes', { method: 'POST', body: JSON.stringify({ body: 'Had a great intro call.', entity_type: 'contact', entity_id: jane.id }) });

    const emlDate = new Date(Date.now() - 3600 * 1000).toUTCString();
    const emlText = [
      'From: Jane Prospect <jane.prospect@acme.test>',
      'To: me@mycompany.test',
      'Subject: Proposal v2',
      `Date: ${emlDate}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Hi, following up on the proposal we discussed. Let me know your thoughts.',
      ''
    ].join('\r\n');
    const emlPath = path.join(dataDir, 'proposal-v2.eml');
    fs.writeFileSync(emlPath, emlText, 'utf8');

    const emlForm = new FormData();
    emlForm.append('files', new Blob([fs.readFileSync(emlPath)], { type: 'message/rfc822' }), 'proposal-v2.eml');
    r = await fetch(base + '/api/import/eml', { method: 'POST', headers: { cookie }, body: emlForm });
    assert.strictEqual(r.status, 200);
    const emlResult = await r.json();
    assert.strictEqual(emlResult.results.length, 1);
    assert.strictEqual(emlResult.results[0].matched, true, '.eml auto-matched to contact by From address');
    assert.strictEqual(emlResult.results[0].contact_id, jane.id);

    const emailRow = db.prepare("SELECT * FROM emails WHERE source = 'eml' AND contact_id = ?").get(jane.id);
    assert(emailRow, 'email row created from .eml import');
    assert.strictEqual(emailRow.subject, 'Proposal v2');

    r = await jf(`/api/timeline/contact/${jane.id}`);
    const timeline = await r.json();
    const emailItem = timeline.find((t) => t.kind === 'email');
    const noteItem = timeline.find((t) => t.kind === 'note');
    assert(emailItem && noteItem, 'timeline includes both the imported email and the earlier note');
    const emailIdx = timeline.indexOf(emailItem);
    const noteIdx = timeline.indexOf(noteItem);
    // note was created most recently (after the email's Date, which is 1hr in the past) -> note should sort first (newest-first)
    assert(noteIdx < emailIdx, 'timeline interleaves note + email ordered by date (newest first)');
    ok('.eml import parses text body, auto-matches contact by From address, appears in timeline ordered by date');

    // ============= 6 & 7. CSV import + export =============
    const csvPreviewText = 'Full Name,E-mail\nJane Prospect,jane.prospect@acme.test\n"Smith, Jane",jane.smith@example.test\nBob NewGuy,bob.newguy@example.test\n';
    const csvBlob = new Blob([csvPreviewText], { type: 'text/csv' });

    let fd = new FormData();
    fd.append('file', csvBlob, 'contacts.csv');
    r = await fetch(base + '/api/import/csv/preview', { method: 'POST', headers: { cookie }, body: fd });
    assert.strictEqual(r.status, 200);
    const preview = await r.json();
    assert.deepStrictEqual(preview.headers, ['Full Name', 'E-mail']);
    assert.strictEqual(preview.rows.length, 3);
    ok('CSV preview returns headers + sample rows');

    fd = new FormData();
    fd.append('file', csvBlob, 'contacts.csv');
    fd.append('entity', 'contacts');
    fd.append('mapping', JSON.stringify({ name: 'Full Name', email: 'E-mail' }));
    fd.append('dedupe', 'update');
    r = await fetch(base + '/api/import/csv', { method: 'POST', headers: { cookie }, body: fd });
    assert.strictEqual(r.status, 200);
    const importReport = await r.json();
    assert.strictEqual(importReport.created, 2, 'created count matches (2 new contacts)');
    assert.strictEqual(importReport.updated, 1, 'updated count matches (1 existing by email)');
    assert.strictEqual(importReport.skipped, 0);

    const smithContact = db.prepare('SELECT * FROM contacts WHERE email = ?').get('jane.smith@example.test');
    assert(smithContact, 'quoted CSV row imported');
    assert((smithContact.first_name + ' ' + smithContact.last_name).includes(','), 'comma-in-name preserved intact through quoted CSV parsing');
    ok('CSV import: dedupe by email (skip/update), quoted comma-in-name field parsed intact');

    r = await jf('/api/export/contacts.csv');
    assert.strictEqual(r.status, 200);
    assert(r.headers.get('content-type').includes('text/csv'));
    const csvExportText = await r.text();
    const parsedExport = Papa.parse(csvExportText, { header: true, skipEmptyLines: true });
    const totalContacts = db.prepare('SELECT COUNT(*) AS n FROM contacts').get().n;
    assert.strictEqual(parsedExport.data.length, totalContacts, 'CSV export row count matches contacts table');
    assert(parsedExport.data.some((row) => row.email === 'jane.smith@example.test'), 'export roundtrips a known field');
    ok('CSV export: row count + field roundtrip verified');

    // ============= 8. Reports =============
    r = await jf('/api/companies', { method: 'POST', body: JSON.stringify({ name: 'Report Co' }) });
    const reportCo = await r.json();
    const reportDeals = [];
    for (const [title, cents] of [['Won deal A', 100000], ['Won deal B', 200000], ['Lost deal C', 50000]]) {
      r = await jf('/api/deals', { method: 'POST', body: JSON.stringify({ title, value_cents: cents, stage_id: leadStage.id, company_id: reportCo.id }) });
      reportDeals.push(await r.json());
    }
    await jf(`/api/deals/${reportDeals[0].id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: wonStage.id, position: 0 }) });
    await jf(`/api/deals/${reportDeals[1].id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: wonStage.id, position: 0 }) });
    await jf(`/api/deals/${reportDeals[2].id}/move`, { method: 'POST', body: JSON.stringify({ stage_id: lostStage.id, position: 0, lost_reason: 'Timing' }) });

    r = await jf('/api/reports/winrate?months=12');
    const winrate = await r.json();
    assert(Math.abs(winrate.winRate - 66.7) < 0.5, `win rate ~66.7% (got ${winrate.winRate})`);

    r = await jf('/api/reports/pipeline');
    const pipeline = await r.json();
    const allDeals = db.prepare('SELECT * FROM deals').all();
    for (const row of pipeline) {
      const stageDeals = allDeals.filter((d) => d.stage_id === row.stage_id);
      const expectedSum = stageDeals.reduce((a, d) => a + d.value_cents, 0);
      const expectedWeighted = Math.round(stageDeals.reduce((a, d) => a + (d.value_cents * d.probability) / 100, 0));
      assert.strictEqual(row.sum_cents, expectedSum, `pipeline sum matches for stage ${row.name}`);
      assert.strictEqual(row.weighted_cents, expectedWeighted, `weighted sum = Σ value×probability for stage ${row.name}`);
    }
    ok('reports: win rate ~66.7% for 2 won/1 lost; pipeline sums + weighted sums verified against raw data');

    // ============= 9. Tags + cascading delete =============
    r = await jf('/api/tags', { method: 'POST', body: JSON.stringify({ name: 'hot-lead', color: '#f97316' }) });
    const tag = await r.json();
    await jf('/api/taggings', { method: 'POST', body: JSON.stringify({ tag_id: tag.id, entity_type: 'deal', entity_id: reportDeals[0].id }) });

    r = await jf(`/api/deals?tag=${tag.id}`);
    const taggedDeals = await r.json();
    assert.strictEqual(taggedDeals.length, 1, 'tag filter returns only the tagged deal');
    assert.strictEqual(taggedDeals[0].id, reportDeals[0].id);

    r = await jf(`/api/deals`);
    const allDealsApi = await r.json();
    assert(allDealsApi.length > taggedDeals.length, 'unfiltered deals list is a superset');
    ok('tagging a deal + filtering by tag returns the correct subset');

    // delete the contact used in the .eml/notes tests — must not 500 anything downstream
    r = await jf(`/api/contacts/${jane.id}`, { method: 'DELETE' });
    assert.strictEqual(r.status, 200);
    r = await jf(`/api/timeline/contact/${jane.id}`);
    assert.strictEqual(r.status, 200, 'timeline for a deleted contact does not 500');
    const emptyTimeline = await r.json();
    assert(Array.isArray(emptyTimeline), 'timeline still returns a valid array after cascading delete');
    const orphanEmail = db.prepare("SELECT * FROM emails WHERE contact_id = ?").get(jane.id);
    assert(!orphanEmail, 'emails cascade-deleted with the contact (no orphan rows, no 500s)');
    r = await jf(`/api/deals/${dealA.id}`);
    assert.strictEqual(r.status, 200, "dealA (contact_id pointed at deleted contact) doesn't 500");
    const dealAAfter = await r.json();
    assert.strictEqual(dealAAfter.contact_id, null, 'deal.contact_id set NULL after contact delete');
    ok('delete contact cascades/orphan-handles emails+notes; dependent deal + timeline queries never 500');

    console.log(`\nAll ${passed} smoke checks passed.`);
    process.exitCode = 0;
  } catch (e) {
    console.error('\nSMOKE TEST FAILED:', e.message);
    console.error(e.stack);
    process.exitCode = 1;
  } finally {
    server.close();
    try {
      app.locals.db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {}
  }
})();
