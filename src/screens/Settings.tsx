import { useState } from 'react';
import { Choice, Icon, Toggle, TopBar, useI18n, type DialogData } from '../app/ui.tsx';
import { canVibrate } from '../app/feedback.ts';
import { CREDIT, VERSION } from '../config.ts';
import { clearHistory } from '../game/storage.ts';
import type { Lang, Preferences } from '../game/types.ts';
import { TEXT } from '../i18n/index.ts';

export function SettingsScreen({ prefs, update, onBack, onMyWords, onReset, ask }: {
  prefs: Preferences; update: (p: Partial<Preferences>) => void; onBack: () => void; onMyWords: () => void; onReset: () => void; ask: (d: DialogData) => void;
}) {
  const { t, num } = useI18n();
  const [cleared, setCleared] = useState(false);
  return (
    <main className="screen">
      <TopBar title={t.settings} onBack={onBack} />
      <section>
        <h2>{t.language}</h2>
        <Choice<Lang> id="lang" label={t.language} value={prefs.lang} onChange={(lang) => update({ lang })}
          options={(['fa', 'en'] as const).map((v) => ({ value: v, label: TEXT[v].label }))} />
      </section>
      <section>
        <h2>{t.theme}</h2>
        <Choice<Preferences['theme']> id="theme" label={t.theme} value={prefs.theme} onChange={(theme) => update({ theme })}
          options={(['auto', 'light', 'dark'] as const).map((v) => ({ value: v, label: t.themes[v] }))} />
      </section>
      <section>
        <h2>{t.skipLimit}</h2>
        <Choice id="skips" label={t.skipLimit} value={prefs.skipLimit} onChange={(skipLimit) => update({ skipLimit })}
          options={[0, 1, 2, 3].map((v) => ({ value: v, label: v ? num(v) : t.unlimited }))} />
      </section>
      <section className="rows">
        <Toggle id="sound" label={t.sound} on={prefs.sound} onChange={(sound) => update({ sound })} />
        {canVibrate() && <Toggle id="vibration" label={t.vibration} on={prefs.vibration} onChange={(vibration) => update({ vibration })} />}
        <button type="button" className="row" onClick={onMyWords} data-testid="my-words"><span>{t.myWords}</span><Icon name="next" size={18} /></button>
        <button type="button" className="row" onClick={() => ask({
          title: t.clearHistory, text: t.clearHistoryHelp,
          actions: [{ id: 'yes', label: t.clearHistory, kind: 'main', run: () => { clearHistory(); setCleared(true); } }, { id: 'no', label: t.cancel }],
        })} data-testid="clear-history"><span>{t.clearHistory}</span></button>
        <button type="button" className="row" onClick={() => ask({
          title: t.reset, text: t.resetText,
          actions: [{ id: 'yes', label: t.resetYes, kind: 'main', run: onReset }, { id: 'no', label: t.cancel }],
        })} data-testid="reset"><span>{t.reset}</span></button>
      </section>
      <p className="message" role="status">{cleared && t.historyCleared}</p>
      <p className="version">{t.version} {num(VERSION)}<bdi className="credit" lang="en" dir="ltr">{CREDIT}</bdi></p>
    </main>
  );
}
