import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trash2, Mail, Building2 } from 'lucide-react';
import { api } from '../api';
import { Card, Button, TagChips } from '../components/ui.jsx';
import Timeline from '../components/Timeline.jsx';

export default function ContactDetail({ id, nav }) {
  const [contact, setContact] = useState(null);
  const [company, setCompany] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [tags, setTags] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [noteBody, setNoteBody] = useState('');
  const [emailForm, setEmailForm] = useState(null);

  async function load() {
    const c = await api.getContact(id);
    setContact(c);
    if (c.company_id) setCompany(await api.getCompany(c.company_id));
    else setCompany(null);
    setTimeline(await api.timeline('contact', id));
    setTags(await api.taggingsFor('contact', id));
  }
  useEffect(() => { load(); }, [id]);
  useEffect(() => { api.tags().then(setAllTags); }, []);

  async function addNote(e) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    await api.createNote({ body: noteBody, entity_type: 'contact', entity_id: id });
    setNoteBody('');
    load();
  }

  async function logEmail(e) {
    e.preventDefault();
    await api.createEmail({ ...emailForm, contact_id: id });
    setEmailForm(null);
    load();
  }

  async function remove() {
    if (!confirm('Delete this contact? This cannot be undone.')) return;
    await api.deleteContact(id);
    nav('contacts');
  }

  if (!contact) return <p className="text-zinc-500">Loading…</p>;

  return (
    <div>
      <button onClick={() => nav('contacts')} className="flex items-center gap-1 text-sm text-zinc-400 hover:text-white mb-4 cursor-pointer">
        <ArrowLeft size={14} /> Back to contacts
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-4">
          <Card
            title="Contact"
            actions={<button onClick={remove} className="text-red-400 hover:text-red-300 cursor-pointer"><Trash2 size={14} /></button>}
          >
            <h2 className="text-lg font-bold">{contact.first_name} {contact.last_name}</h2>
            {contact.title && <p className="text-sm text-zinc-400">{contact.title}</p>}
            {contact.email && <p className="text-sm text-zinc-400 mt-2">{contact.email}</p>}
            {contact.phone && <p className="text-sm text-zinc-400">{contact.phone}</p>}
            {company && (
              <button onClick={() => nav('company', { id: company.id })} className="flex items-center gap-1.5 text-sm text-violet-400 hover:text-violet-300 mt-3 cursor-pointer">
                <Building2 size={13} /> {company.name}
              </button>
            )}
            <div className="mt-3">
              <TagChips
                tags={tags}
                onRemove={async (t) => { await api.untagEntity(t.id, 'contact', id); load(); }}
              />
              <select
                className="mt-2"
                value=""
                onChange={async (e) => { if (e.target.value) { await api.tagEntity(Number(e.target.value), 'contact', id); load(); } }}
              >
                <option value="">+ Add tag…</option>
                {allTags.filter((t) => !tags.find((x) => x.id === t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <Button className="w-full mt-4" variant="ghost" onClick={() => setEmailForm({ subject: '', body_text: '', direction: 'out' })}>
              <Mail size={13} className="inline mr-1" /> Log email
            </Button>
          </Card>

          {emailForm && (
            <Card title="Log email">
              <form onSubmit={logEmail} className="space-y-2">
                <select value={emailForm.direction} onChange={(e) => setEmailForm({ ...emailForm, direction: e.target.value })}>
                  <option value="out">Sent</option>
                  <option value="in">Received</option>
                </select>
                <input placeholder="Subject" value={emailForm.subject} onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })} />
                <textarea rows={3} placeholder="Body" value={emailForm.body_text} onChange={(e) => setEmailForm({ ...emailForm, body_text: e.target.value })} />
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" type="button" onClick={() => setEmailForm(null)}>Cancel</Button>
                  <Button type="submit">Save</Button>
                </div>
              </form>
            </Card>
          )}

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
