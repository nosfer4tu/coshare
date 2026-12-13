import GapBar from './GapBar';
import { useLanguage, useT } from '../../i18n/context.js';
import { exampleParams } from '../../utils/heroExample.js';
import './PriceGapExample.css';

// One real pair as a card: the operator's plane as the caption, then the two fares as bars on one
// scale (the GapBar), labelled with their flight numbers. `example` is pickGapExample's result;
// without one nothing is drawn.
function PriceGapExample({ example }) {
    const t = useT();
    const { lang } = useLanguage();
    if (!example) return null;
    const { operator } = exampleParams(example, lang);
    return (
        <figure className="price-gap-example">
            <figcaption className="price-gap-example__caption">{t('example.caption', { operator })}</figcaption>
            <GapBar
                cheaperLabel={example.cheaper.flightNumber}
                cheaperPrice={example.cheaper.price}
                pricierLabel={example.pricier.flightNumber}
                pricierPrice={example.pricier.price}
            />
        </figure>
    );
}

export default PriceGapExample;
