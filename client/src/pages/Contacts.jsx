import React, { useEffect, useState } from 'react';
import { Search, Plus, Users } from 'lucide-react';
import { api } from '../api';
import { Card, Button, Modal, EmptyState, TagChips } from '../components/ui.jsx';

export default function Contacts({ nav }) {
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [tags, setTags] = useState([]);
  const [tagFilter, setTagFilter] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [companies, setCompanies] = useState([]);
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', phone: '', title: '', company_id: '' });

  async function load() {
    setContacts(await api.contacts({ search, tag: tagFilter }));
  }
  useEffect(() => { load(); }, [search, tagFilter]);
  useEffect(() => {
    api.tags().then(setTags);
    api.companies().then(setCompanies);
  }, []);

  async function createContact(e) {
    e.preventDefault();
    await api.createContact({ ...form, company_id: form.company_id || null });
    setForm({ first_name: '', last_name: '', email: '', phone: '', title: '', company_id: '' });
    setShowNew(false);
    load();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold">Contacts</h1>
          <p className="text-sm text-zinc-500">{contacts.length} total</p>
        </div>
        <Button onClick={() => setShowNew(true)}>
          <Plus size={14} className="inline mr-1" /> New contact
        </Button>
      </div>

      <div className="flex gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input className="pl-9" placeholder="Search name or email…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="max-w-[200px]">
          <option value="">All tags</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>

      {contacts.length === 0 ? (
        <EmptyState icon={Users} title="No contacts yet" hint="Add your first contact or import a CSV." />
      ) : (
        <Card>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b border-zinc-800">
                <th className="pb-2 font-medium">Name</th>
                <th className="pb-2 font-medium">Email</th>
                <th className="pb-2 font-medium">Title</th>
                <th className="pb-2 font-medium">Phone</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id} className="border-b border-zinc-900 hover:bg-zinc-800/40 cursor-pointer" onClick={() => nav('contact', { id: c.id })}>
                  <td className="py-2.5 font-medium">{c.first_name} {c.last_name}</td>
                  <td className="py-2.5 text-zinc-400">{c.email}</td>
                  <td className="py-2.5 text-zinc-400">{c.title}</td>
                  <td className="py-2.5 text-zinc-400">{c.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {showNew && (
        <Modal title="New contact" onClose={() => setShowNew(false)}>
          <form onSubmit={createContact} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label>First name</label><input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} autoFocus /></div>
              <div><label>Last name</label><input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
            </div>
            <div><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label>Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><label>Title</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            </div>
            <div>
              <label>Company</label>
              <select value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })}>
                <option value="">None</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" type="button" onClick={() => setShowNew(false)}>Cancel</Button>
              <Button type="submit">Create contact</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
