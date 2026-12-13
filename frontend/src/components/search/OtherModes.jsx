import { useT } from '../../i18n/context.js';
import './OtherModes.css';

const MODES = ['codeshare', 'trend', 'both'];

// "ほかの調べ方: 価格トレンド 両方": the modes that are not the current one, as small text links
// that switch it. The mode itself lives in the page.
function OtherModes({ mode, onModeChange }) {
    const t = useT();
    return (
        <p className="other-modes">
            <span className="other-modes__label">{t('home.otherModes')}</span>
            {MODES.filter((id) => id !== mode).map((id) => (
                <button key={id} type="button" className="other-modes__link" onClick={() => onModeChange(id)}>
                    {t(`mode.${id}`)}
                </button>
            ))}
        </p>
    );
}

export default OtherModes;
