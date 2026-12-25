import { useEffect, useMemo, useState } from 'react';
import { setFeedback, unlockAudio } from './app/feedback.ts';
import { useBackButton, useBank, useGame, useInstall, useWakeLock } from './app/hooks.ts';
import { applyPendingUpdate, setReloadGuard } from './app/registerSW.ts';
import { Dialog, I18nContext, makeI18n, type DialogData } from './app/ui.tsx';
import { adjust, correct, isPaused, newGame, nextRound, nextTurn, pause, resume, skip, startTurn, undo } from './game/game.ts';
import { shuffle } from './game/random.ts';
import { countEligible, langsOf, remember, selectWords, type Filter } from './game/select.ts';
import {
  DEFAULT_PREFS, MIN_COUNT, loadEntered, loadHistory, loadMyWords, loadPrefs, loadSettings, resetPreferences, saveEntered, saveHistory,
  saveMyWords, savePrefs, saveSettings,
} from './game/storage.ts';
import { wordKey } from './game/text.ts';
import type { Card, Lang, Preferences, Settings } from './game/types.ts';
import { Entry } from './screens/Entry.tsx';
import { Home, PickLanguage } from './screens/Home.tsx';
import { MyWords } from './screens/MyWords.tsx';
import { Play } from './screens/Play.tsx';
import { Rules } from './screens/Rules.tsx';
import { Scores } from './screens/Scores.tsx';
import { SettingsScreen } from './screens/Settings.tsx';
import { Setup } from './screens/Setup.tsx';

type Screen = 'home' | 'setup' | 'entry' | 'game' | 'rules' | 'settings' | 'words';

export default function App() {
  const [saved, setSaved] = useState(loadPrefs);
  const prefs = saved ?? DEFAULT_PREFS;
  const [settings, setSettings] = useState<Settings>(() => loadSettings(prefs.lang));
  const [screen, setScreen] = useState<Screen>('home');
  const [dialog, setDialog] = useState<DialogData | null>(null);
  const [editing, setEditing] = useState(false); // the score panel
  const [entered, setEnteredState] = useState(loadEntered);
  const [myWords, setMyWordsState] = useState(loadMyWords);
  const [useMine, setUseMine] = useState(true);
  const { game, set: setGame, act } = useGame();
  const { bank, failed, retry } = useBank();
  const install = useInstall();
  const i18n = useMemo(() => makeI18n(prefs.lang), [prefs.lang]);
  const { t, fill } = i18n;

  const updatePrefs = (p: Partial<Preferences>) => {
    const next = { ...prefs, ...p }; setSaved(next); savePrefs(next);
    if (p.skipLimit != null) act((g) => ({ ...g, skipLimit: p.skipLimit! })); // also for the unfinished game
  };
  const updateSettings = (s: Settings) => { setSettings(s); saveSettings(s); };
  const setEntered = (l: Card[]) => { setEnteredState(l); saveEntered(l); };
  const setMyWords = (l: Card[]) => { setMyWordsState(l); saveMyWords(l); };

  useEffect(() => { setFeedback({ sound: prefs.sound, vibration: prefs.vibration }); }, [prefs.sound, prefs.vibration]);
  useEffect(() => {
    const root = document.documentElement;
    root.lang = prefs.lang;
    root.dir = t.dir;
    root.dataset.theme = prefs.theme;
    document.title = t.title;
  }, [prefs.lang, prefs.theme, t]);

  // The colour of the phone's status bar follows the screen.
  useEffect(() => {
    const el = document.querySelector('.brand') ?? document.querySelector('.screen');
    if (el) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(el).backgroundColor);
  });

  useEffect(() => {
    setReloadGuard(() => screen === 'home');
    if (screen !== 'home') return undefined;
    const id = setTimeout(applyPendingUpdate, 400);
    return () => clearTimeout(id);
  }, [screen]);

  useWakeLock(screen === 'game' && !!game && game.phase !== 'result');

  const unfinished = !!game && game.phase !== 'result';
  const goHome = () => {
    act(pause);
    if (game?.phase === 'result') setGame(null);
    setScreen('home');
  };
  useBackButton(screen !== 'home', () => {
    if (dialog) setDialog(null);
    else if (editing) setEditing(false);
    else if (screen === 'game' && game?.phase === 'play' && !isPaused(game)) act(pause);
    else if (screen === 'entry') setScreen('setup');
    else if (screen === 'words') setScreen('settings');
    else goHome();
  });

  // ----- starting a game -----
  const cleanFilter = (s: Settings): Filter => ({
    wordLang: s.wordLang, difficulty: s.difficulty,
    // Persian culture has no English words: ignore categories that do not exist in the chosen language.
    categories: bank ? s.categories.filter((id) => bank.some((w) => w.category === id && langsOf(s.wordLang).includes(w.language))) : [],
  });

  const launch = (s: Settings, own: Card[], total: number) => {
    const history = loadHistory();
    const picked = total > own.length ? selectWords({ bank: bank!, ...cleanFilter(s), count: total - own.length, history, existing: own }) : [];
    const words = [...own, ...picked];
    saveHistory(remember(history, picked, bank!));
    const teams = s.teams.map((x, i) => ({ ...x, name: x.name.trim() || t.defaultTeams[i] }));
    setGame(newGame(s, teams, words, prefs.skipLimit));
    if (s.source !== 'auto') setEntered([]);
    setScreen('game');
  };

  /** Asks before an unfinished game is replaced. */
  const confirmLaunch = (s: Settings, own: Card[], total: number) => {
    if (!unfinished) { launch(s, own, total); return; }
    setDialog({
      title: t.replaceTitle, text: t.replaceText,
      actions: [{ id: 'yes', label: t.replaceYes, kind: 'main', run: () => launch(s, own, total) }, { id: 'no', label: t.cancel }],
    });
  };

  /** Starts with `own` words plus words from the bank; offers a way out when the bank has too few. */
  const fillFromBank = (s: Settings, own: Card[]) => {
    // What the bank can really add, without repeating or translating the players' words.
    const need = s.count - own.length;
    const can = countEligible(bank!, cleanFilter(s)) >= need + own.length
      ? need : selectWords({ bank: bank!, ...cleanFilter(s), count: need, history: loadHistory(), existing: own }).length;
    if (can >= need) { confirmLaunch(s, own, s.count); return; }
    const n = own.length + can;
    const widest = { ...s, categories: [], difficulty: 'mixed' as const };
    setDialog({
      title: t.shortTitle, text: fill(t.shortText, { n, count: s.count }),
      actions: [
        ...(s.categories.length || s.difficulty !== 'mixed'
          ? [{ id: 'use-all', label: t.useAll, kind: 'main', run: () => { updateSettings(widest); fillFromBank(widest, own); } }] : []),
        ...(n >= MIN_COUNT ? [{ id: 'fewer', label: fill(t.playWith, { n }), run: () => confirmLaunch(s, own, n) }] : []),
        { id: 'no', label: t.cancel },
      ],
    });
  };

  const start = () => { if (settings.source === 'auto') fillFromBank(settings, []); else setScreen('entry'); };

  const target = settings.source === 'mixed' ? Math.ceil(settings.count / 2) : settings.count;
  const mine = myWords.filter((w) => langsOf(settings.wordLang).includes(w.language) && !entered.some((e) => wordKey(e.word) === wordKey(w.word)));

  const finishEntry = () => {
    const own = [...entered, ...(useMine ? shuffle(mine).slice(0, Math.max(0, target - entered.length)) : [])];
    if (own.length >= target) {
      if (settings.source === 'mixed') fillFromBank(settings, own);
      else confirmLaunch(settings, own, own.length);
      return;
    }
    setDialog({
      title: t.fillTitle, text: fill(t.fillText, { n: own.length, rest: settings.count - own.length }),
      actions: [
        { id: 'fill', label: t.fillYes, kind: 'main', run: () => fillFromBank(settings, own) },
        ...(settings.source === 'custom' && own.length >= MIN_COUNT
          ? [{ id: 'fewer', label: fill(t.playWith, { n: own.length }), run: () => confirmLaunch(settings, own, own.length) }] : []),
        { id: 'no', label: t.keepAdding },
      ],
    });
  };

  // ----- screens -----
  let view;
  if (!saved) {
    view = <PickLanguage onPick={(lang: Lang) => { updatePrefs({ lang }); setSettings(loadSettings(lang)); }} />;
  } else if (screen === 'setup') {
    view = <Setup settings={settings} update={updateSettings} bank={bank} failed={failed} retry={retry} onBack={goHome} onStart={() => { unlockAudio(); start(); }} />;
  } else if (screen === 'entry') {
    view = (
      <Entry entered={entered} setEntered={setEntered} target={target} mine={mine.length} useMine={useMine} setUseMine={setUseMine}
        onBack={() => setScreen('setup')} onDone={() => { unlockAudio(); finishEntry(); }} />
    );
  } else if (screen === 'rules') view = <Rules onBack={goHome} />;
  else if (screen === 'words') view = <MyWords words={myWords} setWords={setMyWords} onBack={() => setScreen('settings')} ask={setDialog} />;
  else if (screen === 'settings') {
    view = (
      <SettingsScreen prefs={prefs} update={updatePrefs} onBack={goHome} onMyWords={() => setScreen('words')} ask={setDialog}
        onReset={() => { resetPreferences(); setSaved(null); setSettings(loadSettings(prefs.lang)); setScreen('home'); }} />
    );
  } else if (screen === 'game' && game) {
    view = (
      <Play game={game} onHome={goHome}
        onStart={() => { unlockAudio(); act(startTurn); }}
        onCorrect={() => act(correct)} onSkip={() => act(skip)} onUndo={() => act(undo)}
        onPause={() => act(pause)} onResume={() => { unlockAudio(); act(resume); }}
        onNextTurn={() => act(nextTurn)} onNextRound={() => act((g) => nextRound(g))}
        onScores={() => setEditing(true)}
        onAgain={() => { unlockAudio(); if (bank) start(); else { setGame(null); setScreen('setup'); } }} onNew={() => { setGame(null); setScreen('setup'); }} />
    );
  } else {
    view = (
      <Home canContinue={unfinished} onNew={() => setScreen('setup')} onContinue={() => { unlockAudio(); setScreen('game'); }}
        onRules={() => setScreen('rules')} onSettings={() => setScreen('settings')} install={install} />
    );
  }

  const key = screen === 'game' && game ? `${game.phase}-${game.round}-${game.pos}-${isPaused(game)}` : `${screen}-${!!saved}`;
  return (
    <I18nContext.Provider value={i18n}>
      <div className="app" lang={prefs.lang} dir={t.dir}>
        <div className="view" key={key} inert={!!dialog || editing}>{view}</div>
        {editing && game && <Scores game={game} onAdjust={(round, team, delta) => act((g) => adjust(g, round, team, delta))} onClose={() => setEditing(false)} />}
        {dialog && <Dialog data={dialog} key={dialog.title} onClose={() => setDialog(null)} />}
      </div>
    </I18nContext.Provider>
  );
}
