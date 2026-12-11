import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Boundary } from './components/Boundary';
import App from './App';
import { AppProvider } from './lib/store';
import { listenForInstall } from './lib/install';
import { reloadWhenHidden } from './lib/swReload';
import { followTheme } from './lib/theme';
import { hideSplash } from './lib/splash';
import './fonts';
import './styles.css';

listenForInstall();
followTheme();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Installed to a home screen the app resumes instead of navigating, so the page request the
    // worker answers from the network never fires again and a phone can sit on an old build for
    // weeks while a browser tab updates on reload. Ask for a new worker every time it comes back
    // to the foreground, and reload once one takes over and the app is out of sight.
    const hadController = !!navigator.serviceWorker.controller;
    const newBuild = reloadWhenHidden(document, () => window.location.reload());

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // A first install also fires this, and reloading then would be a pointless flash.
      if (hadController) newBuild();
    });

    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        const check = () => {
          if (document.visibilityState === 'visible') void reg.update();
        };
        document.addEventListener('visibilitychange', check);
        window.addEventListener('focus', check);
      })
      .catch(() => {
        // offline support is a bonus, never a blocker
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Inside the provider, so a crash in a screen still leaves the saved state intact and the
        rest of the app reachable. */}
    <AppProvider>
      <Boundary>
        <App />
      </Boundary>
    </AppProvider>
  </StrictMode>,
);
requestAnimationFrame(hideSplash);
