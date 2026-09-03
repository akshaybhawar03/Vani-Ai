/**
 * app/components/LeadsPanel.js
 * ------------------------------------------------------------
 * Saari calls ka nateeja ek jagah. Yahan se aap:
 *   - lead ka status badal sakte ho (new / contacted / won / lost)
 *   - CSV export kar sakte ho (memory mode me ye ZAROORI hai)
 *   - transcript padh sakte ho
 */

'use client';

import { useState } from 'react';

const STATUSES = ['new', 'contacted', 'won', 'lost', 'do_not_call'];

function toCsv(leads) {
  const cols = [
    'created_at', 'name', 'phone', 'email', 'business_name', 'need', 'budget',
    'interest', 'status', 'next_step', 'language', 'call_mode', 'duration_sec', 'summary',
  ];
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...leads.map((l) => cols.map((c) => esc(l[c])).join(','))].join('\n');
}

function download(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LeadsPanel({ store, loading, reload }) {
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState('');
  const leads = store?.leads || [];

  async function patch(id, patchObj) {
    setBusy(id);
    try {
      await fetch('/api/leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'lead', id, patch: patchObj }),
      });
      await reload();
    } finally { setBusy(''); }
  }

  async function remove(id) {
    if (!window.confirm('Ye lead delete kar dein? Wapas nahi aayega.')) return;
    setBusy(id);
    try {
      await fetch(`/api/leads?kind=lead&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      await reload();
    } finally { setBusy(''); }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Leads</h2>
        <p>Har call ke baad AI khud transcript se detail nikaal ke yahan daalta hai</p>
        <div className="panel-actions">
          <button className="btn sm" onClick={reload} disabled={loading}>
            {loading ? 'ruko…' : 'Refresh'}
          </button>
          <button
            className="btn sm"
            disabled={leads.length === 0}
            onClick={() => download(`vaani-leads-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(leads))}
          >
            CSV export
          </button>
        </div>
      </div>

      {store && !store.persistent && leads.length > 0 && (
        <div className="note warn">
          <span>
            <b>Memory mode chal raha hai.</b> Server restart hone pe ye {leads.length} lead udd
            jaayenge. CSV export kar lo, ya Firestore laga do (SETUP-GUIDE section 6).
          </span>
        </div>
      )}

      {leads.length === 0 ? (
        <div className="blank-mini">
          <b>Abhi koi lead nahi.</b><br />
          Call tab me ek call karo — khatam hone pe lead khud yahan aa jaayega.
        </div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Kab</th><th>Naam / business</th><th>Phone</th><th>Zaroorat</th>
                <th>Interest</th><th>Status</th><th />
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <LeadRow
                  key={l.id}
                  lead={l}
                  open={openId === l.id}
                  busy={busy === l.id}
                  onToggle={() => setOpenId(openId === l.id ? null : l.id)}
                  onStatus={(s) => patch(l.id, { status: s })}
                  onDelete={() => remove(l.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Ek row + click karne pe transcript khulta hai */
function LeadRow({ lead, open, busy, onToggle, onStatus, onDelete }) {
  const when = lead.created_at
    ? new Date(lead.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
    : '—';

  return (
    <>
      <tr className={busy ? 'busy' : undefined}>
        <td className="tight num">{when}</td>
        <td>
          <div className="cell-main">{lead.name || 'naam nahi mila'}</div>
          {lead.business_name && <div className="cell-sub">{lead.business_name}</div>}
        </td>
        <td className="tight num">{lead.phone || <span className="muted">—</span>}</td>
        <td style={{ maxWidth: 240 }}>{lead.need || <span className="muted">—</span>}</td>
        <td><span className={`badge ${lead.interest || 'cold'}`}>{lead.interest || 'cold'}</span></td>
        <td>
          <select value={lead.status || 'new'} onChange={(e) => onStatus(e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </td>
        <td className="tight">
          <div className="btn-row">
            <button className="btn sm quiet" onClick={onToggle}>{open ? 'band karo' : 'detail'}</button>
            <button className="btn icon" onClick={onDelete} aria-label="Lead delete karo">✕</button>
          </div>
        </td>
      </tr>

      {open && (
        <tr>
          <td className="detail-cell" colSpan={7}>
            {lead.summary && <p style={{ margin: '0 0 8px' }}><b>Summary:</b> {lead.summary}</p>}
            {lead.next_step && <p style={{ margin: '0 0 8px' }}><b>Agla step:</b> {lead.next_step}</p>}
            {lead.handoff_to_human && (
              <div className="note bad" style={{ margin: '0 0 8px' }}>
                <span>Ye insaan se baat karna chahte hain — aap khud call karo.</span>
              </div>
            )}
            {Array.isArray(lead.transcript) && lead.transcript.length > 0 && (
              <div className="ledger">
                <div className="ledger-scroll" style={{ maxHeight: 210, minHeight: 0 }}>
                  {lead.transcript.map((m, i) => (
                    <div key={i} className={`turn ${m.role === 'user' ? 'customer' : 'agent'}`}>
                      <div className="turn-who">{m.role === 'user' ? 'Customer' : 'Agent'}</div>
                      <div className="turn-words">{m.content}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
