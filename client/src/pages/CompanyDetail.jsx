import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import { Card, Button, money } from '../components/ui.jsx';
import Timeline from '../components/Timeline.jsx';

export default function CompanyDetail({ id, nav }) {
  const [company, setCompany] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [deals, setDeals] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [noteBody, setNoteBody] = useState('');

  async function load() {
    setCompany(await api.getCompany(id));
    setContacts(await api.contacts({ company_id: id }));
    setDeals(await api.deals({ company_id: id }));
    setTimeline(await api.timeline('company', id));
  }
  useEffect(() => { load(); }, [id]);

  async function addNote(e) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    await api.createNote({ body: noteBody, entity_type: 'company', entity_id: id });
    setNoteBody('');
    load();
  }

  async function remove() {
    if (!confirm('Delete this company? Linked contacts/deals will be unlinked, not deleted.')) return;
    await api.deleteCompany(id);
    nav('companies');
  }

  if (!company) return <p className="text-zinc-500">Loading…</p>;

  return (
    <div>
      <button onClick={() => nav('companies')} className="flex items-center gap-1 text-sm text-zinc-400 hover:text-white mb-4 cursor-pointer">
        <ArrowLeft size={14} /> Back to companies
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-4">
          <Card
            title="Company"
            actions={<button onClick={remove} className="text-red-400 hover:text-red-300 cursor-pointer"><Trash2 size={14} /></button>}
          >
            <h2 className="text-lg font-bold">{company.name}</h2>
            {company.domain && <p className="text-sm text-zinc-400">{company.domain}</p>}
            {company.size && <p className="text-sm text-zinc-400">{company.size} employees</p>}
            {company.notes && <p className="text-sm text-zinc-400 mt-2 whitespace-pre-wrap">{company.notes}</p>}
          </Card>

          <Card title={`Contacts (${contacts.length})`}>
            {contacts.length === 0 ? (
              <p className="text-sm text-zinc-500 flex items-center gap-2"><Users size={14} /> None yet</p>
            ) : (
              <div className="space-y-1.5">
                {contacts.map((c) => (
                  <button key={c.id} onClick={() => nav('contact', { id: c.id })} className="block w-full text-left text-sm hover:text-violet-400 cursor-pointer">
                    {c.first_name} {c.last_name}
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card title={`Deals (${deals.length})`}>
            {deals.length === 0 ? (
              <p className="text-sm text-zinc-500">None yet</p>
            ) : (
              <div className="space-y-1.5">
                {deals.map((d) => (
                  <button key={d.id} onClick={() => nav('deal', { id: d.id })} className="flex justify-between w-full text-left text-sm hover:text-violet-400 cursor-pointer">
                    <span>{d.title}</span>
                    <span className="text-zinc-400">{money(d.value_cents, d.currency)}</span>
                  </button>
                ))}
              </div>
            )}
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
