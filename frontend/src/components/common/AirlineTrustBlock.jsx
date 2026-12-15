import { buildTrustView, findTrustEntry } from '../../utils/airlineTrust';
import { airlineDisplayName } from '../../constants/airlineNames';
import { formatMonthDayIn } from '../../utils/localeDates';
import { useLanguage, useT } from '../../i18n/context.js';
import './AirlineTrustBlock.css';

const DOTS = [1, 2, 3, 4, 5, 6, 7];

// Seven dots, one neutral colour: filled, half filled (a half score) or empty. With a label
// they are read as one image; without one they are decoration next to the text.
function Dots({ value, label }) {
    const fill = (position) => {
        if (value >= position) return 'full';
        return value >= position - 0.5 ? 'half' : 'empty';
    };
    const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
    return (
        <span className="trust-dots" {...a11y}>
            {DOTS.map((position) => (
                <span key={position} className={`trust-dots__dot trust-dots__dot--${fill(position)}`} />
            ))}
        </span>
    );
}

function CheckLine({ icon, text }) {
    return (
        <li className="trust-block__check">
            <span className="trust-block__icon" aria-hidden="true">{icon}</span>
            <span>{text}</span>
        </li>
    );
}

function ScoreLine({ label, score, secondary = false }) {
    return (
        <p className={`trust-block__score${secondary ? ' trust-block__score--secondary' : ''}`}>
            <span className="trust-block__score-label">{label}</span>
            <Dots value={score.value} />
            <span>{score.text}</span>
        </p>
    );
}

// Facts about the airline that flies the plane. `trust` is the fetched document; `sameFlight`
// adds the line saying that the fares above share one aircraft. Renders nothing for an unknown
// airline or one with nothing to show.
function AirlineTrustBlock({ operatingCode, airlineName, trust, today, sameFlight = false }) {
    const t = useT();
    const { lang } = useLanguage();
    const entry = findTrustEntry(trust, operatingCode);
    const view = buildTrustView(entry, today, lang);
    if (!view) return null;

    const name = airlineDisplayName(operatingCode, airlineName || entry.name_en || operatingCode, lang);
    const hasChecks = Boolean(view.iosa || view.alliance);
    const hasScores = Boolean(view.safety || view.product);
    const sources = view.sources.join(t('trust.sourceJoin'));
    const sourceText = trust.checked_on
        ? t('trust.sourceChecked', { sources, date: formatMonthDayIn(trust.checked_on, lang) ?? trust.checked_on })
        : t('trust.source', { sources });

    return (
        <div className="trust-block">
            {sameFlight && <p className="trust-block__same">{t('trust.same', { name })}</p>}
            <details className="trust-block__details">
                <summary className="trust-block__summary">
                    <span className="trust-block__name">{name}</span>
                    {view.safety && (
                        <span className="trust-block__summary-score">
                            <span aria-hidden="true">{t('trust.safety')}</span>
                            <Dots value={view.safety.value} label={`${t('trust.safety')} ${view.safety.text}`} />
                        </span>
                    )}
                </summary>
                <div className="trust-block__body">
                    {hasChecks && (
                        <ul className="trust-block__checks">
                            {view.iosa && (
                                <CheckLine icon={view.iosa.kind === 'expired' ? 'ⓘ' : '✓'} text={view.iosa.text} />
                            )}
                            {view.alliance && <CheckLine icon="✓" text={view.alliance} />}
                        </ul>
                    )}
                    {hasChecks && hasScores && <hr className="trust-block__divider" />}
                    {view.safety && <ScoreLine label={t('trust.safety')} score={view.safety} />}
                    {view.product && <ScoreLine label={t('trust.product')} score={view.product} secondary />}
                    <p className="trust-block__source">{sourceText}</p>
                    {view.ratingsUrl && (
                        <a
                            className="trust-block__link"
                            href={view.ratingsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {t('trust.ratingsLink')}
                        </a>
                    )}
                </div>
            </details>
        </div>
    );
}

export default AirlineTrustBlock;
