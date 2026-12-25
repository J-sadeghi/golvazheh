// Small building blocks used by all screens.
import { createContext, useContext, useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { TEXT, toPersianDigits, fill as fillText, type Strings } from '../i18n/index.ts';
import type { Lang } from '../game/types.ts';

// ----- language -----
export interface I18n {
  lang: Lang;
  t: Strings;
  /** Writes a number in the digits of the interface language. */
  num: (v: number | string) => string;
  /** Fills "{n}" placeholders with localized numbers. */
  fill: (text: string, vars: Record<string, number>) => string;
}
export const makeI18n = (lang: Lang): I18n => {
  const num = (v: number | string) => (lang === 'fa' ? toPersianDigits(String(v)) : String(v));
  return { lang, t: TEXT[lang], num, fill: (s, vars) => fillText(s, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, num(v)]))) };
};
export const I18nContext = createContext<I18n>(makeI18n('fa'));
export const useI18n = () => useContext(I18nContext);

// ----- buttons -----
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: string };
export const Button = ({ kind = 'main', className = '', ...p }: BtnProps) => (
  <button type="button" className={`btn btn-${kind} ${className}`} {...p} />
);

export function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <header className="topbar">
      <button type="button" className="icon-btn" onClick={onBack} aria-label={t.back} data-testid="back"><Icon name="back" /></button>
      <h1>{title}</h1>
    </header>
  );
}

/** One choice out of a few. */
export function Choice<T extends string | number>({ label, value, options, onChange, id, wrap }: {
  label: string; value: T | null; options: { value: T; label: ReactNode; aria?: string }[]; onChange: (v: T) => void; id: string; wrap?: boolean;
}) {
  return (
    <div className={`choice ${wrap ? 'wrap' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="radio" aria-checked={o.value === value} aria-label={o.aria}
          className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)} data-testid={`${id}-${o.value}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function Toggle({ label, on, onChange, id }: { label: string; on: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <button type="button" className="row toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)} data-testid={id}>
      <span>{label}</span><i className={on ? 'on' : ''} />
    </button>
  );
}

// ----- dialog -----
export interface DialogData {
  title: string;
  text: string;
  actions: { label: string; kind?: string; id: string; run?: () => void }[];
}
/** A panel over the screen. Escape or a tap outside closes it. */
export function Sheet({ role = 'dialog', title, text, onClose, id, children }: {
  role?: string; title: string; text: string; onClose: () => void; id: string; children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" role={role} aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-p" ref={box} tabIndex={-1}
        onClick={(e) => e.stopPropagation()} data-testid={id}>
        <h2 id="dlg-t">{title}</h2>
        <p id="dlg-p">{text}</p>
        {children}
      </div>
    </div>
  );
}
export const Dialog = ({ data, onClose }: { data: DialogData; onClose: () => void }) => (
  <Sheet role="alertdialog" title={data.title} text={data.text} onClose={onClose} id="dialog">
    {data.actions.map((a) => (
      <Button key={a.id} kind={a.kind ?? 'soft'} onClick={() => { onClose(); a.run?.(); }} data-testid={a.id}>{a.label}</Button>
    ))}
  </Sheet>
);

// ----- pictures -----
const PETAL = 'M0 -17 C9 -25 9 -39 0 -47 C-9 -39 -9 -25 0 -17Z';

/** The sign of the game: a flower whose heart is a speech bubble. */
export function Logo({ size = 120 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 45})`}><path className={i % 2 ? 'p2' : 'p1'} d="M0 -13 C14 -22 13 -41 0 -48 C-13 -41 -14 -22 0 -13Z" /></g>
      ))}
      <path className="heart" d="M0 -16 a16 16 0 1 1 -7.5 30.1 L-15.5 17 L-13.5 8.7 A16 16 0 0 1 0 -16Z" />
      <g className="dots"><circle cx="-6.5" r="2" /><circle r="2" /><circle cx="6.5" r="2" /></g>
    </svg>
  );
}

/** A large, faint flower behind the content. */
export const Petals = () => (
  <svg className="petals" viewBox="-50 -50 100 100" aria-hidden="true">
    {Array.from({ length: PETALS }, (_, i) => <path key={i} d={PETAL} transform={`rotate(${(i + 0.5) * (360 / PETALS)})`} />)}
  </svg>
);

const PETALS = 12;
/** The clock: a flower that loses its petals one by one. */
export function FlowerClock({ share, children, tone, long }: { share: number; children: ReactNode; tone: string; long?: boolean }) {
  const { t } = useI18n();
  const full = share * PETALS;
  return (
    <div className={`clock ${tone}`} role="timer" aria-label={t.seconds}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        {Array.from({ length: PETALS }, (_, i) => {
          const life = Math.min(1, Math.max(0, full - (PETALS - 1 - i))); // 1 = whole, 0 = gone; clockwise from the top
          return (
            <g key={i} transform={`rotate(${(i + 0.5) * (360 / PETALS)})`}>
              <path className="ghost" d={PETAL} />
              <path className={`petal ${life <= 0 ? 'gone' : ''}`} d={PETAL} />
            </g>
          );
        })}
      </svg>
      <div className={`clock-num ${long ? 'long' : ''}`}>{children}</div>
    </div>
  );
}

const ICONS: Record<string, ReactNode> = {
  back: <path d="M15 5l-7 7 7 7" />,
  pause: <><path d="M9 6v12" /><path d="M15 6v12" /></>,
  undo: <><path d="M8 5L4 9l4 4" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>,
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  minus: <path d="M5 12h14" />,
  close: <><path d="M6 6l12 12" /><path d="M18 6L6 18" /></>,
  check: <path d="M5 13l4.5 4.5L19 7" />,
  next: <><path d="M5 6l6 6-6 6" /><path d="M13 6l6 6-6 6" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1.1.9-1.1 1.8" /><path d="M12 16.8v.1" /></>,
  gear: <><path d="M4 7h8M18 7h2M4 17h2M12 17h8" /><circle cx="15" cy="7" r="2.6" /><circle cx="9" cy="17" r="2.6" /></>,
  edit: <><path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19z" /><path d="M14 6.5l3.5 3.5" /></>,
  down: <path d="M6 9l6 6 6-6" />,
  // the three rounds
  r0: <><path d="M4 5h16v11H11l-5 4v-4H4z" /><path d="M8 9h8M8 12.5h5" /></>,
  r1: <><path d="M4 5h16v11H11l-5 4v-4H4z" /><path d="M9.5 10.5h5" /></>,
  r2: <><circle cx="12" cy="5" r="2.2" /><path d="M4 6l5 4h6l5-4M9 10v5l-3 6M15 10v5l3 6M9 15h6" /></>,
};
const MIRROR = new Set(['back', 'undo', 'next']);
export const Icon = ({ name, size = 24 }: { name: string; size?: number }) => (
  <svg className={`icon ${MIRROR.has(name) ? 'mirror' : ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

/** A short rain of petals for the winner. */
export function Confetti({ colors }: { colors: string[] }) {
  const pieces = useRef(Array.from({ length: 44 }, (_, i) => ({
    color: colors[i % colors.length],
    style: {
      left: `${(i * 37) % 100}%`,
      animationDelay: `${((i * 53) % 90) / 100}s`,
      animationDuration: `${2.2 + ((i * 29) % 16) / 10}s`,
      '--drift': `${((i * 71) % 120) - 60}px`,
      '--turn': `${((i * 97) % 540) + 180}deg`,
      '--s': 0.7 + ((i * 13) % 7) / 10,
    } as CSSProperties,
  })));
  return <div className="confetti" aria-hidden="true">{pieces.current.map((p, i) => <i key={i} className={`c-${p.color}`} style={p.style} />)}</div>;
}
