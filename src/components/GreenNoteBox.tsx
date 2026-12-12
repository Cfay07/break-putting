import { useEffect, useRef, useState } from 'react';
import { appendGolfSpeech, cleanGolfSpeechChunk, pickBestGolfTranscript } from '../lib/golfVoice';
import { useApp } from '../lib/store';

interface SpeechAlternative {
  transcript: string;
  confidence?: number;
}
interface SpeechResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlternative;
}
interface SpeechEvent {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
}
interface SpeechInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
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
 * Your own yardage-book note for one green, typed or dictated by voice. Uses 5-alternative golf
 * scoring and homophone cleanup ("false front", "tiers", "breaks", "pin", "hole") on both the
 * Speak mic and keyboard voice typing.
 */
export function GreenNoteBox({ noteKey, autoFocus }: { noteKey?: string | null; autoFocus?: boolean }) {
  const { state, dispatch } = useApp();
  const saved = noteKey ? (state.greenNotes?.[noteKey] ?? '') : '';
  const [text, setText] = useState(saved);
  const [interim, setInterim] = useState('');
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
      setInterim('');
      setListening(false);
      return;
    }
    const Ctor = speechCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      rec.onresult = (e) => {
        const finals: string[] = [];
        const live: string[] = [];
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (!res || !res.length) continue;
          const alts: SpeechAlternative[] = [];
          for (let k = 0; k < res.length; k++) {
            if (res[k]?.transcript) alts.push(res[k]);
          }
          const picked = pickBestGolfTranscript(alts).trim();
          if (!picked) continue;
          if (res.isFinal) finals.push(picked);
          else live.push(picked);
        }
        setInterim(live.length ? cleanGolfSpeechChunk(live.join(' ')) : '');
        if (finals.length) {
          const merged = appendGolfSpeech(textRef.current, finals.join(' '));
          textRef.current = merged;
          save(merged);
        }
      };
      rec.onerror = () => {
        setInterim('');
        setListening(false);
      };
      rec.onend = () => {
        setInterim('');
        setListening(false);
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setInterim('');
      setListening(false);
    }
  };

  const tidyOnBlur = () => {
    if (!text.trim()) return;
    const cleaned = text
      .split('\n')
      .map((line) => cleanGolfSpeechChunk(line))
      .filter(Boolean)
      .join('\n');
    if (cleaned !== text) save(cleaned);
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
              {listening ? 'Stop' : 'Speak'}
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
        onBlur={tidyOnBlur}
        placeholder="False front, breaks toward the water past the ridge…"
      />
      {listening && (
        <p className="gn-live" aria-live="polite">
          <i>●</i> {interim || 'Listening — talk like normal, golf terms auto-fix…'}
        </p>
      )}
    </div>
  );
}
