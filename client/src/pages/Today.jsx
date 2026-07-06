import React, { useEffect, useState } from 'react';
import { Check, Clock, AlarmClockOff, Phone, Users2, CalendarClock } from 'lucide-react';
import { api } from '../api';
import { Card, Button, EmptyState, fmtDate } from '../components/ui.jsx';

const ICONS = { task: CalendarClock, call: Phone, meeting: Users2 };

function Bucket({ title, items, tone, onComplete, onSnooze, nav }) {
  return (
    <Card
      title={`${title} (${items.length})`}
      className={tone === 'overdue' && items.length ? 'border-red-800/60' : ''}
    >
      {items.length === 0 ? (
        <p className="text-sm text-zinc-500">Nothing here.</p>
      ) : (
        <div className="space-y-2">
          {items.map((a) => {
            const Icon = ICONS[a.type] || CalendarClock;
            return (
              <div
                key={a.id}
                className={`flex items-center gap-3 p-3 rounded-xl border ${
                  tone === 'overdue' ? 'border-red-900/50 bg-red-950/20' : 'border-zinc-800 bg-zinc-900/40'
                }`}
              >
                <Icon size={16} className={tone === 'overdue' ? 'text-red-400' : 'text-zinc-400'} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{a.title || `Untitled ${a.type}`}</p>
                  <p className={`text-xs ${tone === 'overdue' ? 'text-red-400' : 'text-zinc-500'}`}>
                    {fmtDate(a.due_at)}
                    {a.deal_id && (
                      <button className="ml-2 underline cursor-pointer hover:text-violet-400" onClick={() => nav('deal', { id: a.deal_id })}>
                        view deal
                      </button>
                    )}
                    {a.contact_id && (
                      <button className="ml-2 underline cursor-pointer hover:text-violet-400" onClick={() => nav('contact', { id: a.contact_id })}>
                        view contact
                      </button>
                    )}
                  </p>
                </div>
                <button
                  title="Complete"
                  onClick={() => onComplete(a.id)}
                  className="p-2 rounded-lg bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/40 cursor-pointer"
                >
                  <Check size={14} />
                </button>
                <button
                  title="Snooze +1 day"
                  onClick={() => onSnooze(a.id, 1)}
                  className="p-2 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                >
                  <Clock size={14} />
                </button>
                <button
                  title="Snooze +1 week"
                  onClick={() => onSnooze(a.id, 7)}
                  className="p-2 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                >
                  <AlarmClockOff size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export default function Today({ nav }) {
  const [buckets, setBuckets] = useState({ overdue: [], today: [], upcoming: [] });
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ type: 'task', title: '', due_at: '' });

  async function load() {
    setLoading(true);
    const b = await api.activitiesToday();
    setBuckets(b);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function complete(id) {
    await api.completeActivity(id);
    load();
  }
  async function snooze(id, days) {
    await api.snoozeActivity(id, days);
    load();
  }
  async function createActivity(e) {
    e.preventDefault();
    await api.createActivity({ ...form, due_at: form.due_at ? new Date(form.due_at).toISOString() : null });
    setForm({ type: 'task', title: '', due_at: '' });
    setShowNew(false);
    load();
  }

  const empty = !loading && buckets.overdue.length + buckets.today.length + buckets.upcoming.length === 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-bold">Today</h1>
          <p className="text-sm text-zinc-500">Everything due — overdue, today, and what's coming up.</p>
        </div>
        <Button onClick={() => setShowNew((v) => !v)}>+ New activity</Button>
      </div>

      {showNew && (
        <Card className="mb-4">
          <form onSubmit={createActivity} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label>Type</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="task">Task</option>
                <option value="call">Call</option>
                <option value="meeting">Meeting</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label>Title</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Follow up with…" required />
            </div>
            <div>
              <label>Due</label>
              <input type="datetime-local" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} />
            </div>
            <div className="sm:col-span-4">
              <Button type="submit">Save activity</Button>
            </div>
          </form>
        </Card>
      )}

      {empty ? (
        <EmptyState icon={CalendarClock} title="You're all caught up" hint="Create an activity to get reminders here." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Bucket title="Overdue" items={buckets.overdue} tone="overdue" onComplete={complete} onSnooze={snooze} nav={nav} />
          <Bucket title="Today" items={buckets.today} tone="today" onComplete={complete} onSnooze={snooze} nav={nav} />
          <Bucket title="Upcoming" items={buckets.upcoming} tone="upcoming" onComplete={complete} onSnooze={snooze} nav={nav} />
        </div>
      )}
    </div>
  );
}
