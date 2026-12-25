import { useRef, useState, type FormEvent } from 'react';
import { Button, Toggle, TopBar, useI18n } from '../app/ui.tsx';
import { checkWord, detectLang, wordKey, type Reject } from '../game/text.ts';
import type { Card } from '../game/types.ts';

/** Players write words in secret. Only the number of words is ever shown. */
export function Entry({ entered, setEntered, target, mine, useMine, setUseMine, onBack, onDone }: {
  entered: Card[]; setEntered: (l: Card[]) => void; target: number; mine: number; useMine: boolean; setUseMine: (v: boolean) => void;
  onBack: () => void; onDone: () => void;
}) {
  const { t, num } = useI18n();
  const [text, setText] = useState('');
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const full = entered.length >= target;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { word, key, error } = checkWord(text, new Set(entered.map((c) => wordKey(c.word))));
    if (error) setMessage({ text: t.reject[error as Reject], bad: true });
    else {
      setEntered([...entered, { id: `own_${key}`, word, language: detectLang(word) }]);
      setMessage({ text: entered.length + 1 >= target ? t.entryFull : t.entryAdded });
    }
    if (error !== 'tooLong') setText('');
    input.current?.focus();
  };

  return (
    <main className="screen has-foot">
      <TopBar title={t.entryTitle} onBack={onBack} />
      <p className="lead">{t.entryHelp}</p>
      <div className="entry-count" data-testid="entry-count">
        <b>{num(entered.length)}<small> / {num(target)}</small></b><span>{t.entryCount}</span>
      </div>
      <form onSubmit={submit} className="stack">
        <input ref={input} className="field big" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.entryPlaceholder} aria-label={t.entryPlaceholder}
          dir="auto" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={60} disabled={full} enterKeyHint="done" data-testid="entry-input" />
        <Button kind="green" type="submit" disabled={full || !text.trim()} data-testid="entry-add">{t.entryAdd}</Button>
      </form>
      <p className={`message ${message?.bad ? 'bad' : ''}`} role="status" data-testid="entry-message">{full ? t.entryFull : message?.text}</p>
      {entered.length > 0 && (
        <button type="button" className="link" data-testid="entry-undo"
          onClick={() => { setEntered(entered.slice(0, -1)); setMessage({ text: t.entryRemoved }); }}>{t.entryUndo}</button>
      )}
      {mine > 0 && <Toggle id="use-mine" label={`${t.entryUseMine} (${num(mine)})`} on={useMine} onChange={setUseMine} />}
      <footer className="foot"><Button className="big" onClick={onDone} data-testid="entry-done">{t.start}</Button></footer>
    </main>
  );
}
