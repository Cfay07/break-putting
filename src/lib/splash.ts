type SplashWindow = Window & { __splashReady?: Promise<unknown> };

/** Lifts the loading screen from index.html once the app has drawn and the logo has finished. */
export function hideSplash(): void {
  const el = document.getElementById('splash');
  if (!el) return;
  const ready = (window as SplashWindow).__splashReady ?? Promise.resolve();
  void ready.then(() => {
    el.classList.add('out');
    window.setTimeout(() => el.remove(), 320);
  });
}
