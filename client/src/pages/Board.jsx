import React, { useEffect, useState } from 'react';
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors, DragOverlay } from '@dnd-kit/core';
import { Plus, User } from 'lucide-react';
import { api } from '../api';
import { Card, Button, Modal, money, initials } from '../components/ui.jsx';

function DealCard({ deal, nav }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `deal-${deal.id}` });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: isDragging ? 50 : 'auto', opacity: isDragging ? 0.5 : 1 }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => !isDragging && nav('deal', { id: deal.id })}
      className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 mb-2 cursor-grab active:cursor-grabbing hover:border-violet-700 transition-colors touch-none"
    >
      <p className="text-sm font-semibold truncate">{deal.title}</p>
      <div className="flex items-center justify-between mt-2">
        <span className="text-sm font-bold text-emerald-400">{money(deal.value_cents, deal.currency)}</span>
        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-medium">{deal.probability}%</span>
      </div>
      {deal.contact_first_name || deal.contact_last_name ? (
        <div className="flex items-center gap-1.5 mt-2">
          <span className="w-5 h-5 rounded-full bg-violet-700/40 text-violet-200 text-[9px] font-bold flex items-center justify-center">
            {initials(deal.contact_first_name, deal.contact_last_name)}
          </span>
          <span className="text-xs text-zinc-500 truncate">{deal.contact_first_name} {deal.contact_last_name}</span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 mt-2 text-zinc-600">
          <User size={12} />
          <span className="text-xs">Unassigned</span>
        </div>
      )}
    </div>
  );
}

function StageColumn({ stage, nav, onAddDeal }) {
  const { setNodeRef, isOver } = useDroppable({ id: `stage-${stage.id}` });
  return (
    <div
      ref={setNodeRef}
      className={`flex-shrink-0 w-72 rounded-2xl border p-3 flex flex-col ${
        isOver ? 'border-violet-500 bg-violet-950/10' : 'border-zinc-800 bg-zinc-900/40'
      } ${stage.is_won ? 'border-emerald-800/50' : ''} ${stage.is_lost ? 'border-red-800/50' : ''}`}
    >
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-bold text-sm">{stage.name}</h3>
        <button onClick={() => onAddDeal(stage.id)} className="text-zinc-500 hover:text-violet-400 cursor-pointer" title="Add deal">
          <Plus size={14} />
        </button>
      </div>
      <div className="text-xs text-zinc-500 mb-3">
        {stage.count} deal{stage.count === 1 ? '' : 's'} · {money(stage.sum_cents)}
      </div>
      <div className="overflow-y-auto flex-1 min-h-[80px]">
        {stage.deals.map((d) => (
          <DealCard key={d.id} deal={d} nav={nav} />
        ))}
      </div>
    </div>
  );
}

export default function Board({ nav }) {
  const [board, setBoard] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [lostPrompt, setLostPrompt] = useState(null); // { dealId, stageId, index }
  const [reason, setReason] = useState('');
  const [newDealStage, setNewDealStage] = useState(null);
  const [newDeal, setNewDeal] = useState({ title: '', value_cents: '' });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  async function load() {
    setBoard(await api.board());
  }
  useEffect(() => { load(); }, []);

  function findDeal(id) {
    for (const s of board.stages) {
      const d = s.deals.find((x) => x.id === id);
      if (d) return { deal: d, stage: s };
    }
    return null;
  }

  async function performMove(dealId, stageId, index, lost_reason) {
    await api.moveDeal(dealId, { stage_id: stageId, position: index, lost_reason });
    load();
  }

  function handleDragEnd(e) {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const dealId = Number(String(active.id).replace('deal-', ''));
    const { stage: fromStage } = findDeal(dealId) || {};
    let targetStageId, index;

    if (String(over.id).startsWith('stage-')) {
      targetStageId = Number(String(over.id).replace('stage-', ''));
      const targetStage = board.stages.find((s) => s.id === targetStageId);
      index = targetStage.deals.filter((d) => d.id !== dealId).length;
    } else {
      const overDealId = Number(String(over.id).replace('deal-', ''));
      const { stage: overStage } = findDeal(overDealId) || {};
      if (!overStage) return;
      targetStageId = overStage.id;
      index = overStage.deals.filter((d) => d.id !== dealId).findIndex((d) => d.id === overDealId);
      if (index === -1) index = overStage.deals.length;
    }

    const targetStage = board.stages.find((s) => s.id === targetStageId);
    if (targetStage.is_lost) {
      setLostPrompt({ dealId, stageId: targetStageId, index });
      return;
    }
    performMove(dealId, targetStageId, index);
  }

  if (!board) return <p className="text-zinc-500">Loading board…</p>;

  const activeDeal = activeId ? findDeal(Number(String(activeId).replace('deal-', '')))?.deal : null;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold">Board</h1>
        <p className="text-sm text-zinc-500">Drag deals across stages. Won and Lost are drop targets too.</p>
      </div>
      <DndContext sensors={sensors} onDragStart={(e) => setActiveId(e.active.id)} onDragEnd={handleDragEnd}>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {board.stages.map((s) => (
            <StageColumn key={s.id} stage={s} nav={nav} onAddDeal={(id) => { setNewDealStage(id); setNewDeal({ title: '', value_cents: '' }); }} />
          ))}
        </div>
        <DragOverlay>
          {activeDeal ? (
            <div className="bg-zinc-900 border border-violet-600 rounded-xl p-3 w-64 shadow-2xl">
              <p className="text-sm font-semibold truncate">{activeDeal.title}</p>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {lostPrompt && (
        <Modal title="Why was this deal lost?" onClose={() => setLostPrompt(null)}>
          <label>Lost reason</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Budget, timing, chose competitor…" autoFocus />
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="ghost" onClick={() => setLostPrompt(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={!reason.trim()}
              onClick={async () => {
                await performMove(lostPrompt.dealId, lostPrompt.stageId, lostPrompt.index, reason.trim());
                setLostPrompt(null);
                setReason('');
              }}
            >
              Mark as Lost
            </Button>
          </div>
        </Modal>
      )}

      {newDealStage && (
        <Modal
          title="New deal"
          onClose={() => setNewDealStage(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createDeal({ title: newDeal.title, value_cents: Math.round(Number(newDeal.value_cents || 0) * 100), stage_id: newDealStage });
              setNewDealStage(null);
              load();
            }}
          >
            <label>Title</label>
            <input value={newDeal.title} onChange={(e) => setNewDeal({ ...newDeal, title: e.target.value })} required autoFocus />
            <label className="mt-3">Value (USD)</label>
            <input type="number" min="0" step="1" value={newDeal.value_cents} onChange={(e) => setNewDeal({ ...newDeal, value_cents: e.target.value })} />
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="ghost" type="button" onClick={() => setNewDealStage(null)}>Cancel</Button>
              <Button type="submit">Create deal</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
