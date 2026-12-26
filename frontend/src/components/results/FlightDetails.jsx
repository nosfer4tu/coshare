import { useEffect, useId, useRef, useState } from 'react';
import './FlightDetails.css';
import { useT } from '../../i18n/context.js';

// Toggle + collapsible panel of a single-flight card. Uncontrolled unless `open` and `onToggle` are
// given. `children` are DetailRows; `actions` follow them and are only rendered while open.
function FlightDetails({ children, actions, open, onToggle }) {
    const t = useT();
    const [ownOpen, setOwnOpen] = useState(false);
    const isOpen = open ?? ownOpen;
    const toggle = onToggle ?? (() => setOwnOpen((shown) => !shown));
    const panelId = useId();
    const ref = useRef(null);
    // Reload or return from the booking demo: bring the open card back into view.
    const openAtMount = useRef(isOpen);
    useEffect(() => {
        if (openAtMount.current) ref.current?.parentElement.scrollIntoView({ block: 'start' });
    }, []);

    return (
        <div className="flight-details" ref={ref}>
            <button
                type="button"
                className="flight-details__toggle"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={toggle}
            >
                {isOpen ? t('details.hide') : t('details.show')}
                <span className="flight-details__chevron" aria-hidden="true">{isOpen ? '▲' : '▼'}</span>
            </button>
            <div id={panelId} hidden={!isOpen}>
                {children && <dl className="flight-details__panel">{children}</dl>}
                {isOpen && actions && <div className="flight-details__actions">{actions}</div>}
            </div>
        </div>
    );
}

// One label/value line; renders nothing when the value is absent.
export function DetailRow({ label, value }) {
    if (!value) return null;
    return (
        <div className="flight-details__row">
            <dt>{label}</dt>
            <dd>{value}</dd>
        </div>
    );
}

export default FlightDetails;
