/** A round with no three-putt: three dots and an open cup, the record mark for it. */
export function NoThreeMark() {
  return (
    <svg className="row-mark" width="22" height="18" viewBox="0 0 28 24" role="img" aria-label="No three-putts">
      <circle cx="4" cy="12" r="2.4" fill="currentColor" />
      <circle cx="11" cy="12" r="2.4" fill="currentColor" />
      <circle cx="18" cy="12" r="2.4" fill="currentColor" />
      <circle cx="25" cy="12" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
