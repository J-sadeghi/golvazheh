// Offline support for the website (not needed inside the Android/iOS app).
import { isNativeApp } from './platform.ts';

let pending = false;
let mayReload = () => false;

/** The app tells us when reloading is safe: only on the home screen. */
export const setReloadGuard = (fn: () => boolean) => { mayReload = fn; };
export function applyPendingUpdate() {
  if (pending) { pending = false; window.location.reload(); }
}

export function registerSW() {
  if (import.meta.env.MODE !== 'production' || isNativeApp() || !('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; } // first install: nothing to refresh
    if (mayReload()) window.location.reload();
    else pending = true;
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).then((reg) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  });
}
