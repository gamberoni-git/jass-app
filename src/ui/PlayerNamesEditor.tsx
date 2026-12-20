import { NAME_SLOTS, customName, setCustomName, usePlayerNames } from './playerNames';

const LABEL: Record<string, string> = { Du: 'Du (eigener Platz)', Gegenüber: 'Gegenüber / Partner' };

/** Editable player names, shared by all Jass types (stored in the browser). */
export function PlayerNamesEditor({ many = false }: { many?: boolean }) {
  usePlayerNames();
  const slots = many ? NAME_SLOTS : NAME_SLOTS.slice(0, 4);
  return (
    <details className="names-editor">
      <summary>Spielernamen</summary>
      <div className="names-grid">
        {slots.map((s) => (
          <label key={s}>
            <span>{LABEL[s] ?? s}</span>
            <input type="text" value={customName(s)} placeholder={s} maxLength={16} autoComplete="off" onChange={(e) => setCustomName(s, e.target.value)} />
          </label>
        ))}
      </div>
      <p className="hint">Leer lassen für die Standardbezeichnung. Gilt für alle Jassarten.</p>
    </details>
  );
}
