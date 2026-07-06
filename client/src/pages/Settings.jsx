import React, { useEffect, useState } from 'react';
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Card, Button, Toggle, TagChips } from '../components/ui.jsx';

function StageRow({ stage, onChange, onDelete }) {
  const { attributes, listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({ id: `stage-${stage.id}` });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `stage-${stage.id}` });
  const style = transform ? { transform: `translate3d(0, ${transform.y}px, 0)`, zIndex: isDragging ? 10 : 'auto' } : undefined;
  return (
    <div
      ref={(n) => { setDragRef(n); setDropRef(n); }}
      style={style}
      className={`flex items-center gap-3 p-3 rounded-xl border mb-2 bg-zinc-900/40 ${isOver ? 'border-violet-500' : 'border-zinc-800'}`}
    >
      <span {...listeners} {...attributes} className="cursor-grab text-zinc-600 touch-none"><GripVertical size={16} /></span>
      <input className="flex-1" value={stage.name} onChange={(e) => onChange({ ...stage, name: e.target.value })} />
      <input
        type="number"
        className="w-20"
        min="0"
        max="100"
        value={stage.default_probability}
        onChange={(e) => onChange({ ...stage, default_probability: Number(e.target.value) })}
      />
      <span className="text-xs text-zinc-500">%</span>
      <Toggle checked={!!stage.is_won} onChange={(v) => onChange({ ...stage, is_won: v ? 1 : 0, is_lost: v ? 0 : stage.is_lost })} label="Won" />
      <Toggle checked={!!stage.is_lost} onChange={(v) => onChange({ ...stage, is_lost: v ? 1 : 0, is_won: v ? 0 : stage.is_won })} label="Lost" />
      <button onClick={() => onDelete(stage.id)} className="text-red-400 hover:text-red-300 cursor-pointer"><Trash2 size={14} /></button>
    </div>
  );
}

export default function SettingsPage() {
  const [stages, setStages] = useState([]);
  const [tags, setTags] = useState([]);
  const [newTag, setNewTag] = useState({ name: '', color: '#8b5cf6' });
  const [settings, setSettings] = useState(null);
  const [saved, setSaved] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  async function loadStages() { setStages(await api.stages()); }
  useEffect(() => {
    loadStages();
    api.tags().then(setTags);
    api.settings().then(setSettings);
  }, []);

  async function saveStage(stage) {
    setStages((cur) => cur.map((s) => (s.id === stage.id ? stage : s)));
    await api.updateStage(stage.id, stage);
  }
  async function deleteStage(id) {
    if (!confirm('Delete this stage? Only allowed if it has no deals.')) return;
    try {
      await api.deleteStage(id);
      loadStages();
    } catch (e) {
      alert(e.message);
    }
  }
  async function addStage() {
    await api.createStage({ name: 'New Stage', default_probability: 10 });
    loadStages();
  }

  function handleDragEnd(e) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = stages.map((s) => `stage-${s.id}`);
    const oldIndex = ids.indexOf(active.id);
    const newIndex = ids.indexOf(over.id);
    const reordered = [...stages];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setStages(reordered);
    api.reorderStages(reordered.map((s) => s.id));
  }

  async function addTag(e) {
    e.preventDefault();
    if (!newTag.name.trim()) return;
    await api.createTag(newTag);
    setNewTag({ name: '', color: '#8b5cf6' });
    setTags(await api.tags());
  }
  async function removeTag(id) {
    await api.deleteTag(id);
    setTags(await api.tags());
  }

  async function saveSettings(e) {
    e.preventDefault();
    await api.saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Settings</h1>
        <p className="text-sm text-zinc-500">Pipeline stages, tags, and optional email digest.</p>
      </div>

      <Card title="Pipeline stages" actions={<Button variant="ghost" onClick={addStage}><Plus size={14} className="inline mr-1" /> Add stage</Button>}>
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          {stages.map((s) => (
            <StageRow key={s.id} stage={s} onChange={saveStage} onDelete={deleteStage} />
          ))}
        </DndContext>
      </Card>

      <Card title="Tags">
        <TagChips tags={tags} onRemove={(t) => removeTag(t.id)} />
        <form onSubmit={addTag} className="flex gap-2 mt-3">
          <input placeholder="New tag name" value={newTag.name} onChange={(e) => setNewTag({ ...newTag, name: e.target.value })} />
          <input type="color" className="w-14 p-1" value={newTag.color} onChange={(e) => setNewTag({ ...newTag, color: e.target.value })} />
          <Button type="submit">Add</Button>
        </form>
      </Card>

      {settings && (
        <Card title="Daily digest email (optional, BYO SMTP)">
          <p className="text-xs text-zinc-500 mb-3">
            Dealstack does not run an SMTP server or send email itself — that's intentionally out of scope for a
            self-contained one-time product. These fields are stored for a future daily-digest feature; wire up
            your own SMTP relay if you build on this.
          </p>
          <form onSubmit={saveSettings} className="space-y-3">
            <Toggle checked={settings.smtp_enabled === '1'} onChange={(v) => setSettings({ ...settings, smtp_enabled: v ? '1' : '0' })} label="Enable daily digest" />
            <div className="grid grid-cols-2 gap-3">
              <div><label>SMTP host</label><input value={settings.smtp_host} onChange={(e) => setSettings({ ...settings, smtp_host: e.target.value })} /></div>
              <div><label>SMTP port</label><input value={settings.smtp_port} onChange={(e) => setSettings({ ...settings, smtp_port: e.target.value })} /></div>
              <div><label>SMTP user</label><input value={settings.smtp_user} onChange={(e) => setSettings({ ...settings, smtp_user: e.target.value })} /></div>
              <div><label>SMTP password</label><input type="password" value={settings.smtp_pass} onChange={(e) => setSettings({ ...settings, smtp_pass: e.target.value })} /></div>
              <div><label>From address</label><input value={settings.smtp_from} onChange={(e) => setSettings({ ...settings, smtp_from: e.target.value })} /></div>
            </div>
            <Button type="submit">{saved ? 'Saved ✓' : 'Save settings'}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
