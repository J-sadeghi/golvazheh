// The rules of the game as plain functions: state in, new state out. No timers, no screens, no storage.
import { randomInt, shuffle, type Rng } from './random.ts';
import type { Card, Settings, Team } from './types.ts';

export const ROUNDS = 3;
/** A second tap within this time is an accident, not an answer. */
export const TAP_GUARD_MS = 300;

export type Phase = 'ready' | 'play' | 'turnEnd' | 'roundEnd' | 'result';

export interface Undo {
  type: 'correct' | 'skip';
  id: string;
  /** The queue before the move. */
  queue: string[];
}

export interface Turn {
  score: number;
  skips: number;
  /** Time left in ms while the clock stands still. */
  left: number;
  /** Clock time at which the turn ends, or null while the clock stands still. */
  endAt: number | null;
  lastTap: number;
  undo: Undo | null;
}

export interface Game {
  version: 1;
  settings: Settings;
  skipLimit: number;
  teams: Team[];
  /** Team indexes in playing order. */
  order: number[];
  /** The fixed collection. Every round uses exactly these words. */
  words: Card[];
  round: number; // 0, 1, 2
  pos: number; // place in `order`
  phase: Phase;
  /** Ids of the words still to be guessed in this round; the first one is on the card. */
  queue: string[];
  /** scores[round][team] */
  scores: number[][];
  turn: Turn;
}

const freshTurn = (g: Pick<Game, 'settings'>): Turn => ({
  score: 0, skips: 0, left: g.settings.seconds * 1000, endAt: null, lastTap: 0, undo: null,
});

export function newGame(settings: Settings, teams: Team[], words: Card[], skipLimit: number, rng: Rng = randomInt): Game {
  return {
    version: 1,
    settings,
    skipLimit,
    teams,
    order: shuffle(teams.map((_, i) => i), rng),
    words,
    round: 0,
    pos: 0,
    phase: 'ready',
    queue: shuffle(words.map((w) => w.id), rng),
    scores: Array.from({ length: ROUNDS }, () => teams.map(() => 0)),
    turn: freshTurn({ settings }),
  };
}

// ----- questions about the state -----
export const teamIndex = (g: Game): number => g.order[g.pos % g.order.length];
export const nextTeamIndex = (g: Game): number => g.order[(g.pos + 1) % g.order.length];
export const currentCard = (g: Game): Card | null => g.words.find((w) => w.id === g.queue[0]) ?? null;
export const timeLeft = (g: Game, now: number): number =>
  (g.turn.endAt == null ? g.turn.left : Math.min(g.settings.seconds * 1000, Math.max(0, g.turn.endAt - now)));
export const totals = (g: Game): number[] => g.teams.map((_, t) => g.scores.reduce((sum, r) => sum + r[t], 0));
export const isPaused = (g: Game): boolean => g.phase === 'play' && g.turn.endAt == null;
/** Scores may be corrected whenever the clock stands still. */
export const canAdjust = (g: Game): boolean => g.phase !== 'play' || isPaused(g);
/** Skipping belongs to round one. After that a team stays on its word until it is guessed or the time is up. */
export const hasSkip = (g: Game): boolean => g.round === 0;
export const canSkip = (g: Game): boolean => hasSkip(g) && g.queue.length > 1 && (!g.skipLimit || g.turn.skips < g.skipLimit);

/** Best team first; equal scores share a rank. */
export function ranking(g: Game): { team: number; total: number; rank: number }[] {
  const t = totals(g);
  return t.map((total, team) => ({ team, total, rank: 1 + t.filter((x) => x > total).length }))
    .sort((a, b) => a.rank - b.rank || a.team - b.team);
}

// ----- moves -----
const addPoints = (g: Game, n: number): number[][] =>
  g.scores.map((r, i) => (i === g.round ? r.map((s, t) => (t === teamIndex(g) ? Math.max(0, s + n) : s)) : r));

export function startTurn(g: Game, now: number): Game {
  if (g.phase !== 'ready') return g;
  const turn = freshTurn(g);
  return { ...g, phase: 'play', turn: { ...turn, endAt: now + turn.left } };
}

function expire(g: Game): Game {
  // The word nobody guessed goes back to the end, so the next team does not start with it.
  const [open, ...rest] = g.queue;
  const undo = g.turn.undo?.type === 'correct' ? g.turn.undo : null;
  return { ...g, phase: 'turnEnd', queue: [...rest, open], turn: { ...g.turn, left: 0, endAt: null, undo } };
}

/** Call this often while the clock runs. */
export function tick(g: Game, now: number): Game {
  if (g.phase !== 'play' || g.turn.endAt == null) return g;
  if (now >= g.turn.endAt) return expire(g);
  // The phone's clock was set back: a turn never becomes longer than chosen.
  const latest = now + g.settings.seconds * 1000;
  return g.turn.endAt > latest ? { ...g, turn: { ...g.turn, endAt: latest, lastTap: 0 } } : g;
}

/** Common checks for the two answer buttons. Returns the state to use instead when the tap does not count. */
function refuse(g: Game, now: number): Game | null {
  if (g.phase !== 'play' || g.turn.endAt == null) return g;
  if (now >= g.turn.endAt) return expire(g); // too late: no point
  if (now - g.turn.lastTap < TAP_GUARD_MS) return g;
  return null;
}

export function correct(g: Game, now: number): Game {
  const no = refuse(g, now);
  if (no) return no;
  const [id, ...queue] = g.queue;
  const turn: Turn = { ...g.turn, score: g.turn.score + 1, lastTap: now, undo: { type: 'correct', id, queue: g.queue } };
  const next = { ...g, scores: addPoints(g, 1), queue, turn };
  if (queue.length) return next;
  return { ...next, phase: g.round + 1 < ROUNDS ? 'roundEnd' : 'result', turn: { ...turn, left: timeLeft(g, now), endAt: null } };
}

export function skip(g: Game, now: number): Game {
  const no = refuse(g, now);
  if (no) return no;
  if (!canSkip(g)) return g;
  const [id, ...rest] = g.queue;
  return {
    ...g,
    queue: [...rest, id],
    turn: { ...g.turn, skips: g.turn.skips + 1, lastTap: now, undo: { type: 'skip', id, queue: g.queue } },
  };
}

/** Takes back the last Correct or Skip, once. The clock is not turned back. */
export function undo(g: Game, now: number): Game {
  const u = g.turn.undo;
  if (!u || isPaused(g)) return g;
  if (g.phase === 'play' && now >= (g.turn.endAt ?? 0)) return expire(g);
  const back: Game = u.type === 'correct'
    ? { ...g, scores: addPoints(g, -1), queue: u.queue, turn: { ...g.turn, score: g.turn.score - 1, undo: null, lastTap: now } }
    : { ...g, queue: u.queue, turn: { ...g.turn, skips: g.turn.skips - 1, undo: null, lastTap: now } };
  // After the bell only the point is taken back; the word returns to the pile.
  if (g.phase === 'turnEnd') return { ...back, queue: [...g.queue, u.id] };
  // The last word of the round was tapped by mistake: carry on where the clock stopped (paused).
  return { ...back, phase: 'play' };
}

export const pause = (g: Game, now: number): Game => {
  if (g.phase !== 'play' || g.turn.endAt == null) return g;
  if (now >= g.turn.endAt) return expire(g);
  return { ...g, turn: { ...g.turn, left: timeLeft(g, now), endAt: null } };
};

export const resume = (g: Game, now: number): Game =>
  (isPaused(g) ? { ...g, turn: { ...g.turn, endAt: now + g.turn.left } } : g);

/** Corrects the points of a team by hand, in the current round or an earlier one. Never below zero. */
export function adjust(g: Game, round: number, team: number, delta: number): Game {
  if (!canAdjust(g) || round > g.round || g.scores[round]?.[team] == null) return g;
  const value = Math.max(0, g.scores[round][team] + delta);
  if (value === g.scores[round][team]) return g;
  return { ...g, scores: g.scores.map((r, i) => (i === round ? r.map((s, t) => (t === team ? value : s)) : r)) };
}

export const nextTurn = (g: Game): Game =>
  (g.phase === 'turnEnd' ? { ...g, phase: 'ready', pos: (g.pos + 1) % g.order.length, turn: freshTurn(g) } : g);

/** Shuffles the same words again. Each round starts with another team. */
export function nextRound(g: Game, rng: Rng = randomInt): Game {
  if (g.phase !== 'roundEnd') return g;
  const round = g.round + 1;
  return { ...g, round, pos: round % g.order.length, phase: 'ready', queue: shuffle(g.words.map((w) => w.id), rng), turn: freshTurn(g) };
}

/**
 * Brings a saved game back. The clock always stands still until the players continue;
 * `seen` is the last moment the app was known to be running.
 */
export function restore(raw: unknown, seen: number): Game | null {
  const g = raw as Game | null;
  const ok = g && g.version === 1 && Array.isArray(g.words) && g.words.length > 0 && Array.isArray(g.queue)
    && Array.isArray(g.teams) && g.teams.length >= 2 && Array.isArray(g.order) && g.order.length === g.teams.length
    && Array.isArray(g.scores) && g.scores.length === ROUNDS
    && g.scores.every((r) => Array.isArray(r) && r.length === g.teams.length && r.every(Number.isFinite)) && g.turn && g.settings
    && g.queue.every((id) => g.words.some((w) => w.id === id))
    && (g.queue.length > 0 || g.phase === 'roundEnd' || g.phase === 'result');
  if (!ok) return null;
  if (g.phase !== 'play' || g.turn.endAt == null) return g;
  const started = g.turn.endAt - g.settings.seconds * 1000;
  return pause(g, Math.min(g.turn.endAt, Math.max(started, seen)));
}
