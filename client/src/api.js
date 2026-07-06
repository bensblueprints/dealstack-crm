async function req(method, url, body) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(url, opts);
  if (r.status === 401) throw Object.assign(new Error('Unauthorized'), { unauthorized: true });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}

function qs(params) {
  const s = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') s.set(k, v);
  });
  const str = s.toString();
  return str ? `?${str}` : '';
}

export const api = {
  me: () => req('GET', '/api/me'),
  login: (password) => req('POST', '/api/login', { password }),
  logout: () => req('POST', '/api/logout'),
  health: () => req('GET', '/api/health'),

  settings: () => req('GET', '/api/settings'),
  saveSettings: (s) => req('PUT', '/api/settings', s),

  stages: () => req('GET', '/api/stages'),
  createStage: (s) => req('POST', '/api/stages', s),
  updateStage: (id, s) => req('PUT', `/api/stages/${id}`, s),
  reorderStages: (ids) => req('PUT', '/api/stages/reorder', { ids }),
  deleteStage: (id) => req('DELETE', `/api/stages/${id}`),

  companies: (params) => req('GET', `/api/companies${qs(params)}`),
  createCompany: (c) => req('POST', '/api/companies', c),
  getCompany: (id) => req('GET', `/api/companies/${id}`),
  updateCompany: (id, c) => req('PUT', `/api/companies/${id}`, c),
  deleteCompany: (id) => req('DELETE', `/api/companies/${id}`),

  contacts: (params) => req('GET', `/api/contacts${qs(params)}`),
  createContact: (c) => req('POST', '/api/contacts', c),
  getContact: (id) => req('GET', `/api/contacts/${id}`),
  updateContact: (id, c) => req('PUT', `/api/contacts/${id}`, c),
  deleteContact: (id) => req('DELETE', `/api/contacts/${id}`),

  deals: (params) => req('GET', `/api/deals${qs(params)}`),
  createDeal: (d) => req('POST', '/api/deals', d),
  getDeal: (id) => req('GET', `/api/deals/${id}`),
  updateDeal: (id, d) => req('PUT', `/api/deals/${id}`, d),
  deleteDeal: (id) => req('DELETE', `/api/deals/${id}`),
  moveDeal: (id, payload) => req('POST', `/api/deals/${id}/move`, payload),

  board: () => req('GET', '/api/board'),

  activitiesToday: () => req('GET', '/api/activities/today'),
  activities: (params) => req('GET', `/api/activities${qs(params)}`),
  createActivity: (a) => req('POST', '/api/activities', a),
  updateActivity: (id, a) => req('PUT', `/api/activities/${id}`, a),
  deleteActivity: (id) => req('DELETE', `/api/activities/${id}`),
  completeActivity: (id) => req('POST', `/api/activities/${id}/complete`),
  snoozeActivity: (id, days) => req('POST', `/api/activities/${id}/snooze`, { days }),

  notes: (entity_type, entity_id) => req('GET', `/api/notes${qs({ entity_type, entity_id })}`),
  createNote: (n) => req('POST', '/api/notes', n),
  deleteNote: (id) => req('DELETE', `/api/notes/${id}`),

  emails: (params) => req('GET', `/api/emails${qs(params)}`),
  createEmail: (e) => req('POST', '/api/emails', e),
  deleteEmail: (id) => req('DELETE', `/api/emails/${id}`),

  tags: () => req('GET', '/api/tags'),
  createTag: (t) => req('POST', '/api/tags', t),
  deleteTag: (id) => req('DELETE', `/api/tags/${id}`),
  taggingsFor: (entity_type, entity_id) => req('GET', `/api/taggings${qs({ entity_type, entity_id })}`),
  tagEntity: (tag_id, entity_type, entity_id) => req('POST', '/api/taggings', { tag_id, entity_type, entity_id }),
  untagEntity: (tag_id, entity_type, entity_id) => req('DELETE', '/api/taggings', { tag_id, entity_type, entity_id }),

  timeline: (entityType, id) => req('GET', `/api/timeline/${entityType}/${id}`),

  reportsPipeline: () => req('GET', '/api/reports/pipeline'),
  reportsWinrate: (months) => req('GET', `/api/reports/winrate${qs({ months })}`),
  reportsSummary: () => req('GET', '/api/reports/summary'),

  importCsvPreview: async (file) => {
    const fd = new FormData();
    fd.append('file', file);
    const r = await fetch('/api/import/csv/preview', { method: 'POST', body: fd, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Preview failed');
    return j;
  },
  importCsv: async (file, entity, mapping, dedupe) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity', entity);
    fd.append('mapping', JSON.stringify(mapping));
    fd.append('dedupe', dedupe);
    const r = await fetch('/api/import/csv', { method: 'POST', body: fd, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Import failed');
    return j;
  },
  importEml: async (files) => {
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append('files', f));
    const r = await fetch('/api/import/eml', { method: 'POST', body: fd, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Import failed');
    return j;
  }
};
