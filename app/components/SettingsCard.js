/**
 * app/components/SettingsCard.js
 * ------------------------------------------------------------
 * Left rail — call se pehle ke saare controls.
 * Yahi cheez "any business + any language" ko real banati hai:
 * dropdown badla, aur agent ka poora dimaag badal gaya.
 */

'use client';

import { businessOptions } from '../../config/business.js';
import { languageOptions } from '../../lib/languages.js';
import { MODES } from '../../lib/agent.js';

export default function SettingsCard({ settings, update, business, disabled }) {
  const businesses = businessOptions();
  const langGroups = languageOptions();

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Call setup</h2>
      </div>

      <label className="field">
        <span>Business — agent kiski taraf se bolega</span>
        <select
          value={settings.businessId}
          disabled={disabled}
          onChange={(e) => update({ businessId: e.target.value })}
        >
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>{b.name} — {b.industry}</option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Language</span>
        <select
          value={settings.langKey}
          disabled={disabled}
          onChange={(e) => update({ langKey: e.target.value })}
        >
          {Object.entries(langGroups).map(([group, list]) =>
            list.length === 0 ? null : (
              <optgroup key={group} label={group === 'Any' ? 'Smart' : group}>
                {list.map((l) => (
                  <option key={l.key} value={l.key}>{l.native} — {l.label}</option>
                ))}
              </optgroup>
            )
          )}
        </select>
      </label>

      <label className="field">
        <span>Call ka type</span>
        <select
          value={settings.mode}
          disabled={disabled}
          onChange={(e) => update({ mode: e.target.value })}
        >
          {Object.values(MODES).map((m) => (
            <option key={m.key} value={m.key}>{m.label}</option>
          ))}
        </select>
      </label>

      <p className="field-note">{MODES[settings.mode]?.hint}</p>

      {settings.mode === 'outbound' && (
        <label className="field">
          <span>Lead ke baare me kuch pata hai? (optional)</span>
          <textarea
            rows={2}
            value={settings.leadNote}
            disabled={disabled}
            placeholder="Jaise: Sharma Sweets, Karjat — Instagram hai par website nahi"
            onChange={(e) => update({ leadNote: e.target.value })}
          />
        </label>
      )}

      {settings.mode === 'reminder' && (
        <label className="field">
          <span>Reminder ki detail</span>
          <textarea
            rows={2}
            value={settings.reminderNote}
            disabled={disabled}
            placeholder="Jaise: kal subah 11 baje dental appointment"
            onChange={(e) => update({ reminderNote: e.target.value })}
          />
        </label>
      )}

      <div className="sect">Sunna aur bolna</div>

      <label className="switch">
        <input
          type="checkbox"
          checked={settings.useWhisper}
          disabled={disabled}
          onChange={(e) => update({ useWhisper: e.target.checked })}
        />
        <span className="switch-box" />
        <span className="switch-text">
          <b>Better Hindi (Groq Whisper)</b>
          <small>Thoda slow, par kaafi accurate. Barge-in band ho jaata hai.</small>
        </span>
      </label>

      <label className="switch">
        <input
          type="checkbox"
          checked={settings.bargeIn}
          disabled={disabled}
          onChange={(e) => update({ bargeIn: e.target.checked })}
        />
        <span className="switch-box" />
        <span className="switch-text">
          <b>Barge-in</b>
          <small>Beech me bol do to agent chup ho jaaye</small>
        </span>
      </label>

      <label className="switch">
        <input
          type="checkbox"
          checked={settings.fast}
          disabled={disabled}
          onChange={(e) => update({ fast: e.target.checked })}
        />
        <span className="switch-box" />
        <span className="switch-text">
          <b>Fast model</b>
          <small>Jaldi jawab, thoda kam samajhdaar</small>
        </span>
      </label>

      <label className="field" style={{ marginTop: 14 }}>
        <span>
          Kitni der chup rahe to jawab de:{' '}
          <span className="range-val">{(settings.silenceMs / 1000).toFixed(1)}s</span>
        </span>
        <input
          type="range" min={600} max={2500} step={100}
          value={settings.silenceMs}
          disabled={disabled}
          onChange={(e) => update({ silenceMs: Number(e.target.value) })}
        />
      </label>

      <div className="sect">Ye agent kaun hai</div>
      <div className="sheet">
        <div className="sheet-row"><span>Naam</span><span>{business.agentName}</span></div>
        <div className="sheet-row"><span>Industry</span><span>{business.industry}</span></div>
        <div className="sheet-row">
          <span>Jaanta hai</span>
          <span>
            {business.services?.length || 0} service
            {business.faqs?.length ? `, ${business.faqs.length} sawaal-jawab` : ''}
          </span>
        </div>
        <div className="sheet-row block">
          <span>Call ka maksad</span>
          <span>{business.goal}</span>
        </div>
      </div>

      {disabled && (
        <p className="field-note" style={{ margin: '14px 0 0' }}>
          Call chal rahi hai — settings badalne ke liye pehle call khatam karo.
        </p>
      )}
    </div>
  );
}
