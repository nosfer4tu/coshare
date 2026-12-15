import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import Navbar from "../components/common/Navbar";
import TestDataNotice from "../components/common/TestDataNotice";
import PriceTrendChart from "../components/results/PriceTrendChart";
import '../components/common/SkeletonLoader.css'
import { ErrorMessage, EmptyMessage } from "../components/common/StatusMessage";
import { formatYen } from "../utils/realPrices";
import { formatMonthName } from "../utils/localeDates";
import { useLanguage, useT } from "../i18n/context.js";

function TrendPage(){
    const t = useT();
    const { lang } = useLanguage();
    const location = useLocation();
    const { origin, destination} = location.state || {};
    const [ results, setResults] = useState([]);
    const [ loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [recommendation, setRecommendation] = useState(null);

    useEffect(() => {
        let endpoint = "/api/trends/annual";
        const params = new URLSearchParams({
            origin,
            destination,
        });
        const fetchData = async () =>{
            try{
                if (!endpoint) throw new Error("Unknown search mode");
                const response = await fetch(endpoint + "?" + params.toString());
                if (!response.ok) throw new Error (`Request failed: ${response.status}`);
                const data = await response.json();
                setResults(data.data);
            } catch(error){
                setError(error.message);
            } finally{
                setLoading(false);
            }
        };
        fetchData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => {
        let endpoint = "/api/trends/recommend";
        const params = new URLSearchParams({
            origin,
            destination
        })
        const fetchRecommendationData = async () => {
            try {
                if (!endpoint) throw new Error("Unknown search mode");
                const response = await fetch(endpoint + "?" + params.toString());
                if (!response.ok) throw new Error (`Request failed: ${response.status}`);
                const data = await response.json();
                setRecommendation(data);
            } catch (error) {
                setError(error.message);
            } finally {
                setLoading(false);
            }
        }
        fetchRecommendationData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    if (loading) return (
    <div>
        <Navbar />
        <div style={{ maxWidth: '800px', margin: '0 auto', padding: '24px 16px' }}>
            <div className="shimmer" style={{ height: 24, width: 220, marginBottom: 8 }}></div>
            <div className="shimmer" style={{ height: 14, width: 120, marginBottom: 32 }}></div>
            <div className="shimmer" style={{ height: 300, width: '100%', marginBottom: 24 }}></div>
            <div style={{ display: 'flex', gap: 16 }}>
                <div className="shimmer" style={{ height: 100, flex: 1 }}></div>
                <div className="shimmer" style={{ height: 100, flex: 1 }}></div>
            </div>
        </div>
    </div>
);
    if (error) return (
        <div>
            <Navbar />
            <ErrorMessage message={error} />
        </div>
    );
    return (
        <div>
        <Navbar />
        <div style={{ maxWidth: '800px', margin: '0 auto', padding: '24px 16px' }}>
            <h1 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '4px' }}>
                {t('trend.title', { origin: origin ?? '', destination: destination ?? '' })}
            </h1>
            <p style={{ fontSize: '14px', color: '#6B7280', marginBottom: '24px' }}>
                {t('trend.count', { n: results.length })}
            </p>
            <TestDataNotice>
                {t('trend.testNotice')}
            </TestDataNotice>
            {recommendation?.reason === 'no_data' ? (
                <EmptyMessage title={t('trend.noRouteTitle')} body={t('trend.noRouteBody')} />
            ) : (
            <>
            <PriceTrendChart data={results} />
            {recommendation && (
                <div style={{ marginTop: 24, display: 'flex', gap: 16 }}>
                    <div style={{ flex: 1, padding: 16, background: '#CCFBF1', borderRadius: 12 }}>
                        <p style={{ fontSize: 12, color: '#0D9488', fontWeight: 600, marginBottom: 4 }}>{t('trend.cheapestMonth')}</p>
                        <p style={{ fontSize: 20, fontFamily: 'JetBrains Mono', color: '#111827', fontWeight: 600 }}>
                            {formatMonthName(recommendation.cheapest_month, lang)}
                        </p>
                        <p style={{ fontSize: 13, color: '#6B7280', marginTop: 4 }}>
                            {t('trend.average', { price: formatYen(recommendation.cheapest_price) })}
                        </p>
                    </div>
                    <div style={{ flex: 1, padding: 16, background: '#FEF2F2', borderRadius: 12 }}>
                        <p style={{ fontSize: 12, color: '#EF4444', fontWeight: 600, marginBottom: 4 }}>{t('trend.priciestMonth')}</p>
                        <p style={{ fontSize: 20, fontFamily: 'JetBrains Mono', color: '#111827', fontWeight: 600 }}>
                            {formatMonthName(recommendation.most_expensive_month, lang)}
                        </p>
                        <p style={{ fontSize: 13, color: '#6B7280', marginTop: 4 }}>
                            {t('trend.average', { price: formatYen(recommendation.most_expensive_price) })}
                        </p>
                    </div>
                </div>
            )}
            </>
            )}
        </div>
    </div>
    )
}

export default TrendPage;