import { useLanguage, useT } from '../../i18n/context.js';
import { htmlLang } from '../../i18n/language.js';
import './LanguageSwitcher.css';

// Each name is written in its own language, so it is not translated.
const OPTIONS = [
    { value: 'ja', name: '日本語' },
    { value: 'en', name: 'English' },
    { value: 'pt', name: 'Português' },
];

function LanguageSwitcher() {
    const { lang, setLang } = useLanguage();
    const t = useT();
    return (
        <select
            className="language-switcher"
            aria-label={t('lang.label')}
            value={lang}
            onChange={(event) => setLang(event.target.value)}
        >
            {OPTIONS.map((option) => (
                <option key={option.value} value={option.value} lang={htmlLang(option.value)}>{option.name}</option>
            ))}
        </select>
    );
}

export default LanguageSwitcher;
