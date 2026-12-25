import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomInt, shuffle } from '../src/game/random.ts';
import { countEligible, eligible, emptyHistory, remember, selectWords, type Filter } from '../src/game/select.ts';
import { stems, wordKey } from '../src/game/text.ts';
import type { WordEntry } from '../src/game/types.ts';

const load = (l: string): WordEntry[] => JSON.parse(readFileSync(new URL(`../src/data/words.${l}.json`, import.meta.url), 'utf8'));
const bank = [...load('fa'), ...load('en')];
const byId = new Map(bank.map((w) => [w.id, w]));
const all: Filter = { wordLang: 'fa', difficulty: 'mixed', categories: [] };

test('random numbers are even', () => {
  const n = 7; const N = 70000; const hits = Array(n).fill(0);
  for (let i = 0; i < N; i++) hits[randomInt(n)]++;
  for (const h of hits) assert.ok(Math.abs(h - N / n) < 500, String(hits));
});

test('shuffle keeps every item and is even', () => {
  const first = Array(4).fill(0);
  for (let i = 0; i < 20000; i++) {
    const s = shuffle([0, 1, 2, 3]);
    assert.deepEqual([...s].sort(), [0, 1, 2, 3]);
    first[s[0]]++;
  }
  for (const f of first) assert.ok(Math.abs(f - 5000) < 400, String(first));
});

test('60 games in a row: no repeats inside a game, and no word twice before all were used', () => {
  let history = emptyHistory();
  const used = new Set<string>();
  for (let g = 0; g < 60; g++) {
    const cards = selectWords({ bank, ...all, count: 40, history });
    assert.equal(cards.length, 40);
    assert.equal(new Set(cards.map((c) => wordKey(c.word))).size, 40);
    for (const c of cards) { assert.ok(!used.has(c.id), `${c.word} came back in game ${g}`); used.add(c.id); }
    history = remember(history, cards, bank);
  }
  assert.equal(Object.keys(history.en).length, 0, 'separate histories');
  assert.equal(used.size, 2400);
});

test('when everything was used, the oldest words come back first', () => {
  const f: Filter = { wordLang: 'fa', difficulty: 'easy', categories: ['famous'] };
  const small = eligible(bank, f);
  let history = emptyHistory();
  const games: string[][] = [];
  for (let g = 0; g < 6; g++) {
    const cards = selectWords({ bank, ...f, count: 15, history });
    games.push(cards.map((c) => c.id));
    history = remember(history, cards, bank);
  }
  const perWord = small.map((w) => games.filter((x) => x.includes(w.id)).length);
  assert.ok(Math.max(...perWord) - Math.min(...perWord) <= 1, `uneven use: ${perWord}`);
});

test('mixed languages: half and half, never a word with its translation', () => {
  for (let g = 0; g < 60; g++) {
    const cards = selectWords({ bank, ...all, wordLang: 'mixed', count: 41, history: emptyHistory() });
    const fa = cards.filter((c) => c.language === 'fa').length;
    assert.ok(fa === 20 || fa === 21, String(fa));
    const concepts = cards.map((c) => byId.get(c.id)!.conceptId).filter(Boolean);
    assert.equal(new Set(concepts).size, concepts.length);
  }
});

test('categories are balanced, filters respected, related entries avoided', () => {
  const categories = ['animals', 'food', 'jobs', 'funny'];
  for (const wordLang of ['fa', 'en'] as const) {
    for (let g = 0; g < 20; g++) {
      const cards = selectWords({ bank, wordLang, difficulty: 'medium', categories, count: 40, history: emptyHistory() });
      const words = cards.map((c) => byId.get(c.id)!);
      assert.ok(words.every((w) => w.difficulty === 'medium' && w.language === wordLang));
      for (const c of categories) assert.equal(words.filter((w) => w.category === c).length, 10, c);
      const parts = words.flatMap((w) => [...new Set(stems(w.word))]);
      assert.equal(new Set(parts).size, parts.length, 'two entries share a word');
    }
  }
});

test('players’ words are never repeated or translated by the database', () => {
  const existing = [{ id: 'c1', word: 'زرافه', language: 'fa' as const }, { id: 'c2', word: 'پیتزا', language: 'fa' as const }];
  const f: Filter = { wordLang: 'mixed', difficulty: 'easy', categories: ['animals', 'food'] };
  for (let g = 0; g < 30; g++) {
    const cards = selectWords({ bank, ...f, count: 60, history: emptyHistory(), existing });
    assert.ok(!cards.some((c) => ['زرافه', 'Giraffe', 'پیتزا', 'Pizza'].includes(c.word)));
  }
});

test('too few words: returns what there is', () => {
  const f: Filter = { wordLang: 'en', difficulty: 'easy', categories: ['funny'] };
  const max = countEligible(bank, f);
  assert.ok(max < 100);
  assert.equal(selectWords({ bank, ...f, count: 150, history: emptyHistory() }).length, max);
});
