import { useState } from 'react';
import GapBar from './GapBar';
import AirlineTrustBlock from './AirlineTrustBlock';
import SkyscannerLink from './SkyscannerLink';
import { formatYen } from '../../utils/realPrices';
import { clipboardAvailable, contextLine, copyToClipboard, searchMemo } from '../../utils/pairSummary';
import './PairSummary.css';

function FareBox({ fare, isCheaper }) {
    return (
        <li className="pair-summary__fare">
            <div className="pair-summary__fare-head">
                <p className="pair-summary__fare-name">
                    {[fare.airline, fare.flightNumber].filter(Boolean).join(' ')}
                </p>
                {isCheaper && <span className="pair-summary__tag">安い</span>}
            </div>
            <p className={`mono pair-summary__price${isCheaper ? ' pair-summary__price--cheaper' : ''}`}>
                {formatYen(fare.price)}
            </p>
            {fare.priceSource && <p className="pair-summary__seller">{fare.priceSource}</p>}
            {fare.badge}
            <div className="pair-summary__action">
                {fare.officialUrl ? (
                    <a
                        className="pair-summary__button"
                        href={fare.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {`${fare.airline}公式サイトで探す ↗`}
                    </a>
                ) : (
                    <p className="pair-summary__no-site">公式サイトで検索してください</p>
                )}
                {fare.sitePrice != null && (
                    <p className="pair-summary__other-price">
                        {`${fare.siteLabel}: `}<span className="mono">{formatYen(fare.sitePrice)}</span>
                    </p>
                )}
                {fare.sellerPrice != null && (
                    <p className="pair-summary__other-price">
                        Skyscanner上の最安: <span className="mono">{formatYen(fare.sellerPrice)}</span>({fare.seller})
                    </p>
                )}
            </div>
        </li>
    );
}

// The copy button exists only while the clipboard can be used; a failed copy removes it.
function SearchMemo({ memo }) {
    const [copyFailed, setCopyFailed] = useState(false);
    const copy = async () => {
        if (!(await copyToClipboard(memo.copyText))) setCopyFailed(true);
    };
    return (
        <div className="pair-summary__memo">
            <p className="pair-summary__memo-text">{memo.text}</p>
            {!copyFailed && clipboardAvailable() && (
                <button type="button" className="pair-summary__copy" onClick={copy}>コピー</button>
            )}
        </div>
    );
}

// One flight sold as two fares, in two levels: what to buy where (always visible), and why
// (closed under くわしく見る). Used by both the Duffel pair card and the real-price panel.
//   flight / fares: the shapes built in utils/pairSummary.js; fares are [cheaper, pricier].
//   gap: pricier minus cheaper; 0 is a tie.
//   showSellerNote: say that the shown prices are sellers' prices (real prices only).
//   operatorName: the operating carrier, or null when unknown.
//   operatingCode / trustName / trust: passed on to the airline trust block.
//   searchHref: a Skyscanner link inside this summary (optional).
//   checkedOn: the date the Skyscanner prices were checked (optional). Official-site prices
//     carry their own date in the fare boxes.
//   children: further level-2 content.
function PairSummary({
    flight, fares, gap, showSellerNote, operatorName, operatingCode, trustName, trust, searchHref, checkedOn,
    comparisonNote, children,
}) {
    const [cheaper, pricier] = fares;
    const hasGap = gap > 0;
    const context = contextLine(flight);
    const memo = searchMemo(flight, fares.map((fare) => fare.flightNumber));

    return (
        <div className="pair-summary">
            {context && <p className="pair-summary__context">{context}</p>}
            {hasGap ? (
                <p className="pair-summary__headline">
                    <span className="mono">{formatYen(gap)}</span> 安い
                </p>
            ) : (
                <p className="pair-summary__headline pair-summary__headline--tie">どちらも同じ価格です</p>
            )}
            {hasGap && <p className="pair-summary__sub">同じ飛行機に、安く乗れる売り場があります。</p>}
            {operatorName && <p className="pair-summary__sub">{`どちらも${operatorName}の便です`}</p>}

            <ul className="pair-summary__fares">
                <FareBox fare={cheaper} isCheaper={hasGap} />
                <FareBox fare={pricier} isCheaper={false} />
            </ul>
            {showSellerNote && (
                <p className="pair-summary__price-note">
                    表示価格はSkyscannerで見つかった販売サイトの価格です。公式サイトでは価格が異なる場合があります。
                </p>
            )}

            {searchHref && (
                <div className="pair-summary__search">
                    <SkyscannerLink href={searchHref} />
                </div>
            )}
            {memo && <SearchMemo memo={memo} />}
            <div className="pair-summary__trust">
                <AirlineTrustBlock operatingCode={operatingCode} airlineName={trustName} trust={trust} />
            </div>

            <details className="pair-summary__more">
                <summary className="pair-summary__more-summary">くわしく見る</summary>
                <div className="pair-summary__more-body">
                    {hasGap ? (
                        <GapBar
                            cheaperLabel={cheaper.flightNumber ?? cheaper.airline}
                            cheaperPrice={cheaper.price}
                            pricierLabel={pricier.flightNumber ?? pricier.airline}
                            pricierPrice={pricier.price}
                        />
                    ) : (
                        <p className="pair-summary__note">コードシェア間の価格差はありません</p>
                    )}
                    {operatorName && (
                        <p className="pair-summary__note">
                            {`この便は${operatorName}が運航しています。${cheaper.airline}と${pricier.airline}がそれぞれ別の便名で販売しています(コードシェア便)。`}
                        </p>
                    )}
                    {comparisonNote && <p className="pair-summary__note">{comparisonNote}</p>}
                    <p className="pair-summary__note">運賃の種類(手荷物・変更条件)は異なる場合があります。</p>
                    {checkedOn && (
                        <p className="pair-summary__note">
                            Skyscannerの価格の確認日 <span className="mono">{checkedOn}</span>
                        </p>
                    )}
                    {children}
                </div>
            </details>
        </div>
    );
}

export default PairSummary;
