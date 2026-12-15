import './SkyscannerLink.css';
import { useT } from '../../i18n/context.js';

// A link to Skyscanner's results for one route and date. It cannot point at a single flight,
// which the title says.
function SkyscannerLink({ href }) {
    const t = useT();
    return (
        <a
            className="skyscanner-link"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={t('skyscannerLink.title')}
        >
            {t('skyscannerLink.label')}
        </a>
    );
}

export default SkyscannerLink;
