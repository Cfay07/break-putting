const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function Keypad({
  value,
  onChange,
  onTapIn,
  max = 3,
}: {
  value: string;
  onChange: (next: string) => void;
  /** Logs a holed 1-footer in one press. */
  onTapIn?: () => void;
  max?: number;
}) {
  const press = (k: string) => {
    if (value.length >= max) return;
    if (k === '0' && value === '') return;
    onChange(value + k);
  };

  return (
    <div className="keypad">
      {KEYS.map((k) => (
        <button key={k} type="button" onClick={() => press(k)} aria-label={`digit ${k}`}>
          {k}
        </button>
      ))}
      {onTapIn ? (
        <button type="button" className="tapin-key" onClick={onTapIn} aria-label="Tap-in, 1 foot, holed">
          <svg width="22" height="20" viewBox="0 0 26 24" aria-hidden="true">
            <circle cx="15" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="15" cy="12" r="3.4" fill="currentColor" />
            <path d="M1.5 12 H5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <span>
            Tap-in
            <small>1 ft, holed</small>
          </span>
        </button>
      ) : (
        <button type="button" onClick={() => onChange('')} aria-label="clear distance">
          Clear
        </button>
      )}
      <button type="button" onClick={() => press('0')} aria-label="digit 0">
        0
      </button>
      <button type="button" onClick={() => onChange(value.slice(0, -1))} aria-label="delete last digit">
        <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true">
          <path d="M8 2h15a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 23 18H8L1.5 10z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 7l6 6M18 7l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
