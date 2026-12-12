import { useEffect, useState } from 'react';
import { canPromptInstall, isIOS, justInstalled, onHomeScreen, promptInstall, subscribeInstall } from '../lib/install';
import { BreakMark } from './Brand';

const KEY = 'break.installNudge';
const QUIET_DAYS = 14;

function snoozed(): boolean {
  try {
    const at = Number(localStorage.getItem(KEY) ?? 0);
    return Date.now() - at < QUIET_DAYS * 864e5;
  } catch {
    return false;
  }
}

/**
 * On the Rounds page in a browser tab: one quiet row to install BREAK! in one tap wherever the
 * browser supports `beforeinstallprompt` (Chrome, Edge, Android). On iOS Safari—where Apple blocks
 * programmatic 1-tap install—it shows the Share step inline with no fake button; on desktop
 * browsers without a real install prompt (or when already installed), it stays out of the way.
 */
export function HomeScreenNudge() {
  const [, redraw] = useState(0);
  const [hidden, setHidden] = useState(() => onHomeScreen() || snoozed());
  useEffect(() => subscribeInstall(() => redraw((n) => n + 1)), []);
  if (hidden || justInstalled()) return null;

  const canPrompt = canPromptInstall();
  const ios = isIOS();
  if (!canPrompt && !ios) return null;

  const notNow = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // private mode: it just comes back next visit
    }
    setHidden(true);
  };

  return (
    <div className="hs-nudge">
      <div className="hs-row">
        <span className="hs-icon" aria-hidden="true">
          <BreakMark className="hs-mark" />
        </span>
        <span className="hs-what">
          <strong>Add to your home screen</strong>
          {canPrompt ? (
            <small>Opens full screen and works with no signal.</small>
          ) : (
            <small className="hs-ios-step">
              Tap Share
              <svg width="14" height="16" viewBox="0 0 16 18" aria-label="Share">
                <path d="M8 11V1.5M4.5 5 8 1.5 11.5 5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5 8H3.5A1.5 1.5 0 0 0 2 9.5v6A1.5 1.5 0 0 0 3.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 12.5 8H11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
              in Safari, then Add to Home Screen.
            </small>
          )}
        </span>
        {canPrompt && (
          <button type="button" className="hs-go" onClick={() => void promptInstall().then((ok) => ok && setHidden(true))}>
            Add
          </button>
        )}
        <button type="button" className="hs-x" aria-label="Not now" onClick={notNow}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
