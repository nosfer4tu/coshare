import { useEffect, useState } from "react";
import Navbar from "../components/common/Navbar";
import { ErrorMessage } from "../components/common/StatusMessage";
import "../components/common/StatusMessage.css";
import "../components/common/SkeletonLoader.css";
import { MATCH_TOLERANCE_PERCENT, noteForLanguage, priceDifferencePercent } from "../utils/verifiedChecks";
import { formatYen } from "../utils/realPrices";
import { useLanguage, useT } from "../i18n/context.js";
import "./VerificationPage.css";

const EMPTY = "—";

// The stored codes and the text keys they are shown with. A code with no key is shown as stored.
const SOURCE_KEYS = { duffel: "verification.sourceDuffel" };
const SOURCE_NAMES = { flightlabs: "FlightLabs" };

const VERDICT_KEYS = {
    match: "verification.verdictMatch",
    mismatch: "verification.verdictMismatch",
    not_comparable: "verification.verdictNotComparable",
};

const yenOrEmpty = (value) => (value ? formatYen(value) : EMPTY);

function formatDifference(check) {
    const percent = priceDifferencePercent(check.sandbox_price_jpy, check.real_price_jpy);
    if (percent === null) return EMPTY;
    return `${percent > 0 ? "+" : ""}${percent}%`;
}

function SourceLink({ url }) {
    if (typeof url === "string" && url.startsWith("https://")) {
        return <a href={url} target="_blank" rel="noopener noreferrer">{formatSourceHost(url)}</a>;
    }
    return <span>{url || EMPTY}</span>;
}

function formatSourceHost(url) {
    try {
        return new URL(url).hostname + " ↗";
    } catch {
        return url;
    }
}

// The checks table. Exported for the tests: the page loads its data in an effect, which static
// rendering does not run.
export function VerificationTable({ checks }) {
    const t = useT();
    const { lang } = useLanguage();
    return (
        <div className="verification-page__table-wrap">
            <table className="verification-page__table">
                <thead>
                    <tr>
                        <th scope="col">{t('verification.colRoute')}</th>
                        <th scope="col">{t('verification.colFlightDate')}</th>
                        <th scope="col">{t('verification.colAirline')}</th>
                        <th scope="col">{t('verification.colSource')}</th>
                        <th scope="col" className="verification-page__num">{t('verification.colToolPrice')}</th>
                        <th scope="col" className="verification-page__num">{t('verification.colSitePrice')}</th>
                        <th scope="col" className="verification-page__num">{t('verification.colDifference')}</th>
                        <th scope="col">{t('verification.colVerdict')}</th>
                        <th scope="col">{t('verification.colCheckDate')}</th>
                        <th scope="col">{t('verification.colNotes')}</th>
                    </tr>
                </thead>
                <tbody>
                    {checks.map((check) => (
                        <tr key={check.id}>
                            <td className="mono">{check.route}</td>
                            <td className="mono">{check.flight_date}</td>
                            <td>{check.carrier_checked}</td>
                            <td>{SOURCE_KEYS[check.sandbox_source]
                                ? t(SOURCE_KEYS[check.sandbox_source])
                                : SOURCE_NAMES[check.sandbox_source] ?? check.sandbox_source}</td>
                            <td className="verification-page__num mono">{yenOrEmpty(check.sandbox_price_jpy)}</td>
                            <td className="verification-page__num mono">{yenOrEmpty(check.real_price_jpy)}</td>
                            <td className="verification-page__num mono">{formatDifference(check)}</td>
                            <td>
                                <span className={`verification-page__verdict verification-page__verdict--${check.verdict}`}>
                                    {VERDICT_KEYS[check.verdict] ? t(VERDICT_KEYS[check.verdict]) : check.verdict}
                                </span>
                            </td>
                            <td className="mono">{check.check_date}</td>
                            <td className="verification-page__notes">
                                {noteForLanguage(check, lang) && <span>{noteForLanguage(check, lang)} </span>}
                                <SourceLink url={check.real_source_url} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function VerificationPage() {
    const t = useT();
    const [checks, setChecks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await fetch("/api/verified-checks");
                if (!response.ok) throw new Error(`Request failed: ${response.status}`);
                const data = await response.json();
                setChecks(Array.isArray(data.data) ? data.data : []);
            } catch (error) {
                setError(error.message);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    let body;
    if (loading) {
        body = (
            <div>
                <div className="shimmer" style={{ height: 40, marginBottom: 8 }}></div>
                <div className="shimmer" style={{ height: 40, marginBottom: 8 }}></div>
                <div className="shimmer" style={{ height: 40 }}></div>
            </div>
        );
    } else if (error) {
        body = <ErrorMessage message={error} />;
    } else if (checks.length === 0) {
        body = (
            <div className="status-message status-message--empty">
                <p className="status-message__title">{t('verification.empty')}</p>
            </div>
        );
    } else {
        body = <VerificationTable checks={checks} />;
    }

    return (
        <div>
            <Navbar />
            <div className="verification-page">
                <h1 className="verification-page__title">{t('verification.title')}</h1>
                <p className="verification-page__intro">
                    {t('verification.intro')}
                </p>
                <p className="verification-page__note">
                    {t('verification.note', { label: t('verification.verdictMatch'), percent: MATCH_TOLERANCE_PERCENT })}
                </p>
                {body}
            </div>
        </div>
    );
}

export default VerificationPage;
