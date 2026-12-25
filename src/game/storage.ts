// Everything the app remembers, on this device only. Never throws (private mode, blocked storage…).
import { CATEGORIES } from './categories.ts';
import { restore, type Game } from './game.ts';
import { emptyHistory, type History } from './select.ts';
import { TEAM_COLORS } from './colors.ts';
import type { Card, Difficulty, Lang, Preferences, Settings, Source, Team, WordLang } from './types.ts';

const K = {
  prefs: 'golvazheh.prefs',
  settings: 'golvazheh.settings',
  history: 'golvazheh.history',
  game: 'golvazheh.game',
  seen: 'golvazheh.seen',
  myWords: 'golvazheh.mywords',
  entered: 'golvazheh.entered',
  install: 'golvazheh.install',
};

const read = (k: string): any => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };
const remove = (k: string) => { try { localStorage.removeItem(k); } catch { /* blocked */ } };

const oneOf = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v as number))) : fallback);

// ----- preferences -----
export const DEFAULT_PREFS: Preferences = { lang: 'fa', sound: true, vibration: true, theme: 'auto', skipLimit: 0 };

/** null = first visit: ask for the language. */
export function loadPrefs(): Preferences | null {
  const p = read(K.prefs);
  if (!p || typeof p !== 'object') return null;
  return {
    lang: oneOf<Lang>(p.lang, ['fa', 'en'], 'fa'),
    sound: p.sound !== false,
    vibration: p.vibration !== false,
    theme: oneOf(p.theme, ['auto', 'light', 'dark'] as const, 'auto'),
    skipLimit: oneOf(p.skipLimit, [0, 1, 2, 3], 0),
  };
}
export const savePrefs = (p: Preferences) => write(K.prefs, p);

// ----- setup of the last game -----
export const COUNTS = [20, 30, 40, 50, 60];
export const MIN_COUNT = 5;
export const MAX_COUNT = 150;
export const TIMES = [30, 45, 60, 90, 120];
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 4;

export const defaultSettings = (lang: Lang): Settings => ({
  teams: [{ name: '', color: TEAM_COLORS[0] }, { name: '', color: TEAM_COLORS[1] }],
  count: 40, seconds: 60, wordLang: lang, difficulty: 'mixed', categories: [], source: 'auto',
});

export function sanitizeSettings(raw: any, lang: Lang): Settings {
  const d = defaultSettings(lang);
  if (!raw || typeof raw !== 'object') return d;
  const used = new Set<string>();
  const teams: Team[] = (Array.isArray(raw.teams) ? raw.teams : []).slice(0, MAX_TEAMS).map((t: any) => {
    const free = TEAM_COLORS.filter((c) => !used.has(c));
    const color = oneOf(t?.color, free, free[0]);
    used.add(color);
    return { name: typeof t?.name === 'string' ? t.name.slice(0, 20) : '', color };
  });
  return {
    teams: teams.length >= MIN_TEAMS ? teams : d.teams,
    count: clamp(raw.count, MIN_COUNT, MAX_COUNT, d.count),
    seconds: oneOf(raw.seconds, TIMES, d.seconds),
    wordLang: oneOf<WordLang>(raw.wordLang, ['fa', 'en', 'mixed'], d.wordLang),
    difficulty: oneOf<Difficulty>(raw.difficulty, ['easy', 'medium', 'hard', 'mixed'], 'mixed'),
    categories: Array.isArray(raw.categories) ? CATEGORIES.map((c) => c.id).filter((id) => raw.categories.includes(id)) : [],
    source: oneOf<Source>(raw.source, ['auto', 'custom', 'mixed'], 'auto'),
  };
}
export const loadSettings = (lang: Lang): Settings => sanitizeSettings(read(K.settings), lang);
export const saveSettings = (s: Settings) => write(K.settings, s);
export const resetPreferences = () => { remove(K.prefs); remove(K.settings); remove(K.install); };

// ----- word history -----
export function loadHistory(): History {
  const h = read(K.history);
  const ok = h && Number.isInteger(h.game) && h.fa && h.en && typeof h.fa === 'object' && typeof h.en === 'object';
  return ok ? h : emptyHistory();
}
export const saveHistory = (h: History) => write(K.history, h);
export const clearHistory = () => remove(K.history);

// ----- the running game -----
export const saveGame = (g: Game | null) => { if (g) { write(K.game, g); touch(); } else remove(K.game); };
/** Note that the app is alive, so a killed app loses at most about a second of the clock. */
export const touch = () => write(K.seen, Date.now());
export function loadGame(): Game | null {
  const seen = read(K.seen);
  return restore(read(K.game), Number.isFinite(seen) ? seen : 0);
}

// ----- the players' own words -----
const cards = (v: any): Card[] => (Array.isArray(v) ? v.filter((c) => c && typeof c.word === 'string' && typeof c.id === 'string'
  && (c.language === 'fa' || c.language === 'en')) : []);
export const loadMyWords = (): Card[] => cards(read(K.myWords));
export const saveMyWords = (list: Card[]) => write(K.myWords, list);
/** Words written secretly for the next game. */
export const loadEntered = (): Card[] => cards(read(K.entered));
export const saveEntered = (list: Card[]) => (list.length ? write(K.entered, list) : remove(K.entered));

// ----- install hint -----
export const isInstallDismissed = (): boolean => read(K.install) === 1;
export const dismissInstall = () => write(K.install, 1);
