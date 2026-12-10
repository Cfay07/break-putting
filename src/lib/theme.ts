export type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'break.theme';
const LIGHT_TRACK_KEY = 'break.lightTrack';
const query = () => window.matchMedia('(prefers-color-scheme: dark)');

let logging = false;
/** The New Round sheet is the first screen used on the course, so it reads in sun too. */
let starting = false;

export function themeChoice(): ThemeChoice {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function lightWhileLogging(): boolean {
  return localStorage.getItem(LIGHT_TRACK_KEY) !== '0';
}

function apply(choice: ThemeChoice) {
  const forceLight = (logging || starting) && lightWhileLogging();
  const dark = !forceLight && (choice === 'dark' || (choice === 'system' && query().matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function setThemeChoice(choice: ThemeChoice) {
  if (choice === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  apply(choice);
}

export function setLightWhileLogging(on: boolean) {
  if (on) localStorage.removeItem(LIGHT_TRACK_KEY);
  else localStorage.setItem(LIGHT_TRACK_KEY, '0');
  apply(themeChoice());
}

export function setLoggingTheme(on: boolean) {
  if (logging === on) return;
  logging = on;
  apply(themeChoice());
}

export function setStartingTheme(on: boolean) {
  if (starting === on) return;
  starting = on;
  apply(themeChoice());
}

export function followTheme() {
  apply(themeChoice());
  query().addEventListener('change', () => apply(themeChoice()));
}
