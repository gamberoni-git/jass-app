import { intInput, type SetupProps } from '../../ui/setup';
import { CardsSection, LevelRows } from '../../ui/SetupSections';
import type { DiffConfig, TrumpRule } from './state';

export function DiffSetup({ value, onChange, onStart, onBack }: SetupProps<DiffConfig>) {
  const { style, config } = value;
  const set = (c: Partial<DiffConfig>) => onChange({ style, config: { ...config, ...c } });
  return (
    <div className="setup">
      <button className="link" onClick={onBack}>← Jassarten</button>
      <h2>Differenzler</h2>
      <CardsSection style={style} onStyle={(s) => onChange({ style: s, config })} />
      <section>
        <h3>Computerspieler</h3>
        <LevelRows rows={[['Gegenüber', 1], ['Rechts', 0], ['Links', 2]]} levels={config.aiLevel} onChange={(aiLevel) => set({ aiLevel })} />
      </section>
      <section>
        <h3>Trumpf</h3>
        <div className="seg small">
          {([['aufdecken', 'Letzte Karte des Gebers'], ['reihum', 'Reihum'], ['zufall', 'Zufällig']] as [TrumpRule, string][]).map(([k, l]) => (
            <button key={k} className={config.trumpRule === k ? 'on' : ''} onClick={() => set({ trumpRule: k })}>{l}</button>
          ))}
        </div>
      </section>
      <section>
        <h3>Ansage und Wertung</h3>
        <div className="row"><span>Anzahl Runden</span><input className="num" type="number" min={1} value={config.rounds} onChange={(e) => set({ rounds: intInput(e.target.value, 1) })} /></div>
        <label className="check"><input type="checkbox" checked={config.openPredictions} onChange={(e) => set({ openPredictions: e.target.checked })} /> Offene Ansage (alle sehen die Ansagen sofort)</label>
        <div className="row"><span>Bonus bei exakter Ansage (0 = aus)</span><input className="num" type="number" min={0} value={config.exactBonus} onChange={(e) => set({ exactBonus: intInput(e.target.value, 0) })} /></div>
        <div className="row"><span>Matchprämie (0 = aus)</span><input className="num" type="number" min={0} value={config.matchBonus} onChange={(e) => set({ matchBonus: intInput(e.target.value, 0) })} /></div>
        <label className="check"><input type="checkbox" checked={config.weis} onChange={(e) => set({ weis: e.target.checked })} /> Weis und Stöck zählen</label>
      </section>
      <button className="primary" onClick={onStart}>Spiel starten</button>
    </div>
  );
}
