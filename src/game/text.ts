// Text rules shared by the word bank, the custom words and the tests.
import type { Lang } from './types.ts';

export const MAX_WORDS = 2;
const MAX_LENGTH = 32;
const ZWNJ = '\u200c';

/** Clean up what people type or paste, keeping it readable (this is what is shown on the card). */
export function tidy(raw: string): string {
  let s = raw.normalize('NFC')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '') // invisible direction marks
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/ۀ/g, 'هٔ')
    .replace(/[\u0640]/g, '') // tatweel
    .replace(/[’‘`´]/g, "'").replace(/[‐‑‒–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/ ?\u200c+ ?/g, (m) => (m.includes(' ') ? ' ' : ZWNJ));
  s = s.replace(/^[\s\u200c.,،؛;:!؟?*•\-–"«»()]+|[\s\u200c.,،؛;:!؟?*•\-–"«»()]+$/g, '');
  return s;
}

/** Two entries with the same key are the same word: spaces, half-spaces, hyphens, case and marks do not matter. */
export function wordKey(raw: string): string {
  return tidy(raw).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
    .replace(/[\u064b-\u065f\u0670]/g, '') // Persian/Arabic vowel marks
    .replace(/[أإٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ی')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

// "merry-go-round", "mother-in-law": natural chains with a small linking word.
const LINK = /^(and|or|the|of|in|on|to|go|a|up|as|tac|it|o')$/i;

/**
 * How many words an entry has. A half-space does not start a new word, a natural hyphen neither.
 * Joining separate words with punctuation (a+b, a_b, a-b-c-d) does not get around the limit.
 */
export function countWords(raw: string): number {
  const tokens = tidy(raw).split(/[\s,،؛;/\\|_+=]+/).filter(Boolean);
  let n = 0;
  for (const token of tokens) {
    const parts = token.split('-').filter(Boolean);
    const natural = parts.length <= 2 || (parts.length <= 5 && parts.some((p, i) => i > 0 && LINK.test(p)));
    n += natural ? 1 : parts.length;
    const joins = token.split(ZWNJ).length - 1;
    if (joins > 4) n += joins - 4;
  }
  return n;
}

export const detectLang = (raw: string): Lang => (/[\u0600-\u06ff]/.test(raw) ? 'fa' : 'en');

/** The language of a word follows its letters; `chosen` decides when they do not tell (numbers, or both alphabets). */
export const langOf = (raw: string, chosen: Lang): Lang => {
  const fa = /[\u0600-\u06ff]/.test(raw); const en = /[a-z]/i.test(raw);
  return fa === en ? chosen : fa ? 'fa' : 'en';
};

export type Reject = 'empty' | 'tooLong' | 'duplicate';

/** Checks one custom entry. `taken` holds the keys that already exist. */
export function checkWord(raw: string, taken: ReadonlySet<string>): { word: string; key: string; error: Reject | null } {
  const word = tidy(raw);
  const key = wordKey(word);
  let error: Reject | null = null;
  if (!key) error = 'empty';
  else if (countWords(raw) > MAX_WORDS || word.length > MAX_LENGTH) error = 'tooLong';
  else if (taken.has(key)) error = 'duplicate';
  return { word, key, error };
}

/** The meaningful parts of an entry, used to keep "black cat" and "fat cat" out of the same game. */
export const stems = (word: string): string[] =>
  tidy(word).toLowerCase().split(/[\s-]+/).map(wordKey).filter((w) => w.length > 2).map((w) => w.replace(/(?<=\w{3})s$/, ''));
