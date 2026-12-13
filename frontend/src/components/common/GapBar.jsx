import { computeGapBars } from '../../utils/gapBars';
import { useT } from '../../i18n/context.js';
import { formatYen } from '../../utils/realPrices';
import './GapBar.css';

// From this share of the bar up, the gap segment is wide enough to hold its label (see the narrow
// layout in GapBar.css, which gives the bar the full width). Below it the label goes under the bar.
const INSIDE_LABEL_MIN_PCT = 40;

// The two fares of one flight as bars on one scale, the difference marked on the pricier one.
// Renders nothing without a real gap.
function GapBar({ cheaperLabel, cheaperPrice, pricierLabel, pricierPrice }) {
    const t = useT();
    const bars = computeGapBars(cheaperPrice, pricierPrice);
    if (!bars) return null;

    const gapText = t('gapBar.gap', { amount: formatYen(bars.gap) });
    const labelInside = bars.gapPct >= INSIDE_LABEL_MIN_PCT;
    const description = t('gapBar.description', {
        cheaper: cheaperLabel, cheaperPrice: formatYen(cheaperPrice),
        pricier: pricierLabel, pricierPrice: formatYen(pricierPrice), gap: gapText,
    });
    const base = <span className="gap-bar__seg gap-bar__seg--base" style={{ width: `${bars.cheaperPct}%` }} />;

    return (
        <div className="gap-bar" role="img" aria-label={description}>
            <div className="gap-bar__grid">
                <div className="gap-bar__row">
                    <span className="gap-bar__label">{cheaperLabel}</span>
                    <span className="gap-bar__track">{base}</span>
                    <span className="gap-bar__price">{formatYen(cheaperPrice)}</span>
                </div>
                <div className="gap-bar__row">
                    <span className="gap-bar__label">{pricierLabel}</span>
                    <span className="gap-bar__track">
                        {base}
                        <span className="gap-bar__seg gap-bar__seg--gap">
                            {labelInside && (
                                <span className="gap-bar__gap-label gap-bar__gap-label--inside">{gapText}</span>
                            )}
                        </span>
                    </span>
                    <span className="gap-bar__price">{formatYen(pricierPrice)}</span>
                    {/* A label too wide for the segment takes its own line under the bar. */}
                    {!labelInside && (
                        <span className="gap-bar__aside">
                            <span className="gap-bar__gap-label gap-bar__gap-label--after">{gapText}</span>
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}

export default GapBar;
