import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';

interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  0: SpeechAlternative;
}
interface SpeechEvent {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
}
interface SpeechInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechCtor = new () => SpeechInstance;

function speechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Your own yardage-book note for one green, typed or dictated by voice. Saved by course + green
 * so a scouting note written before the round shows up on that hole in casual and tournament play.
 */
export function GreenNoteBox({ noteKey, autoFocus }: { noteKey?: string | null; autoFocus?: boolean }) {
  const { state, dispatch } = useApp();
  const saved = noteKey ? (state.greenNotes?.[noteKey] ?? '') : '';
  const [text, setText] = useState(saved);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechInstance | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  useEffect(() => {
    setText(saved);
  }, [noteKey, saved]);

  useEffect(() => {
    return () => {
      recRef.current?.stop();
      recRef.current = null;
    };
  }, [noteKey]);

  if (!noteKey) return null;

  const canSpeak = !!speechCtor();

  const save = (next: string) => {
    setText(next);
    dispatch({ t: 'setGreenNote', key: noteKey, text: next });
  };

  const toggleSpeak = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = speechCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const chunks: string[] = [];
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i]?.[0]?.transcript?.trim();
          if (t) chunks.push(t);
        }
        if (!chunks.length) return;
        const cur = textRef.current.trim();
        const spoken = chunks.join(' ');
        save(cur ? `${cur} ${spoken}` : spoken);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="gn-box">
      <div className="gn-head">
        <span>Your green note</span>
        <div className="gn-btns">
          {text.trim().length > 0 && (
            <button type="button" className="gn-clear" onClick={() => save('')}>
              Clear
            </button>
          )}
          {canSpeak && (
            <button
              type="button"
              className={listening ? 'gn-mic on' : 'gn-mic'}
              aria-pressed={listening}
              onClick={toggleSpeak}
            >
              <svg width="12" height="14" viewBox="0 0 14 16" aria-hidden="true">
                <rect x="4.5" y="1" width="5" height="8.5" rx="2.5" fill="currentColor" />
                <path
                  d="M2 7.5a5 5 0 0 0 10 0M7 12.5V15M4.5 15h5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
              {listening ? 'Listening…' : 'Speak'}
            </button>
          )}
        </div>
      </div>
      <textarea
        className="gn-input"
        rows={2}
        autoFocus={autoFocus}
        value={text}
        onChange={(e) => save(e.target.value)}
        placeholder="False front, breaks toward the water past the ridge…"
      />
    </div>
  );
}
