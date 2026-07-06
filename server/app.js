const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const { simpleParser } = require('mailparser');
const { openDb, getSettings, setSettings } = require('./db');
const { parseCsv, toCsv } = require('./lib/csv');
const { computeInsertPosition, renumberStage, nextAppendPosition } = require('./lib/positions');

function createApp(opts = {}) {
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const adminPassword = opts.adminPassword || process.env.ADMIN_PASSWORD || 'admin';
  const autologinToken = opts.autologinToken || process.env.AUTOLOGIN_TOKEN || null;

  const db = openDb(dataDir);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // ---- sessions (in-memory, simple by design — single admin user) ----
  const sessions = new Set();
  function newSession(res) {
    const sid = crypto.randomBytes(24).toString('hex');
    sessions.add(sid);
    res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 });
    return sid;
  }
  function requireAuth(req, res, next) {
    if (req.cookies.sid && sessions.has(req.cookies.sid)) return next();
    res.status(401).json({ error: 'Unauthorized' });
  }

  // ================= HEALTH =================
  app.get('/api/health', (req, res) => res.json({ ok: true, name: 'Dealstack' }));

  // ================= AUTH =================
  app.post('/api/login', (req, res) => {
    const pw = String(req.body?.password || '');
    const a = Buffer.from(pw);
    const b = Buffer.from(adminPassword);
    const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!ok) return res.status(401).json({ error: 'Wrong password' });
    newSession(res);
    res.json({ ok: true });
  });

  app.post('/api/logout', (req, res) => {
    sessions.delete(req.cookies.sid);
    res.clearCookie('sid');
    res.json({ ok: true });
  });

  app.get('/api/me', (req, res) => {
    res.json({ authed: !!(req.cookies.sid && sessions.has(req.cookies.sid)) });
  });

  // desktop-mode auto-login
  if (autologinToken) {
    app.get('/auth/auto', (req, res) => {
      if (req.query.token !== autologinToken) return res.status(403).send('Forbidden');
      newSession(res);
      res.redirect('/admin');
    });
  }

  // ================= SETTINGS =================
  app.get('/api/settings', requireAuth, (req, res) => res.json(getSettings(db)));
  app.put('/api/settings', requireAuth, (req, res) => {
    setSettings(db, req.body || {});
    res.json(getSettings(db));
  });

  // ================= STAGES =================
  app.get('/api/stages', requireAuth, (req, res) => {
    res.json(db.prepare('SELECT * FROM stages ORDER BY position ASC').all());
  });

  app.post('/api/stages', requireAuth, (req, res) => {
    const b = req.body || {};
    const maxPos = db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM stages').get().m;
    const info = db
      .prepare('INSERT INTO stages (name, position, default_probability, is_won, is_lost) VALUES (?,?,?,?,?)')
      .run(String(b.name || 'New Stage'), maxPos + 1, Number(b.default_probability) || 10, b.is_won ? 1 : 0, b.is_lost ? 1 : 0);
    res.status(201).json(db.prepare('SELECT * FROM stages WHERE id=?').get(info.lastInsertRowid));
  });

  app.put('/api/stages/reorder', requireAuth, (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const stmt = db.prepare('UPDATE stages SET position = ? WHERE id = ?');
    db.transaction(() => ids.forEach((id, i) => stmt.run(i, id)))();
    res.json(db.prepare('SELECT * FROM stages ORDER BY position ASC').all());
  });

  app.put('/api/stages/:id', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM stages WHERE id=?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const b = { ...existing, ...req.body };
    db.prepare('UPDATE stages SET name=?, default_probability=?, is_won=?, is_lost=? WHERE id=?').run(
      String(b.name),
      Number(b.default_probability) || 0,
      b.is_won ? 1 : 0,
      b.is_lost ? 1 : 0,
      existing.id
    );
    res.json(db.prepare('SELECT * FROM stages WHERE id=?').get(existing.id));
  });

  app.delete('/api/stages/:id', requireAuth, (req, res) => {
    const inUse = db.prepare('SELECT COUNT(*) AS n FROM deals WHERE stage_id=?').get(req.params.id).n;
    if (inUse > 0) return res.status(400).json({ error: 'Stage has deals — move them first' });
    db.prepare('DELETE FROM stages WHERE id=?').run(req.params.id);
    res.json({ ok: true });
  });

  // ================= COMPANIES =================
  app.get('/api/companies', requireAuth, (req, res) => {
    let sql = 'SELECT * FROM companies';
    const where = [];
    const params = {};
    if (req.query.search) {
      where.push('(name LIKE @search OR domain LIKE @search)');
      params.search = `%${req.query.search}%`;
    }
    if (req.query.tag) {
      sql += ' JOIN taggings tg ON tg.entity_type=\'company\' AND tg.entity_id = companies.id JOIN tags t ON t.id=tg.tag_id';
      where.push('(t.id = @tagId OR t.name = @tagName)');
      params.tagId = Number(req.query.tag) || 0;
      params.tagName = String(req.query.tag);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY companies.created_at DESC';
    res.json(db.prepare(sql).all(params));
  });

  app.post('/api/companies', requireAuth, (req, res) => {
    const b = req.body || {};
    const info = db
      .prepare('INSERT INTO companies (name, domain, size, notes) VALUES (?,?,?,?)')
      .run(String(b.name || ''), String(b.domain || ''), String(b.size || ''), String(b.notes || ''));
    res.status(201).json(db.prepare('SELECT * FROM companies WHERE id=?').get(info.lastInsertRowid));
  });

  app.get('/api/companies/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM companies WHERE id=?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(row);
  });

  app.put('/api/companies/:id', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM companies WHERE id=?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const b = { ...existing, ...req.body };
    db.prepare('UPDATE companies SET name=?, domain=?, size=?, notes=? WHERE id=?').run(
      String(b.name || ''), String(b.domain || ''), String(b.size || ''), String(b.notes || ''), existing.id
    );
    res.json(db.prepare('SELECT * FROM companies WHERE id=?').get(existing.id));
  });

  app.delete('/api/companies/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    db.prepare("DELETE FROM notes WHERE entity_type='company' AND entity_id=?").run(id);
    db.prepare("DELETE FROM taggings WHERE entity_type='company' AND entity_id=?").run(id);
    db.prepare('DELETE FROM companies WHERE id=?').run(id);
    res.json({ ok: true });
  });

  // ================= CONTACTS =================
  app.get('/api/contacts', requireAuth, (req, res) => {
    let sql = 'SELECT contacts.* FROM contacts';
    const where = [];
    const params = {};
    if (req.query.search) {
      where.push('(first_name LIKE @search OR last_name LIKE @search OR email LIKE @search)');
      params.search = `%${req.query.search}%`;
    }
    if (req.query.company_id) {
      where.push('company_id = @company_id');
      params.company_id = Number(req.query.company_id);
    }
    if (req.query.tag) {
      sql += ' JOIN taggings tg ON tg.entity_type=\'contact\' AND tg.entity_id = contacts.id JOIN tags t ON t.id=tg.tag_id';
      where.push('(t.id = @tagId OR t.name = @tagName)');
      params.tagId = Number(req.query.tag) || 0;
      params.tagName = String(req.query.tag);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY contacts.created_at DESC';
    res.json(db.prepare(sql).all(params));
  });

  app.post('/api/contacts', requireAuth, (req, res) => {
    const b = req.body || {};
    const info = db
      .prepare('INSERT INTO contacts (first_name, last_name, email, phone, title, company_id) VALUES (?,?,?,?,?,?)')
      .run(String(b.first_name || ''), String(b.last_name || ''), String(b.email || ''), String(b.phone || ''), String(b.title || ''), b.company_id || null);
    res.status(201).json(db.prepare('SELECT * FROM contacts WHERE id=?').get(info.lastInsertRowid));
  });

  app.get('/api/contacts/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM contacts WHERE id=?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(row);
  });

  app.put('/api/contacts/:id', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM contacts WHERE id=?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const b = { ...existing, ...req.body };
    db.prepare('UPDATE contacts SET first_name=?, last_name=?, email=?, phone=?, title=?, company_id=? WHERE id=?').run(
      String(b.first_name || ''), String(b.last_name || ''), String(b.email || ''), String(b.phone || ''), String(b.title || ''), b.company_id || null, existing.id
    );
    res.json(db.prepare('SELECT * FROM contacts WHERE id=?').get(existing.id));
  });

  app.delete('/api/contacts/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    db.prepare("DELETE FROM notes WHERE entity_type='contact' AND entity_id=?").run(id);
    db.prepare("DELETE FROM taggings WHERE entity_type='contact' AND entity_id=?").run(id);
    db.prepare('DELETE FROM contacts WHERE id=?').run(id);
    res.json({ ok: true });
  });

  // ================= DEALS =================
  function hydrateDeal(d) {
    if (!d) return d;
    const contact = d.contact_id ? db.prepare('SELECT id, first_name, last_name, email FROM contacts WHERE id=?').get(d.contact_id) : null;
    const company = d.company_id ? db.prepare('SELECT id, name FROM companies WHERE id=?').get(d.company_id) : null;
    return { ...d, contact, company };
  }

  app.get('/api/deals', requireAuth, (req, res) => {
    let sql = 'SELECT deals.* FROM deals';
    const where = [];
    const params = {};
    if (req.query.stage_id) {
      where.push('stage_id = @stage_id');
      params.stage_id = Number(req.query.stage_id);
    }
    if (req.query.contact_id) {
      where.push('contact_id = @contact_id');
      params.contact_id = Number(req.query.contact_id);
    }
    if (req.query.company_id) {
      where.push('company_id = @company_id');
      params.company_id = Number(req.query.company_id);
    }
    if (req.query.search) {
      where.push('title LIKE @search');
      params.search = `%${req.query.search}%`;
    }
    if (req.query.tag) {
      sql += ' JOIN taggings tg ON tg.entity_type=\'deal\' AND tg.entity_id = deals.id JOIN tags t ON t.id=tg.tag_id';
      where.push('(t.id = @tagId OR t.name = @tagName)');
      params.tagId = Number(req.query.tag) || 0;
      params.tagName = String(req.query.tag);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY deals.created_at DESC';
    res.json(db.prepare(sql).all(params).map(hydrateDeal));
  });

  app.post('/api/deals', requireAuth, (req, res) => {
    const b = req.body || {};
    let stage = b.stage_id ? db.prepare('SELECT * FROM stages WHERE id=?').get(b.stage_id) : null;
    if (!stage) stage = db.prepare('SELECT * FROM stages ORDER BY position ASC LIMIT 1').get();
    const probability = Number.isFinite(Number(b.probability)) && b.probability !== undefined && b.probability !== null && b.probability !== ''
      ? Number(b.probability)
      : stage.default_probability;
    const position = nextAppendPosition(db, stage.id);
    const info = db
      .prepare(
        `INSERT INTO deals (title, value_cents, currency, probability, stage_id, position, contact_id, company_id, expected_close)
         VALUES (?,?,?,?,?,?,?,?,?)`
      )
      .run(
        String(b.title || 'Untitled deal'),
        Math.round(Number(b.value_cents) || 0),
        String(b.currency || 'USD'),
        probability,
        stage.id,
        position,
        b.contact_id || null,
        b.company_id || null,
        b.expected_close || null
      );
    res.status(201).json(hydrateDeal(db.prepare('SELECT * FROM deals WHERE id=?').get(info.lastInsertRowid)));
  });

  app.get('/api/deals/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM deals WHERE id=?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(hydrateDeal(row));
  });

  app.put('/api/deals/:id', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM deals WHERE id=?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const b = { ...existing, ...req.body };
    db.prepare(
      `UPDATE deals SET title=?, value_cents=?, currency=?, probability=?, contact_id=?, company_id=?, expected_close=? WHERE id=?`
    ).run(
      String(b.title || ''),
      Math.round(Number(b.value_cents) || 0),
      String(b.currency || 'USD'),
      Number(b.probability) || 0,
      b.contact_id || null,
      b.company_id || null,
      b.expected_close || null,
      existing.id
    );
    res.json(hydrateDeal(db.prepare('SELECT * FROM deals WHERE id=?').get(existing.id)));
  });

  app.delete('/api/deals/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    db.prepare("DELETE FROM notes WHERE entity_type='deal' AND entity_id=?").run(id);
    db.prepare("DELETE FROM taggings WHERE entity_type='deal' AND entity_id=?").run(id);
    db.prepare('DELETE FROM deals WHERE id=?').run(id);
    res.json({ ok: true });
  });

  // ---- board + move ----
  app.get('/api/board', requireAuth, (req, res) => {
    const stages = db.prepare('SELECT * FROM stages ORDER BY position ASC').all();
    const dealsStmt = db.prepare(
      `SELECT d.*, c.first_name AS contact_first_name, c.last_name AS contact_last_name, co.name AS company_name
       FROM deals d
       LEFT JOIN contacts c ON c.id = d.contact_id
       LEFT JOIN companies co ON co.id = d.company_id
       WHERE d.stage_id = ?
       ORDER BY d.position ASC, d.id ASC`
    );
    const result = stages.map((s) => {
      const deals = dealsStmt.all(s.id);
      const sum_cents = deals.reduce((a, d) => a + d.value_cents, 0);
      const weighted_cents = Math.round(deals.reduce((a, d) => a + (d.value_cents * d.probability) / 100, 0));
      return { ...s, deals, count: deals.length, sum_cents, weighted_cents };
    });
    res.json({ stages: result });
  });

  app.post('/api/deals/:id/move', requireAuth, (req, res) => {
    const deal = db.prepare('SELECT * FROM deals WHERE id=?').get(req.params.id);
    if (!deal) return res.status(404).json({ error: 'Not found' });
    const stageId = Number(req.body.stage_id);
    const targetStage = db.prepare('SELECT * FROM stages WHERE id=?').get(stageId);
    if (!targetStage) return res.status(400).json({ error: 'Invalid stage' });

    if (targetStage.is_lost && !req.body.lost_reason && !deal.lost_reason) {
      return res.status(400).json({ error: 'lost_reason is required when moving a deal to a Lost stage' });
    }

    let index = Number.isFinite(Number(req.body.position)) ? Number(req.body.position) : 0;
    let others = db.prepare('SELECT id, position FROM deals WHERE stage_id=? AND id != ? ORDER BY position ASC, id ASC').all(stageId, deal.id);
    let orderedPositions = others.map((o) => o.position);
    index = Math.max(0, Math.min(index, orderedPositions.length));
    let { position, needsRenumber } = computeInsertPosition(orderedPositions, index);
    if (needsRenumber) {
      renumberStage(db, stageId);
      others = db.prepare('SELECT id, position FROM deals WHERE stage_id=? AND id != ? ORDER BY position ASC, id ASC').all(stageId, deal.id);
      orderedPositions = others.map((o) => o.position);
      ({ position } = computeInsertPosition(orderedPositions, index));
    }

    const fromStageId = deal.stage_id;
    const isMovingStage = fromStageId !== stageId;
    const now = new Date().toISOString();
    const patch = {
      stage_id: stageId,
      position,
      stage_changed_at: isMovingStage ? now : deal.stage_changed_at,
      closed_at: targetStage.is_won || targetStage.is_lost ? deal.closed_at || now : null,
      lost_reason: targetStage.is_lost ? req.body.lost_reason || deal.lost_reason || 'Unspecified' : null,
      id: deal.id
    };
    db.prepare(
      `UPDATE deals SET stage_id=@stage_id, position=@position, stage_changed_at=@stage_changed_at, closed_at=@closed_at, lost_reason=@lost_reason WHERE id=@id`
    ).run(patch);

    if (isMovingStage) {
      db.prepare('INSERT INTO stage_history (deal_id, from_stage, to_stage) VALUES (?,?,?)').run(deal.id, fromStageId, stageId);
    }
    res.json(hydrateDeal(db.prepare('SELECT * FROM deals WHERE id=?').get(deal.id)));
  });

  // ================= ACTIVITIES =================
  app.get('/api/activities', requireAuth, (req, res) => {
    let sql = 'SELECT * FROM activities';
    const where = [];
    const params = {};
    if (req.query.deal_id) { where.push('deal_id = @deal_id'); params.deal_id = Number(req.query.deal_id); }
    if (req.query.contact_id) { where.push('contact_id = @contact_id'); params.contact_id = Number(req.query.contact_id); }
    if (req.query.done === '0') where.push('done_at IS NULL');
    if (req.query.done === '1') where.push('done_at IS NOT NULL');
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY COALESCE(due_at, created_at) ASC';
    res.json(db.prepare(sql).all(params));
  });

  app.get('/api/activities/today', requireAuth, (req, res) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
    const overdue = db
      .prepare('SELECT * FROM activities WHERE done_at IS NULL AND due_at IS NOT NULL AND due_at < ? ORDER BY due_at ASC')
      .all(startOfToday);
    const today = db
      .prepare('SELECT * FROM activities WHERE done_at IS NULL AND due_at IS NOT NULL AND due_at >= ? AND due_at < ? ORDER BY due_at ASC')
      .all(startOfToday, startOfTomorrow);
    const upcoming = db
      .prepare('SELECT * FROM activities WHERE done_at IS NULL AND due_at IS NOT NULL AND due_at >= ? ORDER BY due_at ASC')
      .all(startOfTomorrow);
    res.json({ overdue, today, upcoming });
  });

  app.post('/api/activities', requireAuth, (req, res) => {
    const b = req.body || {};
    const type = ['task', 'call', 'meeting'].includes(b.type) ? b.type : 'task';
    const info = db
      .prepare('INSERT INTO activities (type, title, due_at, deal_id, contact_id) VALUES (?,?,?,?,?)')
      .run(type, String(b.title || ''), b.due_at || null, b.deal_id || null, b.contact_id || null);
    res.status(201).json(db.prepare('SELECT * FROM activities WHERE id=?').get(info.lastInsertRowid));
  });

  app.get('/api/activities/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM activities WHERE id=?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(row);
  });

  app.put('/api/activities/:id', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM activities WHERE id=?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const b = { ...existing, ...req.body };
    const type = ['task', 'call', 'meeting'].includes(b.type) ? b.type : 'task';
    db.prepare('UPDATE activities SET type=?, title=?, due_at=?, deal_id=?, contact_id=? WHERE id=?').run(
      type, String(b.title || ''), b.due_at || null, b.deal_id || null, b.contact_id || null, existing.id
    );
    res.json(db.prepare('SELECT * FROM activities WHERE id=?').get(existing.id));
  });

  app.delete('/api/activities/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM activities WHERE id=?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/activities/:id/complete', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM activities WHERE id=?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    db.prepare('UPDATE activities SET done_at = ? WHERE id=?').run(new Date().toISOString(), existing.id);
    res.json(db.prepare('SELECT * FROM activities WHERE id=?').get(existing.id));
  });

  app.post('/api/activities/:id/snooze', requireAuth, (req, res) => {
    const existing = db.prepare('SELECT * FROM activities WHERE id=?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const days = Number(req.body?.days) || 1;
    const base = existing.due_at ? new Date(existing.due_at) : new Date();
    const newDue = new Date(base.getTime() + days * 86400000).toISOString();
    db.prepare('UPDATE activities SET due_at = ? WHERE id=?').run(newDue, existing.id);
    res.json(db.prepare('SELECT * FROM activities WHERE id=?').get(existing.id));
  });

  // ================= NOTES =================
  app.get('/api/notes', requireAuth, (req, res) => {
    const { entity_type, entity_id } = req.query;
    if (!entity_type || !entity_id) return res.json([]);
    res.json(
      db.prepare('SELECT * FROM notes WHERE entity_type=? AND entity_id=? ORDER BY created_at DESC').all(entity_type, Number(entity_id))
    );
  });

  app.post('/api/notes', requireAuth, (req, res) => {
    const b = req.body || {};
    const info = db
      .prepare('INSERT INTO notes (body, entity_type, entity_id) VALUES (?,?,?)')
      .run(String(b.body || ''), String(b.entity_type || ''), Number(b.entity_id) || 0);
    res.status(201).json(db.prepare('SELECT * FROM notes WHERE id=?').get(info.lastInsertRowid));
  });

  app.delete('/api/notes/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM notes WHERE id=?').run(req.params.id);
    res.json({ ok: true });
  });

  // ================= EMAILS =================
  app.get('/api/emails', requireAuth, (req, res) => {
    let sql = 'SELECT * FROM emails';
    const where = [];
    const params = {};
    if (req.query.contact_id) { where.push('contact_id = @contact_id'); params.contact_id = Number(req.query.contact_id); }
    if (req.query.deal_id) { where.push('deal_id = @deal_id'); params.deal_id = Number(req.query.deal_id); }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY sent_at DESC';
    res.json(db.prepare(sql).all(params));
  });

  app.post('/api/emails', requireAuth, (req, res) => {
    const b = req.body || {};
    const info = db
      .prepare('INSERT INTO emails (subject, body_text, direction, sent_at, contact_id, deal_id, source) VALUES (?,?,?,?,?,?,\'manual\')')
      .run(
        String(b.subject || ''),
        String(b.body_text || ''),
        b.direction === 'in' ? 'in' : 'out',
        b.sent_at || new Date().toISOString(),
        b.contact_id || null,
        b.deal_id || null
      );
    res.status(201).json(db.prepare('SELECT * FROM emails WHERE id=?').get(info.lastInsertRowid));
  });

  app.delete('/api/emails/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM emails WHERE id=?').run(req.params.id);
    res.json({ ok: true });
  });

  // ================= TAGS =================
  app.get('/api/tags', requireAuth, (req, res) => {
    res.json(db.prepare('SELECT * FROM tags ORDER BY name ASC').all());
  });

  app.post('/api/tags', requireAuth, (req, res) => {
    const b = req.body || {};
    try {
      const info = db.prepare('INSERT INTO tags (name, color) VALUES (?,?)').run(String(b.name || ''), String(b.color || '#8b5cf6'));
      res.status(201).json(db.prepare('SELECT * FROM tags WHERE id=?').get(info.lastInsertRowid));
    } catch (e) {
      if (/UNIQUE/.test(String(e))) return res.status(409).json({ error: 'Tag already exists' });
      throw e;
    }
  });

  app.delete('/api/tags/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM tags WHERE id=?').run(req.params.id);
    res.json({ ok: true });
  });

  app.get('/api/taggings', requireAuth, (req, res) => {
    const { entity_type, entity_id } = req.query;
    if (!entity_type || !entity_id) return res.json([]);
    res.json(
      db
        .prepare(
          `SELECT t.* FROM taggings tg JOIN tags t ON t.id = tg.tag_id WHERE tg.entity_type=? AND tg.entity_id=? ORDER BY t.name ASC`
        )
        .all(entity_type, Number(entity_id))
    );
  });

  app.post('/api/taggings', requireAuth, (req, res) => {
    const b = req.body || {};
    try {
      db.prepare('INSERT INTO taggings (tag_id, entity_type, entity_id) VALUES (?,?,?)').run(
        Number(b.tag_id), String(b.entity_type), Number(b.entity_id)
      );
    } catch (e) {
      if (!/UNIQUE/.test(String(e))) throw e;
    }
    res.json({ ok: true });
  });

  app.delete('/api/taggings', requireAuth, (req, res) => {
    const b = req.body || {};
    db.prepare('DELETE FROM taggings WHERE tag_id=? AND entity_type=? AND entity_id=?').run(
      Number(b.tag_id), String(b.entity_type), Number(b.entity_id)
    );
    res.json({ ok: true });
  });

  // ================= TIMELINE =================
  app.get('/api/timeline/:entityType/:id', requireAuth, (req, res) => {
    const { entityType } = req.params;
    const eid = Number(req.params.id);
    const limit = Math.min(Number(req.query.limit) || 200, 1000);
    const offset = Number(req.query.offset) || 0;
    const items = [];

    const notes = db.prepare('SELECT * FROM notes WHERE entity_type=? AND entity_id=?').all(entityType, eid);
    items.push(...notes.map((n) => ({ kind: 'note', at: n.created_at, id: n.id, data: n })));

    if (entityType === 'contact' || entityType === 'deal') {
      const col = entityType === 'contact' ? 'contact_id' : 'deal_id';
      const acts = db.prepare(`SELECT * FROM activities WHERE ${col} = ?`).all(eid);
      items.push(...acts.map((a) => ({ kind: 'activity', at: a.done_at || a.due_at || a.created_at, id: a.id, data: a })));
      const emails = db.prepare(`SELECT * FROM emails WHERE ${col} = ?`).all(eid);
      items.push(...emails.map((e) => ({ kind: 'email', at: e.sent_at, id: e.id, data: e })));
    }

    if (entityType === 'deal') {
      const hist = db.prepare('SELECT * FROM stage_history WHERE deal_id = ?').all(eid);
      items.push(...hist.map((h) => ({ kind: 'stage_change', at: h.at, id: h.id, data: h })));
    }

    // SQLite datetime('now') yields "YYYY-MM-DD HH:MM:SS" in UTC but without a
    // timezone marker, which JS Date parses as LOCAL time; .eml/manual emails
    // store ISO strings with Z. Normalize so mixed formats sort correctly.
    const ts = (s) => {
      if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
        return Date.parse(s.replace(' ', 'T') + 'Z');
      }
      return new Date(s).getTime();
    };
    items.sort((a, b) => ts(b.at) - ts(a.at));
    res.json(items.slice(offset, offset + limit));
  });

  // ================= IMPORT / EXPORT =================
  const csvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
  const emlUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

  app.post('/api/import/csv/preview', requireAuth, csvUpload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received' });
    const { data, meta } = parseCsv(req.file.buffer);
    res.json({ headers: meta.fields || [], rows: data.slice(0, 5), totalRows: data.length });
  });

  function findOrCreateCompany(name) {
    if (!name) return null;
    let c = db.prepare('SELECT * FROM companies WHERE name = ?').get(name);
    if (!c) {
      const info = db.prepare('INSERT INTO companies (name) VALUES (?)').run(name);
      c = db.prepare('SELECT * FROM companies WHERE id=?').get(info.lastInsertRowid);
    }
    return c;
  }

  function findOrCreateContactByEmail(email, defaults = {}) {
    if (!email) return null;
    let c = db.prepare('SELECT * FROM contacts WHERE email = ?').get(email);
    if (!c) {
      const info = db
        .prepare('INSERT INTO contacts (first_name, last_name, email, company_id) VALUES (?,?,?,?)')
        .run(defaults.first_name || '', defaults.last_name || '', email, defaults.company_id || null);
      c = db.prepare('SELECT * FROM contacts WHERE id=?').get(info.lastInsertRowid);
    }
    return c;
  }

  app.post('/api/import/csv', requireAuth, csvUpload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received' });
    const entity = req.body.entity || 'contacts';
    let mapping = {};
    try { mapping = JSON.parse(req.body.mapping || '{}'); } catch { mapping = {}; }
    const dedupe = req.body.dedupe === 'update' ? 'update' : 'skip';
    const { data } = parseCsv(req.file.buffer);

    let created = 0, updated = 0, skipped = 0;

    const tx = db.transaction(() => {
      for (const row of data) {
        if (entity === 'contacts') {
          let first = '', last = '';
          if (mapping.name && row[mapping.name] != null) {
            const full = String(row[mapping.name] || '').trim();
            const parts = full.split(/\s+/);
            first = parts.shift() || '';
            last = parts.join(' ');
          }
          if (mapping.first_name && row[mapping.first_name]) first = String(row[mapping.first_name]).trim();
          if (mapping.last_name && row[mapping.last_name]) last = String(row[mapping.last_name]).trim();
          const email = mapping.email ? String(row[mapping.email] || '').trim() : '';
          const phone = mapping.phone ? String(row[mapping.phone] || '').trim() : '';
          const title = mapping.title ? String(row[mapping.title] || '').trim() : '';
          const companyName = mapping.company ? String(row[mapping.company] || '').trim() : '';
          const company = companyName ? findOrCreateCompany(companyName) : null;

          if (!first && !last && !email) { skipped++; continue; }
          const existing = email ? db.prepare('SELECT * FROM contacts WHERE email = ?').get(email) : null;
          if (existing) {
            if (dedupe === 'update') {
              db.prepare(
                `UPDATE contacts SET first_name=?, last_name=?,
                 phone=CASE WHEN ? != '' THEN ? ELSE phone END,
                 title=CASE WHEN ? != '' THEN ? ELSE title END,
                 company_id=COALESCE(?, company_id) WHERE id=?`
              ).run(first, last, phone, phone, title, title, company ? company.id : null, existing.id);
              updated++;
            } else {
              skipped++;
            }
          } else {
            db.prepare('INSERT INTO contacts (first_name, last_name, email, phone, title, company_id) VALUES (?,?,?,?,?,?)').run(
              first, last, email, phone, title, company ? company.id : null
            );
            created++;
          }
        } else if (entity === 'companies') {
          const name = mapping.name ? String(row[mapping.name] || '').trim() : '';
          const domain = mapping.domain ? String(row[mapping.domain] || '').trim() : '';
          const size = mapping.size ? String(row[mapping.size] || '').trim() : '';
          if (!name) { skipped++; continue; }
          const existing = db.prepare('SELECT * FROM companies WHERE name = ?').get(name);
          if (existing) {
            if (dedupe === 'update') {
              db.prepare('UPDATE companies SET domain=COALESCE(NULLIF(?,\'\'),domain), size=COALESCE(NULLIF(?,\'\'),size) WHERE id=?').run(domain, size, existing.id);
              updated++;
            } else skipped++;
          } else {
            db.prepare('INSERT INTO companies (name, domain, size) VALUES (?,?,?)').run(name, domain, size);
            created++;
          }
        } else if (entity === 'deals') {
          const title = mapping.title ? String(row[mapping.title] || '').trim() : '';
          if (!title) { skipped++; continue; }
          const valueRaw = mapping.value ? String(row[mapping.value] || '0').replace(/[^0-9.-]/g, '') : '0';
          const value_cents = Math.round(parseFloat(valueRaw || '0') * 100) || 0;
          const stageName = mapping.stage ? String(row[mapping.stage] || '').trim() : '';
          let stage = stageName ? db.prepare('SELECT * FROM stages WHERE name = ?').get(stageName) : null;
          if (!stage) stage = db.prepare('SELECT * FROM stages ORDER BY position ASC LIMIT 1').get();
          const contactEmail = mapping.contact_email ? String(row[mapping.contact_email] || '').trim() : '';
          const contact = contactEmail ? findOrCreateContactByEmail(contactEmail) : null;
          const companyName = mapping.company ? String(row[mapping.company] || '').trim() : '';
          const company = companyName ? findOrCreateCompany(companyName) : null;
          const existing = db.prepare('SELECT * FROM deals WHERE title = ?').get(title);
          if (existing) {
            if (dedupe === 'update') {
              db.prepare('UPDATE deals SET value_cents=?, stage_id=?, contact_id=COALESCE(?,contact_id), company_id=COALESCE(?,company_id) WHERE id=?').run(
                value_cents, stage.id, contact ? contact.id : null, company ? company.id : null, existing.id
              );
              updated++;
            } else skipped++;
          } else {
            const position = nextAppendPosition(db, stage.id);
            db.prepare(
              'INSERT INTO deals (title, value_cents, currency, probability, stage_id, position, contact_id, company_id) VALUES (?,?,?,?,?,?,?,?)'
            ).run(title, value_cents, 'USD', stage.default_probability, stage.id, position, contact ? contact.id : null, company ? company.id : null);
            created++;
          }
        }
      }
    });
    tx();
    res.json({ created, updated, skipped });
  });

  app.post('/api/import/eml', requireAuth, emlUpload.array('files', 25), async (req, res) => {
    if (!req.files || !req.files.length) return res.status(400).json({ error: 'No files received' });
    const results = [];
    for (const f of req.files) {
      try {
        const parsed = await simpleParser(f.buffer);
        const fromAddr = (parsed.from?.value?.[0]?.address || '').toLowerCase();
        const toAddrs = (parsed.to?.value || []).map((v) => (v.address || '').toLowerCase());

        let contact = fromAddr ? db.prepare('SELECT * FROM contacts WHERE lower(email) = ?').get(fromAddr) : null;
        let direction = 'in';
        if (!contact) {
          for (const addr of toAddrs) {
            const c = db.prepare('SELECT * FROM contacts WHERE lower(email) = ?').get(addr);
            if (c) { contact = c; direction = 'out'; break; }
          }
        }
        const subject = parsed.subject || '';
        const bodyText = String(parsed.text || '').slice(0, 20000);
        const sentAt = parsed.date ? new Date(parsed.date).toISOString() : new Date().toISOString();
        const info = db
          .prepare("INSERT INTO emails (subject, body_text, direction, sent_at, contact_id, source) VALUES (?,?,?,?,?,'eml')")
          .run(subject, bodyText, direction, sentAt, contact ? contact.id : null);
        results.push({ filename: f.originalname, id: info.lastInsertRowid, matched: !!contact, contact_id: contact ? contact.id : null });
      } catch (e) {
        results.push({ filename: f.originalname, error: e.message });
      }
    }
    res.json({ results });
  });

  app.get('/api/export/:entity.csv', requireAuth, (req, res) => {
    const entity = req.params.entity;
    let rows = [];
    let columns = [];
    if (entity === 'contacts') {
      columns = ['id', 'first_name', 'last_name', 'email', 'phone', 'title', 'company_id', 'created_at'];
      rows = db.prepare('SELECT * FROM contacts ORDER BY created_at DESC').all();
    } else if (entity === 'companies') {
      columns = ['id', 'name', 'domain', 'size', 'created_at'];
      rows = db.prepare('SELECT * FROM companies ORDER BY created_at DESC').all();
    } else if (entity === 'deals') {
      columns = ['id', 'title', 'value_cents', 'currency', 'probability', 'stage_id', 'contact_id', 'company_id', 'expected_close', 'created_at'];
      rows = db.prepare('SELECT * FROM deals ORDER BY created_at DESC').all();
    } else {
      return res.status(400).json({ error: 'Unknown entity' });
    }
    const csv = toCsv(rows, columns);
    res.set('Content-Disposition', `attachment; filename="${entity}.csv"`);
    res.type('text/csv').send(csv);
  });

  // ================= REPORTS =================
  app.get('/api/reports/pipeline', requireAuth, (req, res) => {
    const rows = db
      .prepare(
        `SELECT s.id AS stage_id, s.name, s.position, s.is_won, s.is_lost,
           COUNT(d.id) AS count,
           COALESCE(SUM(d.value_cents), 0) AS sum_cents,
           COALESCE(SUM(d.value_cents * d.probability / 100.0), 0) AS weighted_cents
         FROM stages s LEFT JOIN deals d ON d.stage_id = s.id
         GROUP BY s.id ORDER BY s.position ASC`
      )
      .all();
    res.json(rows.map((r) => ({ ...r, weighted_cents: Math.round(r.weighted_cents) })));
  });

  app.get('/api/reports/winrate', requireAuth, (req, res) => {
    const months = Number(req.query.months) || 12;
    const rows = db
      .prepare(
        `SELECT strftime('%Y-%m', closed_at) AS month,
           SUM(CASE WHEN s.is_won = 1 THEN 1 ELSE 0 END) AS won,
           SUM(CASE WHEN s.is_lost = 1 THEN 1 ELSE 0 END) AS lost
         FROM deals d JOIN stages s ON s.id = d.stage_id
         WHERE d.closed_at IS NOT NULL AND (s.is_won = 1 OR s.is_lost = 1)
         GROUP BY month ORDER BY month ASC`
      )
      .all();
    const totalWon = rows.reduce((a, r) => a + r.won, 0);
    const totalLost = rows.reduce((a, r) => a + r.lost, 0);
    const winRate = totalWon + totalLost ? (totalWon / (totalWon + totalLost)) * 100 : 0;
    res.json({ months: rows.slice(-months), winRate, totalWon, totalLost });
  });

  app.get('/api/reports/summary', requireAuth, (req, res) => {
    const avg = db.prepare('SELECT AVG(value_cents) AS avg FROM deals').get().avg || 0;
    const ym = new Date().toISOString().slice(0, 7);
    const wonThisMonth = db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(d.value_cents), 0) AS sum_cents FROM deals d
         JOIN stages s ON s.id = d.stage_id
         WHERE s.is_won = 1 AND strftime('%Y-%m', d.closed_at) = ?`
      )
      .get(ym);
    res.json({ avgDealSizeCents: Math.round(avg), wonThisMonthCount: wonThisMonth.n, wonThisMonthSumCents: wonThisMonth.sum_cents });
  });

  // JSON 404 for unknown API routes (never fall through to the SPA/HTML).
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // ================= ADMIN SPA =================
  const distDir = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(distDir)) {
    app.use('/admin', express.static(distDir));
    app.get('/admin/*', (req, res) => res.sendFile(path.join(distDir, 'index.html')));
    app.get('/', (req, res) => res.redirect('/admin'));
  } else {
    app.get(['/', '/admin'], (req, res) =>
      res.status(503).type('html').send('<h1>Admin UI not built</h1><p>Run <code>npm run build</code> first.</p>')
    );
  }

  // JSON error handler — API consumers must never receive an HTML error page.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    if (res.headersSent) return next(err);
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  app.locals.db = db;
  return app;
}

module.exports = { createApp };
