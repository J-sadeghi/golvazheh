import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  adjust, canSkip, correct, currentCard, isPaused, newGame, nextRound, nextTurn, pause, ranking, restore, resume, skip, startTurn,
  teamIndex, tick, timeLeft, totals, undo, type Game,
} from '../src/game/game.ts';
import { defaultSettings } from '../src/game/storage.ts';

const T0 = 1_000_000;
const make = (words = 5, teams = 2, skipLimit = 0, seconds = 60): Game => newGame(
  { ...defaultSettings('en'), seconds, count: words },
  Array.from({ length: teams }, (_, i) => ({ name: `T${i}`, color: 'rose' })),
  Array.from({ length: words }, (_, i) => ({ id: `w${i}`, word: `Word${i}`, language: 'en' as const })),
  skipLimit,
);
const sum = (g: Game) => totals(g).reduce((a, b) => a + b, 0);

test('correct: one point, next word, same clock', () => {
  let g = startTurn(make(), T0);
  const first = currentCard(g)!.id;
  g = correct(g, T0 + 1000);
  assert.equal(g.turn.score, 1);
  assert.equal(g.scores[0][teamIndex(g)], 1);
  assert.ok(!g.queue.includes(first));
  assert.ok(g.words.some((w) => w.id === first), 'stays in the collection');
  assert.equal(timeLeft(g, T0 + 1000), 59000);
});

test('rapid taps count once', () => {
  let g = startTurn(make(), T0);
  for (const ms of [1000, 1010, 1100, 1250]) g = correct(g, T0 + ms);
  assert.equal(g.turn.score, 1);
  g = correct(g, T0 + 1400);
  assert.equal(g.turn.score, 2);
});

test('skip: no point, word goes to the end', () => {
  let g = startTurn(make(), T0);
  const before = g.queue;
  g = skip(g, T0 + 1000);
  assert.deepEqual(g.queue, [...before.slice(1), before[0]]);
  assert.equal(sum(g), 0);
});

test('skip limit and last word', () => {
  let g = startTurn(make(5, 2, 2), T0);
  g = skip(skip(skip(g, T0 + 1000), T0 + 2000), T0 + 3000);
  assert.equal(g.turn.skips, 2);
  assert.equal(canSkip(g), false);
  let one = startTurn(make(1), T0);
  one = skip(one, T0 + 1000);
  assert.equal(currentCard(one)!.id, 'w0');
  assert.equal(one.turn.skips, 0);
});

test('rounds two and three: no skipping, the word stays until it is guessed or the time is up', () => {
  let g = startTurn(make(5, 2), T0);
  for (let i = 1; i <= 5; i++) g = correct(g, T0 + i * 1000);
  for (const round of [1, 2]) {
    g = startTurn(nextRound(g), T0);
    assert.equal(g.round, round);
    const word = currentCard(g)!.id;
    assert.equal(canSkip(g), false);
    assert.equal(skip(g, T0 + 1000), g);
    assert.equal(currentCard(resume(pause(g, T0 + 2000), T0 + 3000))!.id, word, 'pausing is no way out');
    for (let i = 1; i <= 5; i++) g = correct(g, T0 + i * 1000);
  }
  assert.equal(g.phase, 'result');
});

test('a guessed word is never shown again in the same round; every round has the same words', () => {
  for (let n = 0; n < 60; n++) {
    let g = make(20, 2 + (n % 3)); let now = T0;
    const all = g.words.map((w) => w.id).sort();
    for (let round = 0; round < 3; round++) {
      const guessed = new Set<string>();
      while (g.phase === 'ready' || g.phase === 'play' || g.phase === 'turnEnd') {
        if (g.phase === 'ready') g = startTurn(g, now);
        else if (g.phase === 'turnEnd') g = nextTurn(g);
        else {
          const id = currentCard(g)!.id;
          assert.ok(!guessed.has(id), 'only words that are still open');
          now += 5000;
          const before = g.turn.score;
          g = Math.random() < 0.3 ? skip(g, now) : Math.random() < 0.5 ? correct(g, now) : tick(g, now);
          if (g.turn.score > before) guessed.add(id);
        }
      }
      assert.deepEqual([...guessed].sort(), all);
      if (round < 2) g = nextRound(g);
    }
  }
});

test('undo restores score, word, queue and counters, once', () => {
  const g = startTurn(make(5, 2, 1), T0);
  const c = undo(correct(g, T0 + 1000), T0 + 1500);
  assert.deepEqual([c.queue, c.scores, c.turn.score], [g.queue, g.scores, 0]);
  assert.equal(undo(c, T0 + 1600), c, 'nothing left to undo');
  assert.equal(timeLeft(c, T0 + 2000), 58000, 'clock not turned back');
  const s = undo(skip(g, T0 + 1000), T0 + 1500);
  assert.deepEqual([s.queue, s.turn.skips], [g.queue, 0]);
  assert.ok(canSkip(s));
});

test('time up: answers stop, the open word stays in the pile, nothing starts by itself', () => {
  let g = startTurn(make(), T0);
  g = correct(g, T0 + 1000);
  const open = currentCard(g)!.id;
  assert.equal(tick(g, T0 + 59999), g);
  const late = correct(g, T0 + 60000);
  assert.equal(late.phase, 'turnEnd');
  assert.equal(sum(late), 1, 'no point after the bell');
  assert.ok(late.queue.includes(open));
  assert.notEqual(late.queue[0], open);
  assert.equal(correct(late, T0 + 60500), late);
  assert.equal(skip(late, T0 + 60500), late);
  const next = nextTurn(late);
  assert.equal(next.phase, 'ready');
  assert.equal(next.turn.endAt, null);
  assert.notEqual(teamIndex(next), teamIndex(late));
  // an answer in the last moment still counts
  assert.equal(correct(g, T0 + 59999).turn.score, 2);
});

test('undo after the bell gives the point back and returns the word', () => {
  let g = startTurn(make(), T0);
  const id = currentCard(g)!.id;
  g = tick(correct(g, T0 + 59000), T0 + 60000);
  g = undo(g, T0 + 61000);
  assert.equal(g.phase, 'turnEnd');
  assert.equal(sum(g), 0);
  assert.equal(g.turn.score, 0);
  assert.equal(g.queue.length, 5);
  assert.ok(g.queue.includes(id));
});

test('pause stops the clock; answers are ignored; resume continues', () => {
  let g = startTurn(make(), T0);
  g = pause(g, T0 + 20000);
  assert.ok(isPaused(g));
  assert.equal(timeLeft(g, T0 + 999999), 40000);
  assert.equal(correct(g, T0 + 21000), g);
  assert.equal(skip(g, T0 + 21000), g);
  g = resume(g, T0 + 500000);
  assert.equal(timeLeft(g, T0 + 510000), 30000);
});

test('the last word ends the round at once; undo brings it back paused', () => {
  let g = startTurn(make(1), T0);
  g = correct(g, T0 + 5000);
  assert.equal(g.phase, 'roundEnd');
  const back = undo(g, T0 + 9000);
  assert.ok(isPaused(back));
  assert.equal(timeLeft(back, T0 + 99999), 55000);
  assert.equal(sum(back), 0);
  const n = nextRound(g);
  assert.equal(n.turn.left, 60000, 'unused time is not carried over');
});

function playAll(g: Game, skill = 700): Game {
  let now = T0;
  const starters: number[] = [];
  const original = [...g.words.map((w) => w.id)].sort();
  while (g.phase !== 'result') {
    if (g.phase === 'ready') {
      if (g.turn.score === 0 && g.queue.length === g.words.length && starters.length === g.round) {
        starters.push(teamIndex(g));
        assert.deepEqual([...g.queue].sort(), original, 'same collection in every round');
      }
      g = startTurn(g, now);
    } else if (g.phase === 'play') {
      now += 400 + Math.floor(Math.random() * skill * 20);
      g = Math.random() < 0.25 ? skip(g, now) : correct(g, now);
      if (Math.random() < 0.05) g = undo(g, now + 1);
      g = tick(g, now);
      if (isPaused(g)) g = resume(g, now);
    } else if (g.phase === 'turnEnd') {
      const t = g.pos;
      g = nextTurn(g);
      assert.equal(g.pos, (t + 1) % g.order.length);
    } else g = nextRound(g);
  }
  assert.equal(starters.length, 3);
  assert.equal(new Set(starters).size, Math.min(3, g.teams.length), 'another team starts each round');
  return g;
}

test('200 complete games: every round uses the same words and every word gives one point', () => {
  for (let i = 0; i < 200; i++) {
    const words = 5 + (i % 40); const teams = 2 + (i % 3);
    const g = playAll(make(words, teams, i % 4));
    assert.equal(sum(g), words * 3);
    for (const round of g.scores) assert.equal(round.reduce((a, b) => a + b, 0), words);
    assert.ok(g.scores.flat().every((s) => s >= 0));
  }
});

test('scores can be corrected by hand whenever the clock stands still', () => {
  let g = make(5, 3);
  g = adjust(g, 0, 1, 1);
  assert.deepEqual(g.scores[0], [0, 1, 0]);
  assert.equal(adjust(g, 0, 0, -1), g, 'never below zero');
  assert.equal(adjust(g, 1, 0, 1), g, 'not for a round that has not started');
  assert.equal(adjust(g, 0, 7, 1), g, 'unknown team');
  g = startTurn(g, T0);
  assert.equal(adjust(g, 0, 0, 1), g, 'not while the clock runs');
  const me = teamIndex(g);
  g = pause(correct(g, T0 + 1000), T0 + 2000);
  const before = g.turn;
  g = adjust(g, 0, me, -9);
  assert.equal(g.scores[0][me], 0);
  assert.equal(g.turn, before, 'clock, word and turn stay as they are');
  // Undo after the points were already taken away must not go below zero.
  const back = undo(resume(g, T0 + 3000), T0 + 3500);
  assert.ok(back.scores.flat().every((s) => s >= 0));
  const end = playAll(make(5, 2));
  const [a, b] = totals(end);
  const fixed = adjust(end, 0, a >= b ? 1 : 0, 50);
  assert.equal(fixed.phase, 'result');
  assert.equal(ranking(fixed)[0].team, a >= b ? 1 : 0, 'the winner follows');
});

test('a phone clock that is set back never makes a turn longer', () => {
  const g = startTurn(make(), T0);
  const t = tick(g, T0 - 3_600_000);
  assert.equal(timeLeft(t, T0 - 3_600_000), 60000);
  assert.equal(tick(t, T0 - 3_600_000 + 60000).phase, 'turnEnd');
  assert.ok(pause(g, T0 - 3_600_000).turn.left <= 60000);
});

test('ranking and ties', () => {
  const g = { ...make(5, 3), scores: [[1, 3, 1], [2, 0, 2], [0, 0, 0]] };
  assert.deepEqual(ranking(g).map((r) => r.rank), [1, 1, 1]);
  const h = { ...g, scores: [[1, 3, 1], [2, 4, 2], [0, 0, 0]] };
  assert.deepEqual(ranking(h).map((r) => [r.team, r.rank]), [[1, 1], [0, 2], [2, 2]]);
});

test('the starting order is random', () => {
  const first = new Set(Array.from({ length: 60 }, () => teamIndex(make(5, 3))));
  assert.equal(first.size, 3);
});

test('save and restore: comes back paused with the right time; damaged data is refused', () => {
  const g = correct(startTurn(make(), T0), T0 + 1000);
  const saved = JSON.parse(JSON.stringify(g));
  const back = restore(saved, T0 + 15000)!;
  assert.ok(isPaused(back));
  assert.equal(timeLeft(back, T0 + 9_999_999), 45000);
  assert.deepEqual(back.queue, g.queue);
  assert.equal(timeLeft(restore(saved, 0)!, 0), 60000, 'never more than a full turn');
  assert.equal(restore(saved, T0 + 70000)!.phase, 'turnEnd');
  for (const bad of [null, {}, 5, { ...saved, queue: ['nope'] }, { ...saved, words: [] }, { ...saved, version: 9 }, { ...saved, scores: [[], [], []] }]) assert.equal(restore(bad, 0), null);
});
