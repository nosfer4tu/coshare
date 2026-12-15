import { Link } from 'react-router-dom';
import { formatMonthDayIn } from '../../utils/localeDates';
import { useLanguage, useT } from '../../i18n/context.js';
import './VerifiedBadge.css';

// A dated record, not a claim about the card's current price: it only says when a
// manual check against the official site was made, and links to the full record.
function VerifiedBadge({ check }) {
    const t = useT();
    const { lang } = useLanguage();
    if (!check) return null;
    return (
        <Link to="/verification" className="verified-badge">
            {t('badge.verified', { date: formatMonthDayIn(check.check_date, lang) ?? check.check_date })}
        </Link>
    );
}

export default VerifiedBadge;
