// Short sounds made with the Web Audio API (no sound files) and vibration.
type Name = 'start' | 'correct' | 'skip' | 'warn' | 'tick' | 'turnEnd' | 'roundEnd' | 'victory';

let ctx: AudioContext | null = null;
let options = { sound: true, vibration: true };
export const setFeedback = (o: typeof options) => { options = o; };
export const canVibrate = (): boolean => typeof navigator !== 'undefined' && 'vibrate' in navigator && navigator.maxTouchPoints > 0;

/** Browsers only allow sound after a tap: call this from one. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx!.state !== 'running') void ctx!.resume();
  } catch { /* no sound */ }
}

// [start (s), frequency (Hz), length (s), volume]
const NOTES: Record<Name, [number, number, number, number][]> = {
  start: [[0, 523, 0.12, 0.2], [0.1, 784, 0.2, 0.22]],
  correct: [[0, 880, 0.09, 0.22], [0.07, 1319, 0.16, 0.22]],
  skip: [[0, 330, 0.1, 0.14]],
  warn: [[0, 660, 0.1, 0.2], [0.14, 660, 0.1, 0.2]],
  tick: [[0, 990, 0.06, 0.2]],
  turnEnd: [[0, 622, 0.2, 0.32], [0.2, 494, 0.2, 0.32], [0.4, 330, 0.55, 0.36]],
  roundEnd: [[0, 523, 0.16, 0.24], [0.14, 659, 0.16, 0.24], [0.28, 784, 0.16, 0.24], [0.42, 1047, 0.4, 0.26]],
  victory: [[0, 523, 0.14, 0.24], [0.13, 659, 0.14, 0.24], [0.26, 784, 0.14, 0.24], [0.39, 1047, 0.26, 0.26], [0.66, 784, 0.14, 0.22], [0.8, 1047, 0.6, 0.28], [0.8, 1319, 0.6, 0.18]],
};
const BUZZ: Partial<Record<Name, number | number[]>> = {
  correct: 25, skip: 15, turnEnd: [250, 100, 400], roundEnd: [80, 60, 80], victory: [80, 60, 80, 60, 200],
};

export function play(name: Name) {
  const buzz = BUZZ[name];
  if (options.vibration && buzz) try { navigator.vibrate?.(buzz); } catch { /* unsupported */ }
  if (!options.sound || !ctx) return;
  try {
    const t0 = ctx.currentTime + 0.01;
    for (const [at, freq, len, vol] of NOTES[name]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + len + 0.02);
    }
  } catch { /* no sound */ }
}
