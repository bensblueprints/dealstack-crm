import React from 'react';
import { StickyNote, Phone, Users2, CalendarClock, Mail, ArrowRightLeft, CheckCircle2 } from 'lucide-react';
import { fmtDate } from './ui.jsx';

const ACT_ICON = { task: CalendarClock, call: Phone, meeting: Users2 };

export default function Timeline({ items }) {
  if (!items || items.length === 0) {
    return <p className="text-sm text-zinc-500">No activity yet.</p>;
  }
  return (
    <div className="space-y-3">
      {items.map((it) => {
        if (it.kind === 'note') {
          return (
            <div key={`note-${it.id}`} className="flex gap-3">
              <StickyNote size={15} className="text-amber-400 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm whitespace-pre-wrap">{it.data.body}</p>
                <p className="text-xs text-zinc-500 mt-0.5">{fmtDate(it.at)}</p>
              </div>
            </div>
          );
        }
        if (it.kind === 'activity') {
          const Icon = ACT_ICON[it.data.type] || CalendarClock;
          return (
            <div key={`act-${it.id}`} className="flex gap-3">
              <Icon size={15} className={`mt-0.5 flex-shrink-0 ${it.data.done_at ? 'text-emerald-400' : 'text-zinc-400'}`} />
              <div className="min-w-0">
                <p className="text-sm">
                  {it.data.title || `Untitled ${it.data.type}`}
                  {it.data.done_at && <CheckCircle2 size={12} className="inline ml-1.5 text-emerald-400" />}
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {it.data.done_at ? `Completed ${fmtDate(it.data.done_at)}` : `Due ${fmtDate(it.data.due_at)}`}
                </p>
              </div>
            </div>
          );
        }
        if (it.kind === 'email') {
          return (
            <div key={`email-${it.id}`} className="flex gap-3">
              <Mail size={15} className="text-sky-400 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">
                  {it.data.direction === 'in' ? '← ' : '→ '}
                  {it.data.subject || '(no subject)'}
                </p>
                {it.data.body_text && <p className="text-xs text-zinc-400 line-clamp-2 mt-0.5">{it.data.body_text.slice(0, 200)}</p>}
                <p className="text-xs text-zinc-500 mt-0.5">
                  {fmtDate(it.at)} · {it.data.source === 'eml' ? '.eml import' : 'logged manually'}
                </p>
              </div>
            </div>
          );
        }
        if (it.kind === 'stage_change') {
          return (
            <div key={`stage-${it.id}`} className="flex gap-3">
              <ArrowRightLeft size={15} className="text-violet-400 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm">Stage changed</p>
                <p className="text-xs text-zinc-500 mt-0.5">{fmtDate(it.at)}</p>
              </div>
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}
