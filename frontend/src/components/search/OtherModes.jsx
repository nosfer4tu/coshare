import { useT } from '../../i18n/context.js';
import './OtherModes.css';

const MODES = ['codeshare', 'trend', 'both'];

// "調べ方: コードシェア ・ 価格トレンド ・ 両方": all three modes. The current one is plain bold text
// (aria-current); the others are small text links that switch it. The mode itself lives in the page.
function OtherModes({ mode, onModeChange }) {
    const t = useT();
    return (
        <p className="other-modes">
            <span className="other-modes__label">{t('home.modesLabel')}</span>
            {MODES.map((id, index) => (
                <span key={id} className="other-modes__item">
                    {index > 0 && <span className="other-modes__sep" aria-hidden="true">{t('home.modesSeparator')}</span>}
                    {id === mode ? (
                        <span className="other-modes__current" aria-current="true">{t(`mode.${id}`)}</span>
                    ) : (
                        <button type="button" className="other-modes__link" onClick={() => onModeChange(id)}>
                            {t(`mode.${id}`)}
                        </button>
                    )}
                </span>
            ))}
        </p>
    );
}

export default OtherModes;
