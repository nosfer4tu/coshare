import './SearchModeSelector.css'
import { useT } from '../../i18n/context.js'

const MODES = ['codeshare', 'trend', 'both']

function SearchModeSelector({mode, onModeChange}){
    const t = useT()
    return (
        <div className="mode-selector">
            {MODES.map((id) => (
                <button
                    key={id}
                    className={`mode-selector__btn ${mode === id ? "mode-selector__btn--active" : ""}`}
                    onClick={() => onModeChange(id)}>
                    {t(`mode.${id}`)}
                </button>
            ))}
        </div>
    )
}

export default SearchModeSelector;
