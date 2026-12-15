import { useState } from 'react';
import './PriceGapExplainer.css';
import { useT } from '../../i18n/context.js';

function PriceGapExplainer() {
    const t = useT();
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="price-gap-explainer">
            <button
                type="button"
                className="price-gap-explainer__toggle"
                aria-expanded={isOpen}
                aria-controls="price-gap-explainer-panel"
                onClick={() => setIsOpen((open) => !open)}
            >
                {t('explainer.toggle')}
            </button>
            <div
                id="price-gap-explainer-panel"
                className="price-gap-explainer__panel"
                hidden={!isOpen}
            >
                <h2 className="price-gap-explainer__heading">{t('explainer.heading')}</h2>
                <p className="price-gap-explainer__body">{t('explainer.body')}</p>
                <p className="price-gap-explainer__note">{t('explainer.note')}</p>
            </div>
        </div>
    );
}

export default PriceGapExplainer;
