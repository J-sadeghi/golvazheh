// Plays the built game in a real browser. Run: npm run build && npm run e2e   (SHOTS=folder saves pictures)
const { chromium, devices } = require('playwright');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');
const { AsyncLocalStorage } = require('async_hooks');

const BASE = '/golvazheh/';
const DIST = path.join(__dirname, '../dist');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(DIST, p === BASE ? 'index.html' : p.slice(BASE.length));
  if (!p.startsWith(BASE) || !file.startsWith(DIST) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
});

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
let browser; let url;
const current = new AsyncLocalStorage(); // tests run side by side: each has its own errors and windows
const shotDir = process.env.SHOTS;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

async function open({ lang = 'en', store = {}, fakeClock = true, ...options } = {}) {
  const ctx = await browser.newContext({ ...PHONE, serviceWorkers: 'block', ...options });
  const { errors, contexts } = current.getStore();
  contexts.push(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (fakeClock) await page.clock.install();
  await page.addInitScript(([l, s]) => {
    if (localStorage.getItem('t')) return;
    localStorage.setItem('t', '1');
    if (l) localStorage.setItem('golvazheh.prefs', JSON.stringify({ lang: l }));
    for (const [k, v] of Object.entries(s)) localStorage.setItem(`golvazheh.${k}`, JSON.stringify(v));
  }, [lang, store]);
  await page.goto(url);
  const p = {
    page, ctx,
    tap: (id) => page.getByTestId(id).click(),
    text: (id) => page.getByTestId(id).innerText(),
    has: (id) => page.getByTestId(id).isVisible(),
    wait: (id) => page.getByTestId(id).waitFor({ timeout: 5000 }),
    game: () => page.evaluate(() => JSON.parse(localStorage.getItem('golvazheh.game'))),
    shot: async (name) => { if (!shotDir) return; if (fakeClock) await page.clock.runFor(700); await page.waitForTimeout(350); await page.screenshot({ path: `${shotDir}/${name}.png` }); },
    /** One tap on Correct/Skip, far enough from the previous one. */
    answer: async (id = 'correct') => { await page.clock.runFor(400); await page.getByTestId(id).click(); },
    noOverflow: async (where) => {
      const o = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth,
        cut: [...document.querySelectorAll('.btn,.choice button,.chip,.word-card span,.turn-info span')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent) }));
      assert.equal(o.x, 0, `${where}: page is wider than the screen`);
      assert.deepEqual(o.cut, [], `${where}: text is cut off`);
    },
    fits: async (where) => {
      const y = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      assert.ok(y <= 0, `${where}: must fit without scrolling (${y}px too tall)`);
    },
    small: async (where) => {
      const list = await page.evaluate(() => [...document.querySelectorAll('button,input')].map((e) => [e.dataset.testid ?? e.textContent, e.getBoundingClientRect()])
        .filter(([, r]) => r.width && (r.width < 43.5 || r.height < 43.5)).map(([n, r]) => `${n} ${r.width}x${r.height}`));
      assert.deepEqual(list, [], `${where}: touch targets under 44px`);
    },
  };
  return p;
}
const SETTINGS = { teams: [{ name: '', color: 'rose' }, { name: '', color: 'lapis' }], count: 5, seconds: 60, wordLang: 'en', difficulty: 'mixed', categories: [], source: 'auto' };
const startGame = async (p) => { await p.tap('new-game'); await p.page.waitForFunction(() => !document.querySelector('[data-testid=start]').disabled); await p.tap('start'); };

async function sizes(lang) {
    const phones = [[320, 568], [360, 640], [375, 667], [412, 915], [430, 932], [768, 1024], [740, 360]];
    const words = [['Procrastination', 'en'], ['Jack-o\'-lantern', 'en'], ['Mispronunciation Championship', 'en'], ['Tea', 'en'], ['تخم‌مرغ شانسی', 'fa'], ['خواستگاری', 'fa'], ['مادرشوهر سختگیر', 'fa']];
    for (const [width, height] of phones) {
      const names = lang === 'fa' ? ['مادربزرگ‌های پرواز', 'همسایه‌های پرسروصدا'] : ['The Flying Grandmas!', 'Extraordinarily Loud']; // the longest names allowed
      const p = await open({ lang, viewport: { width, height }, store: { settings: { ...SETTINGS, teams: names.map((name, i) => ({ name, color: ['rose', 'lapis'][i] })) } } });
      await startGame(p);
      await p.fits(`ready ${lang} ${width}`); await p.noOverflow('ready');
      await p.tap('start-turn');
      for (const [w, l] of words) {
        await p.page.evaluate(([word, language]) => {
          const el = document.querySelector('[data-testid=word]'); el.textContent = word; el.lang = language; el.dir = language === 'fa' ? 'rtl' : 'ltr';
          el.parentElement.style.setProperty('--n', Math.max(4, ...word.split(/[ -]/).map((x) => x.replace(/\u200c/g, '').length)));
        }, [w, l]);
        const r = await p.page.evaluate(() => { const c = document.querySelector('.word-card').getBoundingClientRect(); const e = document.querySelector('[data-testid=word]');
          const range = document.createRange(); range.selectNodeContents(e); const b = range.getBoundingClientRect();
          return { ok: b.left >= c.left && b.right <= c.right && b.top >= c.top - 2 && b.bottom <= c.bottom + 2, lines: Math.round(b.height / parseFloat(getComputedStyle(e).lineHeight)), b, c }; });
        assert.ok(r.ok, `${lang} ${width}x${height} "${w}" leaves the card ${JSON.stringify(r)}`);
        assert.ok(r.lines <= w.split(/[ -]/).length, `${lang} ${width}x${height} "${w}" breaks inside a word (${r.lines} lines)`);
      }
      await p.fits(`turn ${lang} ${width}`); await p.noOverflow(`turn ${lang} ${width}`); await p.small(`turn ${width}`);
      if (lang === 'fa' && (width === 320 || width === 740)) await p.shot(`80-turn-${width}`);
      await p.tap('pause'); await p.fits(`paused ${lang} ${width}`); if (width === 740) await p.shot(`82-paused-${lang}`); await p.tap('resume');
      await p.answer(); await p.page.clock.runFor(61000); await p.wait('turn-end'); await p.fits(`turn end ${lang} ${width}`); await p.noOverflow('turn end');
      if (width === 740 || width === 320) await p.shot(`83-turn-end-${width}-${lang}`);
      await p.tap('next-turn'); await p.shot(`84-ready-${width}-${lang}`);
      await p.tap('edit-scores'); await p.wait('scores'); await p.noOverflow('score panel'); await p.page.getByTestId('scores-done').scrollIntoViewIfNeeded(); await p.tap('scores-done');
      await p.ctx.close();
    }
  }

const tests = {
  async 'first visit asks for the language, then the Persian app is right-to-left'() {
    const p = await open({ lang: null });
    await p.shot('00-language');
    await p.tap('pick-fa');
    await p.wait('new-game');
    assert.equal(await p.page.evaluate(() => document.documentElement.dir), 'rtl');
    assert.equal(await p.has('continue'), false);
    await p.page.evaluate(() => document.fonts.ready);
    assert.ok(await p.page.evaluate(() => document.fonts.check('16px Vazirmatn', 'گ')));
    await p.shot('01-home-fa');
    await p.fits('home');
    for (const id of ['rules', 'settings', 'new-game']) { await p.tap(id); await p.noOverflow(id); await p.small(id); await p.shot(`02-${id}-fa`); await p.tap('back'); }
    const text = await p.page.evaluate(async () => document.body.innerText);
    assert.match(text, /Made by Jafar Sadeghi/);
    assert.doesNotMatch(text.replace('Golvazheh', '').replace('Made by Jafar Sadeghi', ''), /[A-Za-z0-9]/, 'Persian home has Latin text or digits');
  },
  async 'a complete English game: same words in all rounds, right scores'() {
    const p = await open({ store: { settings: { ...SETTINGS, teams: [{ name: 'Foxes', color: 'rose' }, { name: 'Owls', color: 'lapis' }, { name: 'Bears', color: 'saffron' }] } } });
    await startGame(p);
    await p.wait('ready');
    assert.equal(await p.has('word'), false, 'word hidden before start');
    const first = await p.game();
    const starters = [];
    for (let round = 0; round < 3; round++) {
      starters.push(await p.text('team'));
      const seen = [];
      await p.shot(`10-ready-en-${round}`);
      await p.tap('start-turn');
      for (let i = 0; i < 5; i++) { seen.push(await p.text('word')); if (i === 1) await p.shot(`11-turn-en-${round}`); await p.answer(); }
      assert.deepEqual(seen.sort(), first.words.map((w) => w.word).sort(), `round ${round + 1} uses the same words`);
      if (round < 2) { await p.wait('round-end'); await p.noOverflow('round end'); await p.shot(`12-round-${round}`); await p.tap('next-round'); }
    }
    await p.wait('result');
    assert.equal(new Set(starters).size, 3, 'every round starts with another team');
    assert.match(await p.text('winner'), /tie/i);
    await p.shot('13-tie-en');
    const history = await p.page.evaluate(() => JSON.parse(localStorage.getItem('golvazheh.history')));
    assert.equal(Object.keys(history.en).length, 5);
    await p.tap('again');
    await p.wait('ready');
    const second = await p.game();
    assert.ok(second.words.every((w) => !first.words.some((x) => x.id === w.id)), 'Play Again brings new words');
    assert.deepEqual(second.teams.map((t) => t.name), ['Foxes', 'Owls', 'Bears']);
  },
  async 'fast double taps count once; skip, undo, pause and time work'() {
    const p = await open({ lang: 'fa', store: { settings: { ...SETTINGS, wordLang: 'fa', count: 20 } } });
    await startGame(p); await p.tap('start-turn');
    await p.page.evaluate(() => { const b = document.querySelector('[data-testid=correct]'); b.click(); b.click(); b.click(); });
    assert.equal((await p.game()).turn.score, 1);
    const w2 = await p.text('word');
    await p.answer('skip');
    assert.notEqual(await p.text('word'), w2);
    assert.equal((await p.game()).queue.length, 19);
    await p.answer('undo');
    assert.equal(await p.text('word'), w2);
    assert.equal(await p.page.getByTestId('undo').isDisabled(), true);
    await p.shot('20-turn-fa');
    await p.tap('pause');
    assert.equal(await p.has('word'), false);
    const left = (await p.game()).turn.left;
    await p.page.clock.runFor(30000);
    assert.equal((await p.game()).turn.left, left, 'time stands still while paused');
    await p.shot('21-paused-fa');
    await p.tap('resume');
    assert.equal(await p.text('word'), w2);
    await p.page.clock.runFor(left - 9500);
    assert.ok(await p.page.locator('.clock.orange').count());
    await p.shot('22-orange-fa');
    await p.page.clock.runFor(5000);
    assert.ok(await p.page.locator('.clock.red').count());
    await p.page.clock.runFor(6000);
    await p.wait('turn-end');
    assert.equal(await p.text('turn-score'), '۱');
    await p.shot('23-turn-end-fa');
    await p.page.clock.runFor(100000);
    assert.ok(await p.has('turn-end'), 'the next turn never starts by itself');
    const next = await p.text('next-team');
    await p.tap('next-turn');
    assert.equal(await p.text('team'), next);
    assert.equal((await p.game()).queue.length, 19);
  },
  async 'refresh in the middle of a turn: paused, nothing lost'() {
    const p = await open({ store: { settings: { ...SETTINGS, count: 20 } } });
    await startGame(p); await p.tap('start-turn'); await p.answer(); await p.answer();
    await p.page.clock.runFor(10000);
    const word = await p.text('word');
    await p.page.reload();
    await p.wait('continue');
    await p.shot('30-home-continue-en');
    await p.page.clock.runFor(60000);
    await p.tap('continue');
    await p.wait('paused');
    const g = await p.game();
    assert.equal(g.turn.score, 2);
    assert.ok(g.turn.left > 44000 && g.turn.left < 52000, `left ${g.turn.left}`);
    await p.tap('resume');
    assert.equal(await p.text('word'), word);
    // a new game asks first
    await p.page.goBack(); await p.wait('paused');
    await p.page.goBack(); await p.wait('new-game');
    await startGame(p);
    await p.wait('dialog'); await p.shot('31-replace-en');
    await p.tap('no');
    assert.equal((await p.game()).turn.score, 2);
    await p.tap('start'); await p.tap('yes'); await p.wait('ready');
  },
  async 'another app or a locked screen pauses the turn'() {
    const p = await open({ store: { settings: SETTINGS } });
    await startGame(p); await p.tap('start-turn');
    await p.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.wait('paused');
  },
  async 'setup: teams, colours, numbers, categories and too few words'() {
    const p = await open();
    await p.tap('new-game');
    await p.shot('40-setup-en');
    await p.tap('team-add'); await p.tap('team-add');
    assert.equal(await p.page.getByTestId('team-add').count(), 0);
    await p.page.getByTestId('team-name-0').fill('Red Pandas');
    await p.tap('team-color-0'); await p.shot('41-colours-en'); await p.tap('color-lapis');
    await p.tap('count-custom'); await p.page.getByTestId('count-input').fill('150');
    await p.tap('time-90'); await p.tap('more'); await p.tap('difficulty-hard'); await p.tap('cat-family');
    await p.noOverflow('setup'); await p.small('setup'); await p.shot('42-setup-more-en');
    const s = await p.page.evaluate(() => JSON.parse(localStorage.getItem('golvazheh.settings')));
    assert.equal(s.count, 150); assert.equal(s.seconds, 90); assert.deepEqual(s.categories, ['family']);
    assert.equal(s.teams[0].name, 'Red Pandas');
    assert.equal(new Set(s.teams.map((t) => t.color)).size, 4);
    await p.tap('start'); await p.wait('dialog'); await p.shot('43-shortage-en');
    await p.tap('use-all'); await p.wait('ready');
    assert.equal((await p.game()).words.length, 150);
  },
  async 'mixed languages: half and half, each word in its own direction'() {
    const p = await open({ lang: 'fa', store: { settings: { ...SETTINGS, count: 40, wordLang: 'mixed' } } });
    await startGame(p);
    const g = await p.game();
    assert.equal(g.words.filter((w) => w.language === 'fa').length, 20);
    await p.tap('start-turn');
    const dirs = new Set();
    for (let i = 0; i < 12; i++) { const l = p.page.getByTestId('word'); const d = await l.getAttribute('dir'); assert.equal(d, /[آ-ی]/.test(await l.innerText()) ? 'rtl' : 'ltr'); dirs.add(d); await p.answer(); }
    assert.equal(dirs.size, 2);
  },
  async 'players write their own words in secret'() {
    const p = await open({ store: { settings: { ...SETTINGS, source: 'custom', count: 7 } } });
    await p.tap('new-game'); await p.tap('start');
    const add = async (w) => { await p.page.getByTestId('entry-input').fill(w); await p.tap('entry-add'); };
    await add('Grandpa Joe'); assert.equal(await p.page.getByTestId('entry-input').inputValue(), '');
    assert.doesNotMatch(await p.page.evaluate(() => document.body.innerText), /Grandpa/);
    await add('  grandpa  JOE '); assert.match(await p.text('entry-message'), /already/);
    await add('one two three'); assert.match(await p.text('entry-message'), /Two words/);
    for (const w of ['Tea', 'Uncle', 'Sock', 'Extra']) await add(w);
    await p.shot('50-entry-en'); await p.noOverflow('entry');
    await p.tap('entry-undo'); assert.match(await p.text('entry-count'), /4 \/ 7/);
    await add('Lamp');
    await p.tap('entry-done'); await p.wait('dialog'); await p.shot('51-fill-en');
    await p.tap('fill'); await p.wait('ready');
    const g = await p.game();
    assert.equal(g.words.length, 7); assert.equal(g.words.filter((w) => w.id.startsWith('own_')).length, 5);
    assert.ok(!g.words.some((w) => w.word === 'Extra'));
  },
  async 'personal words: paste a list, see what was refused, use them in a game'() {
    const p = await open({ store: { settings: { ...SETTINGS, source: 'mixed', count: 6 } } });
    await p.tap('settings'); await p.tap('my-words');
    await p.page.getByTestId('my-input').fill('Blue Sofa\nblue-sofa\nfar too many words\n\nCousin Bob\nKebab');
    await p.tap('my-add');
    const r = await p.text('my-report'); assert.match(r, /blue-sofa/); assert.match(r, /far too many words/);
    assert.equal(await p.page.locator('.my-list li').count(), 3);
    await p.shot('60-mywords-en'); await p.noOverflow('my words'); await p.small('my words');
    await p.tap('back'); await p.tap('back'); await p.tap('new-game'); await p.tap('start');
    await p.tap('entry-done'); await p.wait('ready');
    assert.equal((await p.game()).words.filter((w) => w.id.startsWith('my_')).length, 3);
    await p.page.getByTestId('home').click(); await p.tap('settings'); await p.tap('my-words'); await p.tap('my-clear'); await p.tap('yes');
    assert.equal(await p.page.locator('.my-list li').count(), 0);
  },
  async 'settings: language switch, theme, skip limit, history, reset'() {
    const p = await open({ store: { settings: SETTINGS, history: { game: 1, fa: { fa_0001: 1 }, en: {} } } });
    await p.tap('settings'); await p.tap('lang-fa');
    assert.equal(await p.page.evaluate(() => document.documentElement.dir), 'rtl');
    await p.tap('theme-dark'); await p.shot('70-settings-dark-fa');
    await p.tap('skips-1'); await p.tap('sound');
    await p.tap('clear-history'); await p.tap('yes');
    const h = await p.page.evaluate(() => localStorage.getItem('golvazheh.history')); assert.ok(!h || !h.includes('fa_0001'));
    await p.tap('back'); await p.shot('71-home-dark-fa');
    await startGame(p); await p.tap('start-turn'); await p.answer('skip');
    assert.equal(await p.page.getByTestId('skip').isDisabled(), true);
    await p.shot('72-turn-dark-fa');
    await p.tap('pause'); await p.tap('home'); await p.tap('settings'); await p.tap('reset'); await p.tap('yes');
    await p.wait('pick-en');
  },
  async 'every phone size, Persian: the turn fits, long words are never cut'() { await sizes('fa'); },
  async 'every phone size, English: the turn fits, long words are never cut'() { await sizes('en'); },
  async 'other screens on the smallest phone, in both languages'() {
    for (const lang of ['fa', 'en']) {
      const teams = ['rose', 'lapis', 'saffron', 'teal'].map((color) => ({ name: '', color }));
      const p = await open({ lang, viewport: { width: 320, height: 568 }, store: { settings: { ...SETTINGS, wordLang: 'mixed', teams } } });
      await p.fits(`home ${lang}`);
      for (const id of ['rules', 'settings', 'new-game']) { await p.tap(id); if (id === 'new-game') await p.tap('more'); await p.noOverflow(`${id} ${lang}`); await p.small(id); await p.tap('back'); }
      await startGame(p); await p.tap('start-turn'); await p.page.clock.runFor(61000); await p.wait('turn-end'); await p.fits(`turn end ${lang}`); await p.tap('next-turn');
      for (let r = 0; r < 3; r++) { await p.tap('start-turn'); for (let i = 0; i < 5; i++) await p.answer(); await p.noOverflow(`end of round ${lang}`); if (r < 2) { await p.tap('next-round'); } }
      await p.wait('result'); await p.noOverflow(`result ${lang}`); await p.shot(`81-result-320-${lang}`);
      await p.tap('result-home'); assert.equal(await p.has('continue'), false);
    }
  },
  async 'scores can be corrected at every step, in both languages'() {
    for (const lang of ['en', 'fa']) {
      const teams = ['rose', 'lapis', 'saffron'].map((color) => ({ name: '', color }));
      const p = await open({ lang, store: { settings: { ...SETTINGS, teams } } });
      const scores = async () => (await p.game()).scores;
      const plain = (x) => x.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
      const edit = async (fn) => { await p.tap('edit-scores'); await p.wait('scores'); await fn(); await p.noOverflow('score panel'); await p.small('score panel'); await p.tap('scores-done'); assert.equal(await p.has('scores'), false); };
      await startGame(p); await p.wait('ready');
      await edit(async () => { // before the first turn
        assert.equal(await p.page.getByTestId('minus-0').isDisabled(), true, 'never below zero');
        await p.tap('plus-0'); await p.tap('plus-0'); await p.tap('minus-0');
        assert.equal(plain(await p.text('points-0')), '1');
        assert.equal(await p.page.evaluate(() => document.querySelector('.view').inert), true);
        await p.shot(`14-edit-ready-${lang}`);
      });
      assert.equal(plain(await p.text('total-0')), '1');
      await p.shot(`14-ready-bar-${lang}`);
      await p.tap('start-turn'); assert.equal(await p.has('edit-scores'), false, 'not while the clock runs');
      await p.answer(); await p.tap('pause'); await p.shot(`14-paused-${lang}`);
      const left = (await p.game()).turn.left;
      await edit(async () => { await p.tap('plus-1'); await p.page.clock.runFor(5000); });
      assert.equal((await p.game()).turn.left, left, 'editing costs no time');
      await p.page.reload(); await p.tap('continue');
      assert.equal(plain(await p.text('total-1')), String((await scores())[0][1]), 'edits are saved');
      await p.tap('resume'); await p.page.clock.runFor(61000); await p.wait('turn-end'); await p.shot(`14-turn-end-${lang}`);
      await edit(async () => { await p.tap('plus-2'); });
      const sum0 = (await scores())[0].reduce((a, b) => a + b, 0); assert.equal(sum0, 4);
      await p.tap('next-turn'); await p.tap('start-turn'); for (let i = 0; i < 4; i++) await p.answer();
      await p.wait('round-end'); await edit(async () => { await p.tap('plus-0'); });
      await p.shot(`14-round-end-${lang}`);
      await p.tap('next-round');
      await edit(async () => { // an earlier round
        await p.tap('score-round-0'); await p.tap('minus-0'); await p.shot(`14-edit-round-${lang}`);
        await p.tap('score-round-1'); await p.tap('plus-0');
      });
      assert.equal((await scores())[0].reduce((a, b) => a + b, 0), 8);
      assert.equal((await scores())[1][0], 1);
      for (let r = 1; r < 3; r++) { await p.tap('start-turn'); for (let i = 0; i < 5; i++) await p.answer(); if (r < 2) await p.tap('next-round'); }
      await p.wait('result');
      await edit(async () => { for (let i = 0; i < 12; i++) await p.tap('plus-1'); }); // the winner follows the points
      assert.match(await p.text('winner'), lang === 'en' ? /Lotus/ : /نیلوفر/);
      await p.shot(`14-result-${lang}`);
      await p.tap('edit-scores'); await p.page.keyboard.press('Escape'); assert.equal(await p.has('scores'), false);
      await p.tap('edit-scores'); await p.page.goBack(); await p.page.waitForFunction(() => !document.querySelector('[data-testid=scores]')); assert.ok(await p.has('result'), 'Back closes only the panel');
      await p.ctx.close();
    }
  },
  async 'the credit is in English in both languages'() {
    for (const lang of ['fa', 'en']) {
      const p = await open({ lang });
      assert.equal(await p.text('credit'), 'Made by Jafar Sadeghi');
      assert.equal(await p.page.getByTestId('credit').getAttribute('dir'), 'ltr');
      await p.tap('settings'); assert.match(await p.page.locator('.version').innerText(), /Made by Jafar Sadeghi/);
      await p.shot(`15-settings-${lang}`);
      await p.ctx.close();
    }
  },
  async 'secret words survive an automatic game; personal words follow their alphabet'() {
    const p = await open({ store: { settings: SETTINGS, entered: [{ id: 'own_tea', word: 'Tea', language: 'en' }] } });
    await p.tap('settings'); await p.tap('my-words'); await p.page.getByTestId('my-input').fill('عمه مهین\nUncle Bob'); await p.tap('my-add');
    const mine = await p.page.evaluate(() => JSON.parse(localStorage.getItem('golvazheh.mywords')));
    assert.deepEqual(Object.fromEntries(mine.map((w) => [w.word, w.language])), { 'عمه مهین': 'fa', 'Uncle Bob': 'en' });
    await p.tap('back'); await p.tap('back'); await startGame(p); await p.wait('ready');
    assert.ok(await p.page.evaluate(() => localStorage.getItem('golvazheh.entered')));
  },
  async 'random tapping for a long time never breaks the game'() {
    const run = async (seed) => {
      const lang = seed % 2 ? 'fa' : 'en';
      let s = seed * 7919 + 1; const rnd = (n) => { s = (s * 48271) % 2147483647; return s % n; };
      const p = await open({ lang, store: { settings: { ...SETTINGS, wordLang: 'mixed', count: 5, seconds: 30, teams: ['rose', 'teal', 'clay'].map((color) => ({ name: '', color })) } } });
      const seen = new Set();
      for (let i = 0; i < 220; i++) {
        const ids = await p.page.evaluate(() => [...document.querySelectorAll('[data-testid]')].filter((e) => e.matches('button') && !e.disabled && !e.closest('[inert]')).map((e) => e.dataset.testid));
        assert.ok(ids.length, `seed ${seed} step ${i}: nothing to press`);
        // Mostly play on; wander off sometimes.
        const good = ids.filter((x) => /^(start|start-turn|correct|skip|undo|next-turn|next-round|continue|new-game|resume|again|yes|scores-done|plus-|minus-|edit-scores|score-round|entry-done|fill|use-all)/.test(x));
        const pool = good.length && rnd(10) < 8 ? good : ids; const id = pool[rnd(pool.length)];
        await p.page.evaluate((x) => document.querySelector(`[data-testid="${x}"]`).click(), id);
        await p.page.clock.runFor([50, 400, 400, 1500, 9000][rnd(5)]);
        const st = await p.page.evaluate(() => { const g = JSON.parse(localStorage.getItem('golvazheh.game')); const m = document.querySelector('main');
          return { g, screen: m?.dataset.testid ?? m?.className, wide: document.documentElement.scrollWidth > innerWidth, word: document.querySelector('[data-testid=word]')?.textContent }; });
        seen.add(st.screen); assert.ok(st.screen, `seed ${seed} step ${i} (${id}): empty screen`); assert.equal(st.wide, false, `seed ${seed} ${id}: too wide`);
        if (st.g) {
          assert.ok(st.g.scores.flat().every((x) => Number.isInteger(x) && x >= 0), `seed ${seed} ${id}: scores ${JSON.stringify(st.g.scores)}`);
          assert.equal(new Set(st.g.queue).size, st.g.queue.length); assert.ok(st.g.turn.left >= 0 && st.g.turn.left <= st.g.settings.seconds * 1000);
        }
        if (st.screen === 'turn') assert.ok(st.word, 'a word on the card');
        if (rnd(60) === 0) await p.page.reload();
      }
      await p.ctx.close(); return seen;
    };
    const all = new Set((await Promise.all([1, 2, 3, 4].map(run))).flatMap((x) => [...x]));
    for (const x of ['ready', 'turn', 'paused', 'turn-end', 'round-end']) assert.ok(all.has(x), `never reached ${x}`);
  },
  async 'skip only in round one; guessed words never come back to the other team'() {
    for (const lang of ['fa', 'en']) {
      const p = await open({ lang, store: { settings: { ...SETTINGS, wordLang: lang } } });
      await startGame(p);
      const all = (await p.game()).words.map((w) => w.word).sort();
      for (let round = 0; round < 3; round++) {
        const guessed = [];
        if (round) await p.shot(`16-ready-${round}-${lang}`);
        await p.tap('start-turn');
        assert.equal(await p.page.getByTestId('skip').count(), round ? 0 : 1, `round ${round + 1}`);
        if (!round) await p.answer('skip');
        for (let i = 0; i < 2; i++) { guessed.push(await p.text('word')); await p.answer(); }
        if (round) await p.shot(`16-turn-${round}-${lang}`);
        await p.noOverflow('turn without skip');
        const stuck = await p.text('word');
        await p.page.clock.runFor(61000); await p.wait('turn-end'); await p.tap('next-turn'); await p.tap('start-turn');
        for (let i = 0; i < 3; i++) { const w = await p.text('word'); assert.ok(!guessed.includes(w), 'the other team saw a guessed word'); guessed.push(w); await p.answer(); }
        assert.ok(guessed.includes(stuck), 'the word nobody guessed comes back');
        assert.deepEqual(guessed.sort(), all, 'the same words in every round');
        if (round < 2) await p.tap('next-round');
      }
      await p.wait('result'); await p.ctx.close();
    }
  },
  async 'a mistaken last answer can be undone after the round has ended'() {
    const p = await open({ store: { settings: SETTINGS } });
    await startGame(p); await p.tap('start-turn'); for (let i = 0; i < 5; i++) await p.answer();
    await p.wait('round-end'); await p.page.clock.runFor(400); await p.tap('undo'); await p.wait('paused');
    const g = await p.game(); assert.equal(g.queue.length, 1); assert.equal(g.turn.score, 4);
    await p.tap('resume'); await p.answer(); await p.wait('round-end');
  },
  async 'real clock: ten seconds are ten seconds'() {
    const p = await open({ fakeClock: false, store: { settings: { ...SETTINGS, seconds: 30 } } });
    await startGame(p); await p.tap('start-turn'); await p.wait('clock');
    await p.page.waitForFunction(() => document.querySelector('[data-testid=clock]')?.textContent === '28', null, { polling: 20 }); const a = Date.now();
    await p.page.waitForFunction(() => document.querySelector('[data-testid=clock]')?.textContent === '18', null, { polling: 20 });
    assert.ok(Math.abs(Date.now() - a - 10000) < 350, `took ${Date.now() - a} ms`);
  },
  async 'installable and playable offline, also on iPhone and Android profiles'() {
    for (const name of ['iPhone 13', 'Pixel 7']) {
      const { defaultBrowserType, ...device } = devices[name];
      const p = await open({ ...device, lang: 'fa', fakeClock: false, serviceWorkers: 'allow' });
      await p.wait('install'); await p.shot(`90-home-${name.replace(' ', '')}`); await p.fits(name);
      const m = await p.page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
      assert.equal(m.display, 'standalone'); assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
      for (const i of m.icons) assert.equal((await p.page.request.get(new URL(i.src, url).href)).status(), 200);
      await p.page.evaluate(() => navigator.serviceWorker.ready); await p.page.waitForTimeout(1500);
      await p.ctx.setOffline(true); await p.page.reload();
      await startGame(p); await p.tap('start-turn'); assert.ok(await p.text('word'));
      await p.ctx.close();
    }
  },
};

(async () => {
  await new Promise((r) => { server.listen(0, r); });
  url = `http://localhost:${server.address().port}${BASE}`;
  browser = await chromium.launch();
  let bad = 0;
  const list = Object.entries(tests).filter(([name]) => !process.argv[2] || name.includes(process.argv[2]));
  const runOne = async ([name, run]) => {
    const own = { errors: [], contexts: [] };
    try {
      await current.run(own, run);
      assert.deepEqual(own.errors, [], 'browser errors');
      console.log(`ok   ${name}`);
    } catch (e) { bad++; console.log(`FAIL ${name}\n     ${String(e.message).slice(0, 700)}`); }
    for (const c of own.contexts) await c.close();
  };
  const timing = list.filter(([n]) => n.startsWith('real clock')); // measured alone, on a quiet computer
  const queue = list.filter((x) => !timing.includes(x));
  const worker = async () => { while (queue.length) await runOne(queue.shift()); };
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, worker));
  for (const x of timing) await runOne(x);
  await browser.close(); server.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
