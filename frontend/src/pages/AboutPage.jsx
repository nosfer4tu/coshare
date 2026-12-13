import Navbar from '../components/common/Navbar';
import PriceGapExample from '../components/common/PriceGapExample';
import { Link } from 'react-router-dom';
import { useGapExample } from '../hooks/useGapExample.js';
import { useLanguage, useT } from '../i18n/context.js';
import { exampleParams } from '../utils/heroExample.js';
import './AboutPage.css';

const STEPS = ['about.how.step1', 'about.how.step2', 'about.how.step3'];
const PRICE_ITEMS = [1, 2, 3, 4, 5].map((n) => `about.price.item${n}`);

// What the site is and how to read its prices. One column of plain text.
// `example` replaces the loaded price-gap example (tests, previews): an example, or null for none.
function AboutPage({ example: provided }) {
    const t = useT();
    const { lang } = useLanguage();
    const loaded = useGapExample();
    const example = provided !== undefined ? provided : loaded;
    return (
        <div>
            <Navbar />
            <main className="about-page">
                <div className="about-page__column">
                    <h1 className="about-page__title">{t('about.title')}</h1>

                    <section className="about-page__section">
                        <h2 className="about-page__heading">{t('about.what.title')}</h2>
                        <p className="about-page__text">{t('about.what.body')}</p>
                    </section>

                    {example && (
                        <section className="about-page__section">
                            <h2 className="about-page__heading">{t('about.example.title')}</h2>
                            <PriceGapExample example={example} />
                            <p className="about-page__text about-page__example-line">
                                {t('about.example.gap', { gap: exampleParams(example, lang).gap })}
                            </p>
                        </section>
                    )}

                    <section className="about-page__section">
                        <h2 className="about-page__heading">{t('about.how.title')}</h2>
                        <ol className="about-page__list">
                            {STEPS.map((key) => <li key={key} className="about-page__text">{t(key)}</li>)}
                        </ol>
                    </section>

                    <section className="about-page__section">
                        <h2 className="about-page__heading">{t('about.price.title')}</h2>
                        <ul className="about-page__list">
                            {PRICE_ITEMS.map((key) => <li key={key} className="about-page__text">{t(key)}</li>)}
                        </ul>
                        <p className="about-page__text">
                            <Link to="/verification" className="about-page__link">{t('about.verifyLink')}</Link>
                        </p>
                    </section>

                    <p className="about-page__disclaimer">{t('about.disclaimer')}</p>
                </div>
            </main>
        </div>
    );
}

export default AboutPage;
