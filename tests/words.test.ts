import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkWord, countWords, tidy, wordKey } from '../src/game/text.ts';
import { CATEGORIES } from '../src/game/categories.ts';
import type { WordEntry } from '../src/game/types.ts';

export const load = (l: string): WordEntry[] => JSON.parse(readFileSync(new URL(`../src/data/words.${l}.json`, import.meta.url), 'utf8'));
const banks = { fa: load('fa'), en: load('en') };

for (const lang of ['fa', 'en'] as const) {
  const bank = banks[lang];
  test(`${lang}: at least 3,000 unique entries`, () => {
    assert.ok(new Set(bank.map((w) => wordKey(w.word))).size >= 3000);
    assert.equal(new Set(bank.map((w) => wordKey(w.word))).size, bank.length, 'normalized duplicates');
    assert.equal(new Set(bank.map((w) => w.id)).size, bank.length, 'ids');
  });
  test(`${lang}: every entry has one or two words`, () => {
    for (const w of bank) assert.ok(countWords(w.word) >= 1 && countWords(w.word) <= 2, w.word);
    const two = bank.filter((w) => countWords(w.word) === 2).length / bank.length;
    assert.ok(two > 0.3 && two < 0.5, `two-word share ${two}`);
  });
  test(`${lang}: labels and spelling`, () => {
    for (const w of bank) {
      assert.equal(w.language, lang);
      assert.ok(['easy', 'medium', 'hard'].includes(w.difficulty), w.word);
      assert.ok(CATEGORIES.some((c) => c.id === w.category && c.langs.includes(lang)), w.word);
      assert.equal(w.word, tidy(w.word), 'already clean');
      if (lang === 'fa') assert.match(w.word, /^[آ-یءئؤأۀٔ ‌\u064b]+$/u, w.word);
      else assert.match(w.word, /^[A-Za-z0-9éàÀé' .-]+$/, w.word);
    }
    for (const c of CATEGORIES.filter((x) => x.langs.includes(lang))) {
      assert.ok(bank.filter((w) => w.category === c.id).length >= 60, c.id);
    }
    for (const d of ['easy', 'medium', 'hard']) assert.ok(bank.filter((w) => w.difficulty === d).length >= 800, d);
  });
}

test('the two-word limit cannot be avoided', () => {
  assert.equal(countWords('دندان مصنوعی'), 2);
  assert.equal(countWords('شعبده‌باز'), 1);
  assert.equal(countWords('ماست و خیار'), 3);
  assert.equal(countWords('Merry-go-round'), 1);
  assert.equal(countWords('Mother-in-law'), 1);
  assert.equal(countWords('big-red-angry-dog'), 4);
  assert.equal(countWords('big_red_dog'), 3);
  assert.equal(countWords('  Ice   Cream '), 2);
});

test('duplicates are found after normalizing', () => {
  assert.equal(wordKey('كيف پول'), wordKey('کیف‌پول'));
  assert.equal(wordKey('کله پاچه'), wordKey('کله‌پاچه'));
  assert.equal(wordKey('Ping Pong'), wordKey('ping-pong'));
  assert.equal(wordKey("Valentine’s Day"), wordKey('valentines day'));
  assert.notEqual(wordKey('شیر'), wordKey('سیر'));
});

test('custom words are checked', () => {
  const taken = new Set([wordKey('Ice Cream')]);
  assert.equal(checkWord('   ', taken).error, 'empty');
  assert.equal(checkWord('one two three', taken).error, 'tooLong');
  assert.equal(checkWord('ice-cream', taken).error, 'duplicate');
  assert.deepEqual(checkWord('  «سيب  زميني» ', taken), { word: 'سیب زمینی', key: 'سیبزمینی', error: null });
});

test('fa: no foreign names of people, films or characters', () => {
  const words = new Set((JSON.parse(readFileSync(new URL('../src/data/words.fa.json', import.meta.url), 'utf8')) as { word: string }[]).map((w) => w.word));
  for (const name of ['ویلی ونکا', 'هری پاتر', 'دارث ویدر', 'گندالف', 'بتمن', 'میکی موس', 'ریک‌ومورتی', 'هومر سیمپسون', 'ژان والژان', 'زئوس', 'شکسپیر', 'بیل گیتس']) {
    assert.ok(!words.has(name), name);
  }
});
