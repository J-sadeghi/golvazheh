export type Lang = 'fa' | 'en';
export type WordLang = Lang | 'mixed';
export type Level = 'easy' | 'medium' | 'hard';
export type Difficulty = Level | 'mixed';
export type Source = 'auto' | 'custom' | 'mixed';

/** One entry of the word bank (src/data/words.*.json). */
export interface WordEntry {
  id: string;
  word: string;
  language: Lang;
  category: string;
  difficulty: Level;
  funny?: boolean;
  /** Entries of both languages with the same conceptId are translations of each other. */
  conceptId?: string;
}

/** A word as it is used inside a game. */
export interface Card {
  id: string;
  word: string;
  language: Lang;
}

export interface Team {
  name: string;
  color: string;
}

export interface Settings {
  teams: Team[];
  count: number;
  seconds: number;
  wordLang: WordLang;
  difficulty: Difficulty;
  /** Selected category ids; an empty list means "all categories". */
  categories: string[];
  source: Source;
}

export interface Preferences {
  lang: Lang;
  sound: boolean;
  vibration: boolean;
  theme: 'auto' | 'light' | 'dark';
  /** 0 = unlimited */
  skipLimit: number;
}
