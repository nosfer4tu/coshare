import Navbar from '../common/Navbar';
import { EmptyMessage } from '../common/StatusMessage';
import RealPricesPanel from './RealPricesPanel';
import { isPanelVisible } from '../../utils/realPrices';
import { useT } from '../../i18n/context.js';
import './RealPricesPanel.css';

// Empty-results and error screens: the status message (children) with the real-prices
// panel below it. The panel's data comes from useRealPrices, which depends only on the
// search params, so it shows even when the offer fetch failed or returned nothing.
// (The loading screen does not use this component, so it never shows the panel.)
function ResultsStatusScreen({ children, realPrices }) {
    const { state, search, trust } = realPrices;
    return (
        <div>
            <Navbar />
            {children}
            {isPanelVisible(state, search) && (
                <div className="real-prices-slot">
                    <RealPricesPanel state={state} search={search} trust={trust} />
                </div>
            )}
        </div>
    );
}

// Empty-results screen. The title stays the same; the subline changes only in the "found" state.
// The subline changes only when the panel below has real prices to point at.
export function EmptyResultsScreen({ realPrices }) {
    const t = useT();
    const body = realPrices.state.status === 'found' ? t('status.emptyBodyWithPrices') : undefined;
    return (
        <ResultsStatusScreen realPrices={realPrices}>
            <EmptyMessage body={body} />
        </ResultsStatusScreen>
    );
}

export default ResultsStatusScreen;
