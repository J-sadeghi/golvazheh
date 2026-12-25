// words/*.txt → src/data/words.*.json      Run: npm run words
// Checks every entry (max two words, no duplicates, known category) and keeps the ids of existing words.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { countWords, tidy, wordKey } from '../src/game/text.ts';
import { CATEGORIES } from '../src/game/categories.ts';
import type { Lang, Level, WordEntry } from '../src/game/types.ts';

const root = new URL('../', import.meta.url);
const slug = (s: string) => wordKey(s);
const errors: string[] = [];

function parse(lang: Lang): WordEntry[] {
  const jsonUrl = new URL(`src/data/words.${lang}.json`, root);
  const old: WordEntry[] = existsSync(jsonUrl) ? JSON.parse(readFileSync(jsonUrl, 'utf8')) : [];
  const ids = new Map(old.map((w) => [wordKey(w.word), w.id]));
  let next = Math.max(0, ...old.map((w) => Number(w.id.slice(3)))) + 1;
  const seen = new Map<string, string>();
  const out: WordEntry[] = [];
  let category = '';
  readFileSync(new URL(`words/${lang}.txt`, root), 'utf8').split('\n').forEach((line, i) => {
    const at = `words/${lang}.txt:${i + 1}`;
    const s = line.trim();
    if (!s || s.startsWith('//')) return;
    if (s.startsWith('#')) {
      category = s.slice(1).trim();
      if (!CATEGORIES.some((c) => c.id === category && c.langs.includes(lang))) errors.push(`${at} unknown category "${category}"`);
      return;
    }
    const m = s.match(/^(easy|medium|hard):(.*)$/);
    if (!m) { errors.push(`${at} should start with easy:, medium: or hard:`); return; }
    for (const raw of m[2].split(/[،,]/)) {
      if (!raw.trim()) continue;
      const [text, concept] = raw.split('=').map((x) => x.trim());
      const funny = raw.includes('*');
      const word = tidy(text.replace('*', ''));
      const key = wordKey(word);
      if (countWords(word) > 2) errors.push(`${at} more than two words: ${word}`);
      if (seen.has(key)) errors.push(`${at} duplicate: ${word} (also in ${seen.get(key)})`);
      seen.set(key, category);
      const conceptId = concept?.replace('*', '') || (lang === 'en' ? slug(word) : undefined);
      out.push({
        id: ids.get(key) ?? `${lang}_${String(next++).padStart(4, '0')}`,
        word, language: lang, category, difficulty: m[1] as Level,
        ...(funny && { funny }), ...(conceptId && { conceptId }),
      });
    }
  });
  return out;
}

const fa = parse('fa');
const en = parse('en');
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

// A concept id is only useful when both languages have it.
const concepts = (list: WordEntry[]) => new Set(list.map((w) => w.conceptId).filter(Boolean));
const shared = { fa: concepts(en), en: concepts(fa) };
for (const [lang, list] of [['fa', fa], ['en', en]] as const) {
  for (const w of list) if (w.conceptId && !shared[lang].has(w.conceptId)) delete w.conceptId;
  writeFileSync(new URL(`src/data/words.${lang}.json`, root), `[\n${list.map((w) => JSON.stringify(w)).join(',\n')}\n]\n`);
  const two = list.filter((w) => w.word.includes(' ')).length;
  console.log(`${lang}: ${list.length} entries, ${Math.round((two / list.length) * 100)}% two-word, ${list.filter((w) => w.conceptId).length} with a translation in the other language`);
}
