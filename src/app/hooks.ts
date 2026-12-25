import { useEffect, useRef, useState } from 'react';
import { correct, pause, skip, tick, timeLeft, type Game } from '../game/game.ts';
import { dismissInstall, isInstallDismissed, loadGame, saveGame, touch } from '../game/storage.ts';
import type { WordEntry } from '../game/types.ts';
import { play } from './feedback.ts';
import { isNativeApp } from './platform.ts';

/** Sounds that belong to a change of the game. */
function announce(a: Game | null, b: Game | null) {
  if (!a || !b || a === b) return;
  if (a.phase !== b.phase) {
    if (a.phase === 'ready' && b.phase === 'play') play('start');
    if (a.phase === 'play' && b.phase === 'turnEnd') play('turnEnd');
    if (a.phase === 'play' && b.phase === 'roundEnd') play('roundEnd');
    if (a.phase === 'play' && b.phase === 'result') play('victory');
  } else if (b.phase === 'play') {
    if (b.turn.score > a.turn.score) play('correct');
    else if (b.turn.skips > a.turn.skips) play('skip');
  }
}

/** The running game. Every change is saved to the device before it is shown. */
export function useGame() {
  const [game, setGame] = useState<Game | null>(loadGame);
  const ref = useRef(game);
  const api = useRef({
    set(next: Game | null) {
      if (next === ref.current) return;
      announce(ref.current, next);
      ref.current = next;
      saveGame(next);
      setGame(next);
    },
    act(move: (g: Game, now: number) => Game) {
      if (ref.current) api.current.set(move(ref.current, Date.now()));
    },
  });

  // Clock: ends the turn on time and gives the warning sounds.
  const running = game?.phase === 'play' && game.turn.endAt != null;
  useEffect(() => {
    if (!running) return undefined;
    let last = Math.ceil(timeLeft(ref.current!, Date.now()) / 1000);
    let seen = 0;
    const id = setInterval(() => {
      const g = ref.current;
      if (!g || g.turn.endAt == null) return;
      const now = Date.now();
      const s = Math.ceil(timeLeft(g, now) / 1000);
      if (s !== last && s > 0) {
        if (s === 10) play('warn');
        else if (s <= 5) play('tick');
        last = s;
      }
      if (now - seen > 1000) { seen = now; touch(); }
      api.current.act(tick);
    }, 80);
    return () => clearInterval(id);
  }, [running]);

  // Phone locked or another app opened: stop the clock and hide the word.
  useEffect(() => {
    const stop = () => { if (document.visibilityState === 'hidden') api.current.act(pause); };
    const leave = () => api.current.act(pause);
    document.addEventListener('visibilitychange', stop);
    window.addEventListener('pagehide', leave);
    return () => { document.removeEventListener('visibilitychange', stop); window.removeEventListener('pagehide', leave); };
  }, []);

  return { game, ...api.current };
}
export const MOVES = { correct, skip };

/** Current time, refreshed while active. */
export function useNow(active: boolean, ms = 100): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return undefined;
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [active, ms]);
  return now;
}

/** The word bank is loaded after the first screen is visible. */
export function useBank() {
  const [bank, setBank] = useState<WordEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useRef(() => {
    setFailed(false);
    Promise.all([import('../data/words.fa.json'), import('../data/words.en.json')])
      .then(([fa, en]) => setBank([...fa.default, ...en.default] as WordEntry[]))
      .catch(() => setFailed(true));
  });
  useEffect(() => { load.current(); }, []);
  return { bank, failed, retry: load.current };
}

/** Keep the screen on during a game (silently does nothing if unsupported). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return undefined;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (done) void lock.release();
      } catch { /* battery saver */ }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void request(); };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => {});
    };
  }, [active]);
}

/** The phone's Back button runs `onBack` instead of closing the app, except on the home screen. */
export function useBackButton(active: boolean, onBack: () => void) {
  const cb = useRef(onBack);
  cb.current = onBack;
  const isActive = useRef(active);
  isActive.current = active;
  const own = useRef(false); // we removed the extra history entry ourselves
  const guard = () => { try { window.history.pushState({ golvazheh: true }, ''); } catch { /* sandboxed page */ } };

  useEffect(() => {
    const onPop = () => {
      if (own.current) { own.current = false; if (isActive.current) guard(); return; }
      if (!isActive.current || window.history.state?.golvazheh) return;
      guard();
      cb.current();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    const guarded = !!window.history.state?.golvazheh;
    if (active && !guarded) guard();
    if (!active && guarded && !own.current) { own.current = true; window.history.back(); }
  }, [active]);
}

export type InstallKind = 'ios' | 'menu' | 'prompt' | null;
/** Which install hint fits this phone. */
export function useInstall() {
  const [kind, setKind] = useState<InstallKind>(null);
  const prompt = useRef<any>(null);
  useEffect(() => {
    if (isNativeApp() || window.top !== window.self || isInstallDismissed()) return undefined;
    if (window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone) return undefined;
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (iOS) setKind('ios');
    else if (/Android/i.test(navigator.userAgent)) setKind('menu');
    const onPrompt = (e: Event) => { e.preventDefault(); prompt.current = e; setKind('prompt'); };
    const onInstalled = () => setKind(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  const dismiss = () => { dismissInstall(); setKind(null); };
  const install = () => { prompt.current?.prompt(); dismiss(); };
  return { kind, dismiss, install };
}
