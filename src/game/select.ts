// Chooses the word collection of a new game.
import { randomInt, shuffle, type Rng } from './random.ts';
import { stems, wordKey } from './text.ts';
import type { Card, Difficulty, Lang, WordEntry, WordLang } from './types.ts';

/** When each word was last used: { fa: { id: game number }, en: {...} }. Kept apart for each language. */
export interface History {
  game: number;
  fa: Record<string, number>;
  en: Record<string, number>;
}
export const emptyHistory = (): History => ({ game: 0, fa: {}, en: {} });

export interface Filter {
  wordLang: WordLang;
  difficulty: Difficulty;
  categories: string[]; // empty = all
}

export const langsOf = (w: WordLang): Lang[] => (w === 'mixed' ? ['fa', 'en'] : [w]);

export function eligible(bank: readonly WordEntry[], f: Filter): WordEntry[] {
  const langs = langsOf(f.wordLang);
  const cats = new Set(f.categories);
  return bank.filter((w) => langs.includes(w.language)
    && (!cats.size || cats.has(w.category))
    && (f.difficulty === 'mixed' || w.difficulty === f.difficulty));
}

const meaning = (w: WordEntry) => w.conceptId ?? w.id;

/** How many words a game with this filter could have at most (translations count once). */
export const countEligible = (bank: readonly WordEntry[], f: Filter): number => new Set(eligible(bank, f).map(meaning)).size;

interface Options extends Filter {
  bank: readonly WordEntry[];
  count: number;
  history: History;
  /** Words already in the game (written by the players). */
  existing?: readonly Card[];
  rng?: Rng;
}

/**
 * 1. Words that were never used come first, then the ones used longest ago.
 * 2. Among those, categories take turns, so every selected category is represented.
 * 3. Within a category the choice is random.
 * Never in one game: the same word twice, or a word and its translation.
 * Avoided while there is a choice: entries that share a word ("black cat", "fat cat").
 */
export function selectWords({ bank, count, history, existing = [], rng = randomInt, ...filter }: Options): Card[] {
  const pool = eligible(bank, filter);
  const chosen: WordEntry[] = [];
  const keys = new Set(existing.map((c) => wordKey(c.word)));
  const meanings = new Set(bank.filter((w) => keys.has(wordKey(w.word))).map(meaning));
  const parts = new Set(existing.flatMap((c) => stems(c.word)));

  const take = (w: WordEntry) => {
    chosen.push(w);
    keys.add(wordKey(w.word));
    meanings.add(meaning(w));
    stems(w.word).forEach((s) => parts.add(s));
  };
  const clashes = (w: WordEntry) => keys.has(wordKey(w.word)) || meanings.has(meaning(w));
  const related = (w: WordEntry) => stems(w.word).some((s) => parts.has(s));

  const pick = (from: WordEntry[], need: number) => {
    const goal = chosen.length + need;
    const perCategory = new Map<string, number>();
    const lastUsed = (w: WordEntry) => history[w.language][w.id] ?? 0;
    const tiers = [...new Set(from.map(lastUsed))].sort((a, b) => a - b);
    for (const tier of tiers) {
      let left = shuffle(from.filter((w) => lastUsed(w) === tier), rng);
      for (const strict of [true, false]) {
        const later: WordEntry[] = [];
        const byCategory = new Map<string, WordEntry[]>();
        for (const w of left) byCategory.set(w.category, [...(byCategory.get(w.category) ?? []), w]);
        while (chosen.length < goal && byCategory.size) {
          const min = Math.min(...[...byCategory.keys()].map((c) => perCategory.get(c) ?? 0));
          const open = [...byCategory.keys()].filter((c) => (perCategory.get(c) ?? 0) === min);
          const cat = open[rng(open.length)];
          const list = byCategory.get(cat)!;
          const w = list.pop()!;
          if (!list.length) byCategory.delete(cat);
          if (clashes(w)) continue;
          if (strict && related(w)) { later.push(w); continue; }
          take(w);
          perCategory.set(cat, min + 1);
        }
        if (chosen.length >= goal) return;
        left = later;
      }
    }
  };

  const langs = shuffle(langsOf(filter.wordLang), rng);
  if (langs.length === 1) pick(pool, count);
  else {
    // Half Persian, half English; words the players wrote count too. The first (random) language gets the odd one.
    const total = count + existing.length;
    const quota = [Math.ceil(total / 2), Math.floor(total / 2)];
    langs.forEach((l, i) => {
      const have = existing.filter((c) => c.language === l).length;
      const need = Math.min(quota[i] - have, count - chosen.length);
      if (need > 0) pick(pool.filter((w) => w.language === l), need);
    });
    // One language ran out: fill up with the other.
    if (chosen.length < count) pick(pool.filter((w) => !chosen.includes(w)), count - chosen.length);
  }
  return chosen.map(({ id, word, language }) => ({ id, word, language }));
}

/** Marks the words of a new game as used. */
export function remember(history: History, cards: readonly Card[], bank: readonly WordEntry[]): History {
  const known = new Set(bank.map((w) => w.id));
  const next: History = { game: history.game + 1, fa: { ...history.fa }, en: { ...history.en } };
  for (const c of cards) if (known.has(c.id)) next[c.language][c.id] = next.game;
  return next;
}
