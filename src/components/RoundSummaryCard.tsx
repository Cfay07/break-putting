import type { SummaryParts } from '../lib/roundSummary';

/**
 * The round's two facts as rows, number first: what the putting mistakes put on the card, and on
 * a rough day how much of the loss came on lip-outs that were on line at good speed.
 */
export function RoundSummaryCard({ parts }: { parts: SummaryParts }) {
  const { mistakes, lips } = parts;
  const share = lips ? Math.min(1, lips.cost / lips.lost) : 0;
  return (
    <div className="rs-card">
      <div className="rs-row">
        <b className={mistakes ? 'num rs-n bad' : 'num rs-n good'}>{mistakes ? mistakes.strokes : 0}</b>
        <span className="rs-what">
          <strong>
            {mistakes ? `${mistakes.strokes === 1 ? 'Stroke' : 'Strokes'} on the card from mistakes` : 'No putting mistakes'}
          </strong>
          <small>{mistakes ? mistakes.what : 'No three-putts and nothing missed from 6 feet and in'}</small>
        </span>
      </div>
      {lips && (
        <div className="rs-row">
          <b className="num rs-n">{lips.n}</b>
          <span className="rs-what">
            <strong>Lip-outs on line at good speed</strong>
            <small>
              {lips.greens ? `${lips.greens[0].toUpperCase()}${lips.greens.slice(1)}. ` : ''}
              {lips.cost.toFixed(2)} of the {lips.lost.toFixed(2)} strokes lost came on those holes.
            </small>
            <i className="rs-bar" aria-hidden="true">
              <em style={{ width: `${share * 100}%` }} />
            </i>
          </span>
        </div>
      )}
    </div>
  );
}
