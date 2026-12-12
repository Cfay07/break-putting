/** Chrome offers its own install prompt once, early, so it is caught at startup and kept for the button. */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());

export function listenForInstall() {
  const win = window as Window & { __installPrompt?: InstallPrompt };
  if (win.__installPrompt) {
    deferred = win.__installPrompt;
    win.__installPrompt = undefined;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    tell();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    tell();
  });
}

/** Chrome's prompt can arrive after the first paint, so screens that offer it listen for it. */
export function subscribeInstall(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function justInstalled(): boolean {
  return installed;
}

export function onHomeScreen(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function canPromptInstall(): boolean {
  return deferred !== null;
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  return outcome === 'accepted';
}

/**
 * A home screen app has no pull to refresh, so this is the way to get the newest build on demand.
 * Pages come from the network first, so asking the worker for an update and reloading is enough.
 * Rounds live in storage and are untouched.
 */
export async function refreshApp() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch {
    // offline: the reload below still shows the saved copy
  }
  window.location.reload();
}
