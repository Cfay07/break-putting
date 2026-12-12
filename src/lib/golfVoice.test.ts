import { describe, expect, it } from 'vitest';
import { appendGolfSpeech, cleanGolfSpeechChunk, pickBestGolfTranscript } from './golfVoice';

describe('golfVoice smart dictation cleanup', () => {
  it('fixes golf green-reading homophones and compounds', () => {
    expect(cleanGolfSpeechChunk('um falls front stay below the whole')).toBe('False front, stay below the hole');
    expect(cleanGolfSpeechChunk('back laugh tear brakes left two right toward the water')).toBe(
      'Back-left tier breaks left-to-right toward the water',
    );
    expect(cleanGolfSpeechChunk('down hill put to a tucked back right pen')).toBe(
      'Downhill putt to a tucked back-right pin',
    );
    expect(cleanGolfSpeechChunk('deep swell off the french near the hog back')).toBe(
      'Deep swale off the fringe near the hogback',
    );
  });

  it('joins multiple spoken takes into clean punctuated sentences', () => {
    const first = appendGolfSpeech('', 'falls front stay below the whole');
    const second = appendGolfSpeech(first, 'top tear doesn\'t brake as much as it looks');
    expect(second).toBe("False front, stay below the hole. Top tier doesn't break as much as it looks");
  });

  it('picks the golf-accurate SpeechRecognition alternative over a generic homophone', () => {
    const chosen = pickBestGolfTranscript([
      { transcript: 'balls front brakes to the water', confidence: 0.86 },
      { transcript: 'false front breaks to the water', confidence: 0.81 },
    ]);
    expect(chosen).toBe('false front breaks to the water');
  });
});
