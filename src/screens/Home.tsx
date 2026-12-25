import { Button, Icon, Logo, Petals, useI18n } from '../app/ui.tsx';
import { CREDIT } from '../config.ts';
import type { InstallKind } from '../app/hooks.ts';
import { TEXT } from '../i18n/index.ts';
import type { Lang } from '../game/types.ts';

export function Home({ canContinue, onNew, onContinue, onRules, onSettings, install }: {
  canContinue: boolean; onNew: () => void; onContinue: () => void; onRules: () => void; onSettings: () => void;
  install: { kind: InstallKind; dismiss: () => void; install: () => void };
}) {
  const { t, lang } = useI18n();
  return (
    <main className="screen home">
      <div className="brand">
        <Petals />
        <Logo size={132} />
        <h1 lang={lang}>{t.title}</h1>
        <p lang={lang === 'fa' ? 'en' : 'fa'} dir="auto">{t.otherTitle}</p>
      </div>
      <nav className="stack">
        <Button kind="main" className="big" onClick={onNew} data-testid="new-game"><Icon name="play" />{t.newGame}</Button>
        {canContinue && <Button kind="outline" onClick={onContinue} data-testid="continue">{t.continueGame}</Button>}
        <div className="pair">
          <Button kind="soft" onClick={onRules} data-testid="rules"><Icon name="help" size={20} />{t.howTo}</Button>
          <Button kind="soft" onClick={onSettings} data-testid="settings"><Icon name="gear" size={20} />{t.settings}</Button>
        </div>
      </nav>
      {install.kind && (
        <aside className="install" data-testid="install">
          <div><b>{t.installTitle}</b><span>{install.kind === 'ios' ? t.installIos : install.kind === 'menu' ? t.installMenu : t.installBody}</span></div>
          {install.kind === 'prompt' && <button type="button" className="mini" onClick={install.install}>{t.installBtn}</button>}
          <button type="button" className="icon-btn" onClick={install.dismiss} aria-label={t.close} data-testid="install-close"><Icon name="close" size={18} /></button>
        </aside>
      )}
      <footer className="credit" lang="en" dir="ltr" data-testid="credit">{CREDIT}</footer>
    </main>
  );
}

/** Only on the very first visit. */
export function PickLanguage({ onPick }: { onPick: (l: Lang) => void }) {
  return (
    <main className="screen home">
      <div className="brand"><Petals /><Logo size={132} /></div>
      <div className="stack">
        {(['fa', 'en'] as const).map((l) => (
          <Button key={l} kind="outline" className="big" lang={l} dir={TEXT[l].dir} onClick={() => onPick(l)} data-testid={`pick-${l}`}>{TEXT[l].label}</Button>
        ))}
      </div>
    </main>
  );
}
