type Doc = Pick<Document, 'visibilityState' | 'addEventListener'>;

/**
 * A new build takes over a few seconds after the app opens, which is right when you are tapping
 * into a round, and reloading then wiped the page out from under the tap. The page already
 * running keeps working on the build it loaded, so the reload waits until the app is out of
 * sight: switched away from, or the phone locked. The next look at it is the new build.
 */
export function reloadWhenHidden(doc: Doc, reload: () => void): () => void {
  let pending = false;
  let done = false;
  const fire = () => {
    if (done) return;
    done = true;
    reload();
  };
  doc.addEventListener('visibilitychange', () => {
    if (pending && doc.visibilityState === 'hidden') fire();
  });
  return () => {
    pending = true;
    if (doc.visibilityState === 'hidden') fire();
  };
}
