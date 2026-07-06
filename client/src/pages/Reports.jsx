import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from 'recharts';
import { api } from '../api';
import { Card, Toggle, money } from '../components/ui.jsx';

export default function Reports() {
  const [pipeline, setPipeline] = useState([]);
  const [winrate, setWinrate] = useState(null);
  const [summary, setSummary] = useState(null);
  const [weighted, setWeighted] = useState(false);

  useEffect(() => {
    api.reportsPipeline().then(setPipeline);
    api.reportsWinrate(12).then(setWinrate);
    api.reportsSummary().then(setSummary);
  }, []);

  const pipelineData = pipeline.map((p) => ({
    name: p.name,
    value: (weighted ? p.weighted_cents : p.sum_cents) / 100
  }));

  const winrateData = (winrate?.months || []).map((m) => ({
    month: m.month,
    rate: m.won + m.lost ? +((m.won / (m.won + m.lost)) * 100).toFixed(1) : 0
  }));

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold">Reports</h1>
        <p className="text-sm text-zinc-500">Pipeline health at a glance.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Card>
          <p className="text-xs text-zinc-500 uppercase font-bold">Avg deal size</p>
          <p className="text-2xl font-bold mt-1">{summary ? money(summary.avgDealSizeCents) : '—'}</p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500 uppercase font-bold">Won this month</p>
          <p className="text-2xl font-bold mt-1">{summary ? summary.wonThisMonthCount : '—'}</p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500 uppercase font-bold">Won value (mo.)</p>
          <p className="text-2xl font-bold mt-1">{summary ? money(summary.wonThisMonthSumCents) : '—'}</p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500 uppercase font-bold">Win rate</p>
          <p className="text-2xl font-bold mt-1">{winrate ? `${winrate.winRate.toFixed(1)}%` : '—'}</p>
        </Card>
      </div>

      <Card
        title="Pipeline value by stage"
        actions={<Toggle checked={weighted} onChange={setWeighted} label="Weighted by probability" />}
        className="mb-4"
      >
        <div style={{ width: '100%', height: 280 }}>
          <ResponsiveContainer>
            <BarChart data={pipelineData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="name" stroke="#71717a" fontSize={12} />
              <YAxis stroke="#71717a" fontSize={12} />
              <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }} formatter={(v) => `$${v.toLocaleString()}`} />
              <Bar dataKey="value" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Win rate by month">
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <LineChart data={winrateData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="month" stroke="#71717a" fontSize={12} />
              <YAxis stroke="#71717a" fontSize={12} domain={[0, 100]} />
              <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }} formatter={(v) => `${v}%`} />
              <Line type="monotone" dataKey="rate" stroke="#22d3ee" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
