import React, { useState } from 'react';
import { UploadCloud, FileText, ArrowRight, Mail } from 'lucide-react';
import { api } from '../api';
import { Card, Button } from '../components/ui.jsx';

const FIELD_OPTIONS = {
  contacts: [
    { key: 'name', label: 'Full name (split first/last)' },
    { key: 'first_name', label: 'First name' },
    { key: 'last_name', label: 'Last name' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
    { key: 'title', label: 'Title' },
    { key: 'company', label: 'Company name' }
  ],
  companies: [
    { key: 'name', label: 'Name' },
    { key: 'domain', label: 'Domain' },
    { key: 'size', label: 'Size' }
  ],
  deals: [
    { key: 'title', label: 'Title' },
    { key: 'value', label: 'Value' },
    { key: 'stage', label: 'Stage name' },
    { key: 'contact_email', label: 'Contact email' },
    { key: 'company', label: 'Company name' }
  ]
};

export default function ImportWizard() {
  const [emlResults, setEmlResults] = useState(null);
  const [emlBusy, setEmlBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [entity, setEntity] = useState('contacts');
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [dedupe, setDedupe] = useState('skip');
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pickFile(f) {
    setFile(f);
    setErr('');
    setBusy(true);
    try {
      const p = await api.importCsvPreview(f);
      setPreview(p);
      setMapping({});
      setStep(2);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    setBusy(true);
    setErr('');
    try {
      const r = await api.importCsv(file, entity, mapping, dedupe);
      setReport(r);
      setStep(3);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep(1);
    setFile(null);
    setPreview(null);
    setMapping({});
    setReport(null);
    setErr('');
  }

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold">Import</h1>
        <p className="text-sm text-zinc-500">Upload a CSV → map columns → review the report. 3 steps, no magic.</p>
      </div>

      <div className="flex items-center gap-2 mb-4 text-xs text-zinc-500">
        <span className={step >= 1 ? 'text-violet-400 font-bold' : ''}>1. Upload</span>
        <ArrowRight size={12} />
        <span className={step >= 2 ? 'text-violet-400 font-bold' : ''}>2. Map columns</span>
        <ArrowRight size={12} />
        <span className={step >= 3 ? 'text-violet-400 font-bold' : ''}>3. Results</span>
      </div>

      {err && <p className="text-red-400 text-sm mb-3">{err}</p>}

      {step === 1 && (
        <Card>
          <div>
            <label>Import as</label>
            <select value={entity} onChange={(e) => setEntity(e.target.value)} className="max-w-xs mb-4">
              <option value="contacts">Contacts</option>
              <option value="companies">Companies</option>
              <option value="deals">Deals</option>
            </select>
          </div>
          <label
            className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-zinc-700 hover:border-violet-500 rounded-xl py-12 cursor-pointer text-zinc-400 hover:text-violet-400 transition-colors"
          >
            <UploadCloud size={28} />
            <span className="text-sm">{busy ? 'Reading file…' : 'Click to choose a CSV file'}</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && pickFile(e.target.files[0])} />
          </label>
        </Card>
      )}

      {step === 2 && preview && (
        <Card title={`Map columns → ${entity}`}>
          <p className="text-xs text-zinc-500 mb-3">Preview — first {preview.rows.length} of {preview.totalRows} rows</p>
          <div className="overflow-x-auto mb-4">
            <table className="w-full text-xs border border-zinc-800 rounded-lg">
              <thead>
                <tr className="bg-zinc-800/50">
                  {preview.headers.map((h) => <th key={h} className="px-2 py-1 text-left font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r, i) => (
                  <tr key={i} className="border-t border-zinc-800">
                    {preview.headers.map((h) => <td key={h} className="px-2 py-1 text-zinc-400">{r[h]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            {FIELD_OPTIONS[entity].map((f) => (
              <div key={f.key}>
                <label>{f.label}</label>
                <select value={mapping[f.key] || ''} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}>
                  <option value="">— Not mapped —</option>
                  {preview.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            ))}
          </div>

          <div className="mb-4">
            <label>Duplicate handling (matched by email/name)</label>
            <select value={dedupe} onChange={(e) => setDedupe(e.target.value)} className="max-w-xs">
              <option value="skip">Skip duplicates</option>
              <option value="update">Update duplicates</option>
            </select>
          </div>

          <div className="flex justify-between">
            <Button variant="ghost" onClick={reset}>Start over</Button>
            <Button onClick={runImport} disabled={busy}>{busy ? 'Importing…' : 'Run import'}</Button>
          </div>
        </Card>
      )}

      {step === 3 && report && (
        <Card title="Import complete">
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="bg-emerald-950/30 border border-emerald-900 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-emerald-400">{report.created}</p>
              <p className="text-xs text-zinc-500">Created</p>
            </div>
            <div className="bg-sky-950/30 border border-sky-900 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-sky-400">{report.updated}</p>
              <p className="text-xs text-zinc-500">Updated</p>
            </div>
            <div className="bg-zinc-800/50 border border-zinc-700 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-zinc-400">{report.skipped}</p>
              <p className="text-xs text-zinc-500">Skipped</p>
            </div>
          </div>
          <Button onClick={reset}><FileText size={13} className="inline mr-1" /> Import another file</Button>
        </Card>
      )}

      <Card title="Also: .eml email import" className="mt-6">
        <p className="text-xs text-zinc-500 mb-3">
          No magic BCC-in address here — that requires running a mail server, which defeats the point of a
          one-time, self-contained app. Instead, drag in .eml files exported from Gmail/Outlook/Apple Mail and
          we'll match them to contacts by email address automatically.
        </p>
        <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-zinc-700 hover:border-violet-500 rounded-xl py-8 cursor-pointer text-zinc-400 hover:text-violet-400 transition-colors">
          <Mail size={24} />
          <span className="text-sm">{emlBusy ? 'Importing…' : 'Click to choose .eml file(s)'}</span>
          <input
            type="file"
            accept=".eml,message/rfc822"
            multiple
            className="hidden"
            onChange={async (e) => {
              if (!e.target.files?.length) return;
              setEmlBusy(true);
              try {
                const r = await api.importEml(e.target.files);
                setEmlResults(r.results);
              } catch (err) {
                setErr(err.message);
              } finally {
                setEmlBusy(false);
              }
            }}
          />
        </label>
        {emlResults && (
          <div className="mt-3 space-y-1 text-xs">
            {emlResults.map((r, i) => (
              <p key={i} className={r.error ? 'text-red-400' : r.matched ? 'text-emerald-400' : 'text-zinc-400'}>
                {r.filename}: {r.error ? r.error : r.matched ? `matched contact #${r.contact_id}` : 'imported, no contact match'}
              </p>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
