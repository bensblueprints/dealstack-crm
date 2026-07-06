import React, { useEffect, useState } from 'react';
import { Search, Plus, Building2 } from 'lucide-react';
import { api } from '../api';
import { Card, Button, Modal, EmptyState } from '../components/ui.jsx';

export default function Companies({ nav }) {
  const [companies, setCompanies] = useState([]);
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: '', domain: '', size: '', notes: '' });

  async function load() {
    setCompanies(await api.companies({ search }));
  }
  useEffect(() => { load(); }, [search]);

  async function createCompany(e) {
    e.preventDefault();
    await api.createCompany(form);
    setForm({ name: '', domain: '', size: '', notes: '' });
    setShowNew(false);
    load();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold">Companies</h1>
          <p className="text-sm text-zinc-500">{companies.length} total</p>
        </div>
        <Button onClick={() => setShowNew(true)}>
          <Plus size={14} className="inline mr-1" /> New company
        </Button>
      </div>

      <div className="relative mb-4 max-w-sm">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input className="pl-9" placeholder="Search name or domain…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {companies.length === 0 ? (
        <EmptyState icon={Building2} title="No companies yet" hint="Add your first company or import a CSV." />
      ) : (
        <Card>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b border-zinc-800">
                <th className="pb-2 font-medium">Name</th>
                <th className="pb-2 font-medium">Domain</th>
                <th className="pb-2 font-medium">Size</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id} className="border-b border-zinc-900 hover:bg-zinc-800/40 cursor-pointer" onClick={() => nav('company', { id: c.id })}>
                  <td className="py-2.5 font-medium">{c.name}</td>
                  <td className="py-2.5 text-zinc-400">{c.domain}</td>
                  <td className="py-2.5 text-zinc-400">{c.size}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {showNew && (
        <Modal title="New company" onClose={() => setShowNew(false)}>
          <form onSubmit={createCompany} className="space-y-3">
            <div><label>Name</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus /></div>
            <div><label>Domain</label><input value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} placeholder="acme.com" /></div>
            <div><label>Size</label><input value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} placeholder="1-10, 11-50…" /></div>
            <div><label>Notes</label><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" type="button" onClick={() => setShowNew(false)}>Cancel</Button>
              <Button type="submit">Create company</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
