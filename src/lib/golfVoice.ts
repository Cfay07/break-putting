/**
 * Cleans up speech-to-text transcripts dictated on a putting green. Web Speech routinely hears
 * "falls front" for "false front", "brakes" for "breaks", "tears" for "tiers", "whole" for "hole",
 * "pen" for "pin", and "left two right" for "left-to-right". Runs locally with zero network delay.
 */

const GOLF_VOCAB =
  /\b(false front|false back|false edge|breaks?|breaking|breaker|putts?|putting|tiers?|two-tier|three-tier|shelf|ridge|spine|swale|bowl|knob|hogback|saddle|apron|fringe|collar|cup|cups|hole|pin|pin-high|uphill|downhill|sidehill|high side|low side|grain|stimp|firm|soft|fast|slow|dead|flat|steep|subtle|bunker|water|front|back|left|right)\b/gi;

/** Score candidate SpeechRecognition alternatives so golf terms beat homophone mishears. */
export function pickBestGolfTranscript(candidates: { transcript: string; confidence?: number }[]): string {
  if (!candidates.length) return '';
  let best = candidates[0].transcript;
  let bestScore = -Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const raw = candidates[i].transcript ?? '';
    if (!raw.trim()) continue;
    const hits = raw.match(GOLF_VOCAB)?.length ?? 0;
    const conf = candidates[i].confidence || Math.max(0.5, 0.9 - i * 0.08);
    // Each real golf term is worth ~0.18 confidence points, enough to beat a homophone top guess.
    const score = conf + hits * 0.18 - i * 0.02;
    if (score > bestScore) {
      bestScore = score;
      best = raw;
    }
  }
  return best;
}

const REPLACEMENTS: readonly [RegExp, string][] = [
  // Filler hesitations at boundaries
  [/\b(?:uh+|um+|erm+)\b[,.]?\s*/gi, ' '],

  // Spoken punctuation when browser leaves words literal
  [/\s+\b(?:period|full stop)\b\s*/gi, '. '],
  [/\s+\bcomma\b\s*/gi, ', '],
  [/\s+\b(?:new line|next line)\b\s*/gi, '\n'],

  // Directional mistakes & compounds
  [/\b(back|front|top|bottom|upper|lower|middle)\s+laugh(?:ed|s)?\b/gi, '$1-left'],
  [/\bleft\s+(?:to|two|2|too|a|the)\s+right\b/gi, 'left-to-right'],
  [/\bright\s+(?:to|two|2|too|a|the)\s+left\b/gi, 'right-to-left'],
  [/\bfront\s+(?:to|two|2|too)\s+back\b/gi, 'front-to-back'],
  [/\bback\s+(?:to|two|2|too)\s+front\b/gi, 'back-to-front'],
  [/\bup\s+hill\b/gi, 'uphill'],
  [/\bdown\s+hill\b/gi, 'downhill'],
  [/\bside\s+hill\b/gi, 'sidehill'],

  // False front / back / edge
  [/\b(?:falls?|faults?|balls?|foul)\s+(front|back|edge|side)\b/gi, 'false $1'],

  // Tiers ("tears")
  [/\b(two|2|three|3)[-\s]+tears?\b/gi, '$1-tier'],
  [/\b(top|bottom|upper|lower|front|back|middle|second|2nd|third|3rd|left|right|high|low)\s+tears?\b/gi, '$1 tier'],
  [/\btears?\s+(up|down|off|into)\b/gi, 'tiers $1'],

  // Break / breaks / breaker ("brake / brakes / braker")
  [/\bdouble[-\s]+brakers?\b/gi, 'double breaker'],
  [
    /\bbrakes\b(?=\s+(?:left|right|hard|soft|more|less|late|early|toward|towards|to|away|into|off|past|at|by|around|down|in|out))/gi,
    'breaks',
  ],
  [
    /\bbrake\b(?=\s+(?:left|right|hard|soft|more|less|late|early|toward|towards|to|away|into|off|past|at|by|around|down|in|out))/gi,
    'break',
  ],
  [/\b(no|more|less|big|heavy|subtle|little|zero|much|extra|hidden|phantom|late|early|feet of|inches of|cup of|cups of)\s+brake\b/gi, '$1 break'],
  [/\b(it|putt|green|slope|ridge|shelf|tier)\s+brakes\b/gi, '$1 breaks'],
  [/\bdoesn't\s+brake\b/gi, "doesn't break"],
  [/\bdon't\s+brake\b/gi, "don't break"],
  [/\bwon't\s+brake\b/gi, "won't break"],

  // Hole ("whole")
  [/\b(the|this|that|past|below|above|around|near|by|at|into|to|from|short of|high of|low of)\s+whole\b/gi, '$1 hole'],
  [/\bwhole\s+(high|location|cut)\b/gi, 'hole $1'],

  // Pin ("pen")
  [
    /\b(front|back|left|right|middle|center|centre|tucked|sunday|back-left|back-right|front-left|front-right|the|this|that|at|past|below|above|near|toward|towards)\s+pen\b/gi,
    '$1 pin',
  ],
  [/\bpen[-\s]+high\b/gi, 'pin-high'],

  // Cup / cups ("cap / caps")
  [/\b(\d+|one|two|three|four|half a)\s+caps?\s+(out|outside|inside|left|right|high|low)\b/gi, '$1 cups $2'],
  [/\b1\s+cups\b/gi, '1 cup'],
  [/\bone\s+cups\b/gi, 'one cup'],
  [/\b(left|right|high|low|inside|outside|front|back)\s+edge\s+of\s+the\s+cap\b/gi, '$1 edge of the cup'],

  // Putt / putts ("put / puts")
  [/\b(one|1|two|2|three|3)[-\s]+puts?\b/gi, '$1-putt'],
  [
    /\b(uphill|downhill|sidehill|fast|slow|quick|slick|breaking|straight|lag|comeback|birdie|par|short|long|this|that|first|second|next)\s+put\b/gi,
    '$1 putt',
  ],
  [
    /\b(uphill|downhill|sidehill|fast|slow|quick|slick|breaking|straight|lag|comeback|birdie|par|short|long)\s+puts\b/gi,
    '$1 putts',
  ],
  [/\bput\s+(from|breaks?|rolls?|is|looks?)\b/gi, 'putt $1'],
  [/\bputs\s+(from|breaks?|rolls?|are|look)\b/gi, 'putts $1'],

  // Fringe / apron / swale / hogback / stimp / lip-out
  [/\b(from|off|near|on|around|by|into)\s+the\s+french\b/gi, '$1 the fringe'],
  [/\b(?:a\s+print|hey\s+prin)\b/gi, 'apron'],
  [/\b(deep|big|front|back|left|right|middle|center|through\s+the|in\s+the)\s+swell\b/gi, '$1 swale'],
  [/\bhog'?s?\s+back\b/gi, 'hogback'],
  [/\blips?\s+out\b/gi, 'lip-out'],
  [/\b(?:stemp|stamp)\s+(\d+)/gi, 'stimp $1'],
  [/\bon\s+the\s+(?:stemp|stamp)\b/gi, 'on the stimp'],

  // Hyphenate quadrant modifiers before green features ("back left shelf" -> "back-left shelf")
  [
    /\b(back|front)\s+(left|right)(?=\s+(?:pin|tier|shelf|corner|bunker|edge|side|section|bowl|knob|ridge|pocket|tongue|apron|fringe))\b/gi,
    '$1-$2',
  ],

  // Add natural comma after leading "false front / false back" before an imperative ("false front stay below" -> "false front, stay below")
  [/\b(false\s+(?:front|back|edge))\s+(stay|keep|leave|don't|do not|aim|play|watch|dies?|rolls?|falls?)\b/gi, '$1, $2'],

  // Remove accidental duplicate consecutive words ("the the", "breaks breaks")
  [/\b([a-z]+)\s+\1\b/gi, '$1'],
];

/** Clean a single spoken phrase without forcing a trailing period while the user may still edit. */
export function cleanGolfSpeechChunk(raw: string): string {
  let out = raw.trim();
  if (!out) return '';
  for (const [pattern, replacement] of REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  out = out
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([,.;!?])([A-Za-z])/g, '$1 $2')
    .replace(/\n\s+/g, '\n')
    .trim();

  // Capitalize start of text and start of every sentence / line
  out = out.replace(/(^|[.!?]\s+|\n)([a-z])/g, (_, pre: string, ch: string) => `${pre}${ch.toUpperCase()}`);
  return out;
}

/** Merge a newly dictated chunk onto an existing note with smart sentence punctuation. */
export function appendGolfSpeech(existing: string, spokenRaw: string): string {
  const chunk = cleanGolfSpeechChunk(spokenRaw);
  const cur = existing
    .split('\n')
    .map((line) => cleanGolfSpeechChunk(line))
    .filter(Boolean)
    .join('\n');
  if (!chunk) return cur;
  if (!cur) return chunk;
  const needsDot = !/[.!?,;:\n-]$/.test(cur);
  const sep = cur.endsWith('\n') ? '' : needsDot ? '. ' : ' ';
  const nextChunk = needsDot || cur.endsWith('\n') || /[.!?]$/.test(cur) ? chunk : chunk[0].toLowerCase() + chunk.slice(1);
  return `${cur}${sep}${nextChunk}`;
}
