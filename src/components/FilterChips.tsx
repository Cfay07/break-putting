import { dateRangeText, type RoundFilter } from '../lib/roundFilter';
import { brandPill, type Putter } from '../lib/types';

const GREEN_WORD = { slow: 'Slow', medium: 'Medium', fast: 'Fast', glass: 'Glass' } as const;

interface Chip {
  key: string;
  label: string;
  clear: Partial<RoundFilter>;
  pill?: { bg: string; ink: string } | null;
}

/** The Filter button, then one chip per thing it narrows by. Tapping a chip's x takes that one off. */
export function FilterChips({
  filter: f,
  putters,
  rounds,
  onOpen,
  onChange,
}: {
  filter: RoundFilter;
  putters: Putter[];
  rounds: number;
  onOpen: () => void;
  onChange: (f: RoundFilter) => void;
}) {
  const putter = f.putterId ? putters.find((p) => p.id === f.putterId) : undefined;
  const dates = dateRangeText(f);
  const maybe: (Chip | false | undefined | null | '' | 0)[] = [
    f.putterId && {
      key: 'putter',
      label: putter?.name ?? 'One putter',
      clear: { putterId: undefined },
      pill: putter ? brandPill(putter.name) : null,
    },
    f.last && { key: 'last', label: `Last ${f.last}`, clear: { last: undefined } },
    !f.last && dates && { key: 'dates', label: dates, clear: { from: undefined, to: undefined } },
    f.kind !== 'all' && {
      key: 'kind',
      label: f.kind === 'competitive' ? 'Competitive' : 'Casual',
      clear: { kind: 'all' as const },
    },
    f.greens && { key: 'greens', label: `${GREEN_WORD[f.greens]} greens`, clear: { greens: undefined } },
    f.course && { key: 'course', label: f.course.label, clear: { course: undefined } },
  ];
  const chips = maybe.filter((c): c is Chip => !!c);

  return (
    <div className="fchips">
      <button type="button" className="fchip fchip-open" onClick={onOpen}>
        <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true">
          <path d="M1 1.5h14M4 6h8M6.5 10.5h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Filter
      </button>
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          className="fchip"
          style={c.pill ? { background: c.pill.bg, borderColor: c.pill.bg, color: c.pill.ink } : undefined}
          aria-label={`Remove ${c.label}`}
          onClick={() => onChange({ ...f, ...c.clear })}
        >
          {c.label}
          <span aria-hidden="true">×</span>
        </button>
      ))}
      <span className="fchips-n">
        {rounds} {rounds === 1 ? 'round' : 'rounds'}
      </span>
    </div>
  );
}
