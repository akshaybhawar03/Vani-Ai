/**
 * app/page.js
 * ------------------------------------------------------------
 * Vaani ka console. Yahan sirf "glue" hai:
 *   - settings state (business / language / mode / voice)
 *   - call ka hook (yahan rakha hai taaki tab badalne pe call na kate)
 *   - leads + reminders ka data
 *
 * Asli kaam: lib/useVaaniCall.js aur components/ me hai.
 */

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_BUSINESS_ID, getBusiness } from '../config/business.js';
import { useVaaniCall } from '../lib/useVaaniCall.js';
import SettingsCard from './components/SettingsCard.js';
import CallPanel from './components/CallPanel.js';
import LeadsPanel from './components/LeadsPanel.js';
import RemindersPanel from './components/RemindersPanel.js';
import SetupPanel from './components/SetupPanel.js';

const DEFAULTS = {
  businessId: DEFAULT_BUSINESS_ID,
  langKey: 'hinglish',
  mode: 'inbound',
  useWhisper: false,
  bargeIn: true,
  fast: false,
  silenceMs: 1200,
  leadNote: '',
  reminderNote: '',
};

const TABS = [
  { key: 'call', label: 'Call' },
  { key: 'leads', label: 'Leads' },
  { key: 'reminders', label: 'Reminders' },
  { key: 'help', label: 'Help' },
];

function mmss(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function Dashboard() {
  const [tab, setTab] = useState('call');
  const [settings, setSettings] = useState(DEFAULTS);
  const [store, setStore] = useState(null);
  const [loadingStore, setLoadingStore] = useState(false);

  const business = useMemo(() => getBusiness(settings.businessId), [settings.businessId]);
  const update = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), []);

  /** Leads + reminders dono ek hi route se aate hain */
  const loadStore = useCallback(async () => {
    setLoadingStore(true);
    try {
      const res = await fetch('/api/leads');
      const json = await res.json();
      if (res.ok) setStore(json);
    } catch {
      // chup — dashboard chalta rehna chahiye
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => { loadStore(); }, [loadStore]);

  const call = useVaaniCall({
    business,
    langKey: settings.langKey,
    mode: settings.mode,
    useWhisper: settings.useWhisper,
    allowBargeIn: settings.bargeIn,
    fast: settings.fast,
    silenceMs: settings.silenceMs,
    context: { leadNote: settings.leadNote, reminderNote: settings.reminderNote },
    onSaved: loadStore,
  });

  /** Reminder se seedha call — settings bhar do aur Call tab kholo */
  const callReminder = useCallback((r) => {
    const when = r.due_at
      ? new Date(r.due_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : '';
    update({
      mode: 'reminder',
      reminderNote: [r.title, r.note, when && `(${when})`].filter(Boolean).join(' — '),
    });
    setTab('call');
  }, [update]);

  const pendingReminders = store?.reminders?.filter((r) => !r.done).length || 0;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-in">
          <div className="brand">
            <div className="mark" aria-hidden="true">व</div>
            <div>
              <div className="brand-name">Vaani</div>
            </div>
          </div>
          <span className="brand-sub">AI receptionist — kisi bhi business, kisi bhi language me</span>

          <nav className="nav" aria-label="Sections">
            {TABS.map((t) => {
              const count = t.key === 'leads' ? store?.leads?.length || 0
                : t.key === 'reminders' ? pendingReminders : 0;
              return (
                <button
                  key={t.key}
                  className="nav-item"
                  aria-current={tab === t.key ? 'page' : undefined}
                  onClick={() => setTab(t.key)}
                >
                  {t.label}
                  {count > 0 && <span className="nav-count">{count}</span>}
                </button>
              );
            })}
          </nav>

          <div className="topbar-right">
            {call.live && (
              <span className="chip on">
                <span className="dot listening" />
                {mmss(call.elapsed)}
              </span>
            )}
            <span className={`chip ${store ? (store.persistent ? 'on' : 'warn') : ''}`}>
              {!store ? 'storage…' : store.persistent ? 'Firestore' : 'memory mode'}
            </span>
          </div>
        </div>
      </header>

      <div className="main">
        <aside className="rail">
          <SettingsCard
            settings={settings}
            update={update}
            business={business}
            disabled={call.live}
          />
        </aside>

        <section>
          {tab === 'call' && <CallPanel call={call} settings={settings} business={business} />}
          {tab === 'leads' && <LeadsPanel store={store} loading={loadingStore} reload={loadStore} />}
          {tab === 'reminders' && (
            <RemindersPanel
              store={store}
              loading={loadingStore}
              reload={loadStore}
              onCallReminder={callReminder}
            />
          )}
          {tab === 'help' && <SetupPanel />}
        </section>
      </div>

      <footer className="foot">
        <div className="foot-in">
          Groq ka dimaag, browser ki awaaz — dono free tier pe.{' '}
          {store?.persistent
            ? 'Leads Firestore me permanent hain.'
            : 'Leads server ki memory me hain — zaroori lead CSV export kar lo.'}{' '}
          Asli phone calls se pehle DLT/TRAI registration aur AI disclosure zaroori hai.
        </div>
      </footer>
    </div>
  );
}
