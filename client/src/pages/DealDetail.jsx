import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Card, Button, money, TagChips } from '../components/ui.jsx';
import Timeline from '../components/Timeline.jsx';

export default function DealDetail({ id, nav }) {
  const [deal, setDeal] = useState(null);
  const [stages, setStages] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [tags, setTags] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [noteBody, setNoteBody] = useState('');
  const [form, setForm] = useState(null);

  async function load() {
    const d = await api.getDeal(id);
    setDeal(d);
    setForm({
      title: d.title,
      value_cents: d.value_cents / 100,
      currency: d.currency,
      probability: d.probability,
      contact_id: d.contact_id || '',
      company_id: d.company_id || '',
      expected_close: d.expected_close ? d.expected_close.slice(0, 10) : ''
    });
    setTimeline(await api.timeline('deal', id));
    setTags(await api.taggingsFor('deal', id));
  }
  useEffect(() => { load(); }, [id]);
  useEffect(() => {
    api.stages().then(setStages);
    api.contacts().then(setContacts);
    api.companies().then(setCompanies);
    api.tags().then(setAllTags);
  }, []);

  async function save(e) {
    e.preventDefault();
    await api.updateDeal(id, {
      ...form,
      value_cents: Math.round(Number(form.value_cents) * 100),
      contact_id: form.contact_id || null,
      company_id: form.company_id || null,
      expected_close: form.expected_close || null
    });
    load();
  }

  async function moveStage(stageId) {
    const stage = stages.find((s) => s.id === Number(stageId));
    let lost_reason;
    if (stage?.is_lost) {
      lost_reason = prompt('Why was this deal lost?') || 'Unspecified';
    }
    await api.moveDeal(id, { stage_id: Number(stageId), position: 0, lost_reason });
    load();
  }

  async function remove() {
    if (!confirm('Delete this deal?')) return;
    await api.deleteDeal(id);
    nav('board');
  }

  async function addNote(e) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    await api.createNote({ body: noteBody, entity_type: 'deal', entity_id: id });
    setNoteBody('');
    load();
  }

  if (!deal || !form) return <p className="text-zinc-500">Loading…</p>;
  const stage = stages.find((s) => s.id === deal.stage_id);

  return (
    <div>
      <button onClick={() => nav('board')} className="flex items-center gap-1 text-sm text-zinc-400 hover:text-white mb-4 cursor-pointer">
        <ArrowLeft size={14} /> Back to board
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-4">
          <Card
            title="Deal"
            actions={<button onClick={remove} className="text-red-400 hover:text-red-300 cursor-pointer"><Trash2 size={14} /></button>}
          >
            <form onSubmit={save} className="space-y-3">
              <div><label>Title</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label>Value (USD)</label><input type="number" value={form.value_cents} onChange={(e) => setForm({ ...form, value_cents: e.target.value })} /></div>
                <div><label>Probability %</label><input type="number" min="0" max="100" value={form.probability} onChange={(e) => setForm({ ...form, probability: e.target.value })} /></div>
              </div>
              <div>
                <label>Stage</label>
                <select value={deal.stage_id} onChange={(e) => moveStage(e.target.value)}>
                  {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label>Contact</label>
                <select value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })}>
                  <option value="">None</option>
                  {contacts.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
                </select>
              </div>
              <div>
                <label>Company</label>
                <select value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })}>
                  <option value="">None</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><label>Expected close</label><input type="date" value={form.expected_close} onChange={(e) => setForm({ ...form, expected_close: e.target.value })} /></div>
              {deal.lost_reason && (
                <p className="text-xs text-red-400">Lost reason: {deal.lost_reason}</p>
              )}
              <Button type="submit" className="w-full">Save changes</Button>
            </form>
            <div className="mt-3">
              <TagChips tags={tags} onRemove={async (t) => { await api.untagEntity(t.id, 'deal', id); load(); }} />
              <select
                className="mt-2"
                value=""
                onChange={async (e) => { if (e.target.value) { await api.tagEntity(Number(e.target.value), 'deal', id); load(); } }}
              >
                <option value="">+ Add tag…</option>
                {allTags.filter((t) => !tags.find((x) => x.id === t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </Card>

          <Card title="Add note">
            <form onSubmit={addNote} className="space-y-2">
              <textarea rows={3} value={noteBody} onChange={(e) => setNoteBody(e.target.value)} placeholder="Write a note…" />
              <Button type="submit" className="w-full">Save note</Button>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card title="Timeline">
            <Timeline items={timeline} />
          </Card>
        </div>
      </div>
    </div>
  );
}
