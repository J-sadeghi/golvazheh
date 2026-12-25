import { useMemo, useState } from 'react';
import { Button, Choice, Icon, TopBar, useI18n } from '../app/ui.tsx';
import { CATEGORIES } from '../game/categories.ts';
import { TEAM_COLORS } from '../game/colors.ts';
import { countEligible, langsOf } from '../game/select.ts';
import { COUNTS, MAX_COUNT, MAX_TEAMS, MIN_COUNT, MIN_TEAMS, TIMES } from '../game/storage.ts';
import type { Difficulty, Settings, Source, WordEntry, WordLang } from '../game/types.ts';
import { parseNumber } from '../i18n/index.ts';

export function Setup({ settings: s, update, bank, failed, retry, onBack, onStart }: {
  settings: Settings; update: (s: Settings) => void; bank: WordEntry[] | null; failed: boolean; retry: () => void; onBack: () => void; onStart: () => void;
}) {
  const { t, num, fill } = useI18n();
  const [more, setMore] = useState(s.difficulty !== 'mixed' || s.source !== 'auto' || s.categories.length > 0);
  const [picker, setPicker] = useState<number | null>(null);
  const [customCount, setCustomCount] = useState(!COUNTS.includes(s.count));
  const [countText, setCountText] = useState(num(s.count));
  const set = (p: Partial<Settings>) => update({ ...s, ...p });

  const setTeam = (i: number, p: Partial<Settings['teams'][number]>) =>
    set({ teams: s.teams.map((x, j) => {
      if (j === i) return { ...x, ...p };
      return p.color && x.color === p.color ? { ...x, color: s.teams[i].color } : x; // colour already taken: swap
    }) });
  const addTeam = () => {
    const color = TEAM_COLORS.find((c) => !s.teams.some((x) => x.color === c))!;
    set({ teams: [...s.teams, { name: '', color }] });
  };

  const cats = CATEGORIES.filter((c) => c.langs.some((l) => langsOf(s.wordLang).includes(l)));
  const chosen = s.categories.filter((id) => cats.some((c) => c.id === id));
  const toggleCat = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    set({ categories: next.length === cats.length ? [] : next });
  };
  const available = useMemo(() => (bank ? countEligible(bank, { ...s, categories: chosen }) : 0), [bank, s.wordLang, s.difficulty, s.categories]);

  const typeCount = (text: string) => {
    const v = parseNumber(text);
    setCountText(text === '' ? '' : num(Math.min(v, 999)));
    if (v >= MIN_COUNT) set({ count: Math.min(v, MAX_COUNT) });
  };

  return (
    <main className="screen has-foot">
      <TopBar title={t.setup} onBack={onBack} />

      <section>
        <h2>{t.teams}</h2>
        <div className="teams">
          {s.teams.map((team, i) => (
            <div key={i} className={`team c-${team.color}`}>
              <div className="team-row">
                <button type="button" className="swatch" onClick={() => setPicker(picker === i ? null : i)} aria-label={`${t.teamColor} ${num(i + 1)}`}
                  aria-expanded={picker === i} data-testid={`team-color-${i}`} />
                <input value={team.name} maxLength={20} placeholder={t.defaultTeams[i]} aria-label={`${t.teamName} ${num(i + 1)}`} dir="auto"
                  autoComplete="off" enterKeyHint="done" onChange={(e) => setTeam(i, { name: e.target.value })} data-testid={`team-name-${i}`} />
                {s.teams.length > MIN_TEAMS && (
                  <button type="button" className="icon-btn" aria-label={`${t.removeTeam} ${num(i + 1)}`} data-testid={`team-remove-${i}`}
                    onClick={() => { setPicker(null); set({ teams: s.teams.filter((_, j) => j !== i) }); }}><Icon name="close" size={18} /></button>
                )}
              </div>
              {picker === i && (
                <div className="swatches">
                  {TEAM_COLORS.map((c) => (
                    <button type="button" key={c} className={`swatch c-${c} ${c === team.color ? 'on' : ''}`} aria-label={`${t.teamColor}: ${c}`}
                      onClick={() => { setTeam(i, { color: c }); setPicker(null); }} data-testid={`color-${c}`} />
                  ))}
                </div>
              )}
            </div>
          ))}
          {s.teams.length < MAX_TEAMS && (
            <button type="button" className="add" onClick={addTeam} data-testid="team-add"><Icon name="plus" size={18} />{t.addTeam}</button>
          )}
        </div>
      </section>

      <section>
        <h2>{t.wordCount}</h2>
        <Choice<number | string> id="count" label={t.wordCount} value={customCount ? 'custom' : s.count} wrap
          options={[...COUNTS.map((c) => ({ value: c, label: num(c) })), { value: 'custom', label: t.custom }]}
          onChange={(v) => {
            if (v === 'custom') { setCustomCount(true); setCountText(num(s.count)); } else { setCustomCount(false); set({ count: v as number }); }
          }} />
        {customCount && (
          <input className="field number" inputMode="numeric" value={countText} aria-label={t.customCount} onChange={(e) => typeCount(e.target.value)}
            onBlur={() => setCountText(num(s.count))} onFocus={(e) => e.target.select()} data-testid="count-input" />
        )}
      </section>

      <section>
        <h2>{t.turnTime} <small>({t.seconds})</small></h2>
        <Choice id="time" label={t.turnTime} value={s.seconds} options={TIMES.map((x) => ({ value: x, label: num(x) }))} onChange={(seconds) => set({ seconds })} />
      </section>

      <section>
        <h2>{t.wordLang}</h2>
        <Choice<WordLang> id="wordlang" label={t.wordLang} value={s.wordLang} onChange={(wordLang) => set({ wordLang })}
          options={(['fa', 'en', 'mixed'] as const).map((v) => ({ value: v, label: t.wordLangs[v] }))} />
      </section>

      <button type="button" className="more" aria-expanded={more} onClick={() => setMore(!more)} data-testid="more">
        {t.more}<Icon name="down" size={20} />
      </button>
      {more && (
        <div className="more-body">
          <section>
            <h2>{t.difficulty}</h2>
            <Choice<Difficulty> id="difficulty" label={t.difficulty} value={s.difficulty} onChange={(difficulty) => set({ difficulty })}
              options={(['easy', 'medium', 'hard', 'mixed'] as const).map((v) => ({ value: v, label: t.difficulties[v] }))} />
          </section>
          <section>
            <h2>{t.source}</h2>
            <Choice<Source> id="source" label={t.source} value={s.source} onChange={(source) => set({ source })}
              options={(['auto', 'custom', 'mixed'] as const).map((v) => ({ value: v, label: t.sources[v] }))} />
            <p className="help">{t.sourceHelp[s.source]}</p>
          </section>
          <section>
            <h2>{t.categories}{bank && <small data-testid="available">{fill(t.available, { n: available })}</small>}</h2>
            <div className="chips">
              <button type="button" className={`chip ${chosen.length ? '' : 'on'}`} aria-pressed={!chosen.length} onClick={() => set({ categories: [] })}
                data-testid="cat-all">{t.allCategories}</button>
              {cats.map((c) => (
                <button type="button" key={c.id} className={`chip ${chosen.includes(c.id) ? 'on' : ''}`} aria-pressed={chosen.includes(c.id)}
                  onClick={() => toggleCat(c.id)} data-testid={`cat-${c.id}`}>{t.cats[c.id]}</button>
              ))}
            </div>
          </section>
        </div>
      )}

      <footer className="foot">
        {failed && <p className="notice" role="alert">{t.loadError}</p>}
        {failed
          ? <Button onClick={retry}>{t.retry}</Button>
          : <Button className="big" onClick={onStart} disabled={!bank} data-testid="start">{s.source === 'auto' ? t.start : t.next}</Button>}
      </footer>
    </main>
  );
}
