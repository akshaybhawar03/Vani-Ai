/**
 * app/components/RemindersPanel.js
 * ------------------------------------------------------------
 * Follow-up aur reminder calls.
 *
 * Do tareeke se reminder banta hai:
 *   1. Automatic — call me "somvaar ko call karna" nikla to lead ke saath hi ban jaata hai
 *   2. Manual — neeche wala chhota form
 *
 * "📞 Ab call karo" dabane se Call tab khul jaata hai, reminder mode
 * aur detail pehle se bhari hui — bas call shuru karo.
 */

'use client';

import { useState } from 'react';

function due(r) {
  if (!r.due_at) return { text: '—', late: false };
  const d = new Date(r.due_at);
  if (isNaN(d.getTime())) return { text: r.due_at, late: false };
  return {
    text: d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
    late: !r.done && d.getTime() < Date.now(),
  };
}

export default function RemindersPanel({ store, loading, reload, onCallReminder }) {
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ title: '', phone: '', due_at: '', note: '' });
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');
  const reminders = store?.reminders || [];
  const pending = reminders.filter((r) => !r.done);

  async function patch(id, patchObj) {
    setBusy(id);
    try {
      await fetch('/api/leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'reminder', id, patch: patchObj }),
      });
      await reload();
    } finally { setBusy(''); }
  }

  async function remove(id) {
    setBusy(id);
    try {
      await fetch(`/api/leads?kind=reminder&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      await reload();
    } finally { setBusy(''); }
  }

  async function add(e) {
    e.preventDefault();
    setErr('');
    if (!form.title.trim() || !form.due_at) { setErr('Title aur date/time dono chahiye.'); return; }
    setAdding(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminder: { ...form, due_at: new Date(form.due_at).toISOString() } }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Add fail');
      setForm({ title: '', phone: '', due_at: '', note: '' });
      await reload();
    } catch (e2) { setErr(e2.message); }
    finally { setAdding(false); }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Reminders</h2>
        <p>{pending.length} baaki — call me jo tay hua, wo apne aap yahan aa jaata hai</p>
        <div className="panel-actions">
          <button className="btn sm" onClick={reload} disabled={loading}>
            {loading ? 'ruko…' : 'Refresh'}
          </button>
        </div>
      </div>

      {reminders.length === 0 ? (
        <div className="blank-mini">
          <b>Koi reminder nahi.</b><br />
          Call me “somvaar ko call karna” jaisi baat hui to reminder khud ban jaayega — ya neeche
          se manually add karo.
        </div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Kab</th><th>Kaam</th><th>Phone</th><th /></tr>
            </thead>
            <tbody>
              {reminders.map((r) => {
                const d = due(r);
                return (
                  <tr key={r.id} className={busy === r.id ? 'busy' : r.done ? 'done' : undefined}>
                    <td className="tight num">
                      {d.text}{' '}
                      {d.late && <span className="badge late">late</span>}
                    </td>
                    <td>
                      <div className="cell-main">{r.title}</div>
                      {r.note && <div className="cell-sub">{r.note}</div>}
                    </td>
                    <td className="tight num">{r.phone || <span className="muted">—</span>}</td>
                    <td className="tight">
                      <div className="btn-row">
                        {!r.done && (
                          <button className="btn sm" onClick={() => onCallReminder(r)}>Ab call karo</button>
                        )}
                        <button className="btn sm quiet" onClick={() => patch(r.id, { done: !r.done })}>
                          {r.done ? 'wapas kholo' : 'ho gaya'}
                        </button>
                        <button
                          className="btn icon"
                          onClick={() => remove(r.id)}
                          aria-label="Reminder delete karo"
                        >
                          ✕
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="sect">Naya reminder add karo</div>
      {err && <div className="note bad"><span>{err}</span></div>}
      <form onSubmit={add} className="rem-form">
        <input
          type="text" placeholder="Kaam — jaise: Sharma Sweets ko follow-up"
          value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
        <input
          type="datetime-local"
          value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })}
        />
        <input
          type="text" placeholder="Phone (optional)"
          value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <input
          type="text" placeholder="Note (optional)"
          value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
        <button className="btn navy" type="submit" disabled={adding}>
          {adding ? 'add ho raha hai…' : 'Reminder add karo'}
        </button>
      </form>
    </div>
  );
}
