import { useState } from 'react';
import { Button, Choice, Icon, TopBar, useI18n, type DialogData } from '../app/ui.tsx';
import { checkWord, langOf, wordKey, type Reject } from '../game/text.ts';
import type { Card, Lang } from '../game/types.ts';

export function MyWords({ words, setWords, onBack, ask }: { words: Card[]; setWords: (l: Card[]) => void; onBack: () => void; ask: (d: DialogData) => void }) {
  const { t, lang, fill } = useI18n();
  const [language, setLanguage] = useState<Lang>(lang);
  const [text, setText] = useState('');
  const [report, setReport] = useState<{ added: number; bad: { word: string; why: Reject }[] } | null>(null);

  const add = () => {
    const taken = new Set(words.map((c) => wordKey(c.word)));
    const good: Card[] = [];
    const bad: { word: string; why: Reject }[] = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue; // blank lines of a pasted list
      const { word, key, error } = checkWord(line, taken);
      if (error) { bad.push({ word: line.trim(), why: error }); continue; }
      taken.add(key);
      good.push({ id: `my_${key}`, word, language: langOf(word, language) });
    }
    if (!good.length && !bad.length) bad.push({ word: '', why: 'empty' });
    setWords([...good.reverse(), ...words]);
    setReport({ added: good.length, bad });
    setText('');
  };

  return (
    <main className="screen">
      <TopBar title={t.myWords} onBack={onBack} />
      <p className="lead">{t.myWordsHelp}</p>
      <Choice<Lang> id="my-lang" label={t.wordLang} value={language} onChange={setLanguage}
        options={(['fa', 'en'] as const).map((v) => ({ value: v, label: t.wordLangs[v] }))} />
      <textarea className="field" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.myWordsPlaceholder} aria-label={t.myWords}
        dir="auto" autoComplete="off" spellCheck={false} data-testid="my-input" />
      <Button kind="green" onClick={add} data-testid="my-add">{t.add}</Button>
      {report && (
        <div className="report" role="status" data-testid="my-report">
          {report.added > 0 && <p>{fill(t.added, { n: report.added })}</p>}
          {report.bad.length > 0 && (
            <>
              <p className="bad">{t.rejected}</p>
              <ul>{report.bad.map((b, i) => <li key={i}>{b.word && <b dir="auto">{b.word}</b>}<span>{t.reject[b.why]}</span></li>)}</ul>
            </>
          )}
        </div>
      )}
      {words.length === 0 ? <p className="empty">{t.noWords}</p> : (
        <>
          <ul className="my-list">
            {words.map((w) => (
              <li key={w.id}>
                <span dir="auto" lang={w.language}>{w.word}</span>
                <button type="button" className="icon-btn" aria-label={`${t.remove}: ${w.word}`} onClick={() => setWords(words.filter((x) => x.id !== w.id))}>
                  <Icon name="close" size={18} />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="link" data-testid="my-clear" onClick={() => ask({
            title: t.clearAll, text: t.clearAllText,
            actions: [{ id: 'yes', label: t.clearAll, kind: 'main', run: () => { setWords([]); setReport(null); } }, { id: 'no', label: t.cancel }],
          })}>{t.clearAll}</button>
        </>
      )}
    </main>
  );
}
