import { Icon, TopBar, useI18n } from '../app/ui.tsx';

export function Rules({ onBack }: { onBack: () => void }) {
  const { t, num } = useI18n();
  return (
    <main className="screen rules">
      <TopBar title={t.howTo} onBack={onBack} />
      <p className="lead">{t.goal}</p>
      <p className="example">{t.example}</p>
      {t.rounds.map((name, i) => (
        <section key={name} className="rule">
          <h2><span className="rule-icon"><Icon name={`r${i}`} /></span>{num(i + 1)}. {name}</h2>
          <blockquote>{t.examples[i]}</blockquote>
          <ul>{t.longRules[i].map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      ))}
      <section>
        <h2>{t.turnsTitle}</h2>
        <ul>{t.turns.map((r) => <li key={r}>{r}</li>)}</ul>
      </section>
    </main>
  );
}
