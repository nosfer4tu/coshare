import { formatYen } from "../../utils/realPrices";
import { formatFullDateIn, formatMonthDayIn } from "../../utils/localeDates";
import { useLanguage, useT } from "../../i18n/context.js";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer, ReferenceArea } from "recharts";

const TICK_STYLE = { fontSize: 11, fontFamily: 'JetBrains Mono' };

// en and pt: the day and month over the year, so a label stays narrow. The tooltip has the full date.
function DateTick({ x, y, fill, textAnchor, payload, lang }) {
    return (
        <text x={x} y={y} fill={fill} textAnchor={textAnchor} {...TICK_STYLE}>
            <tspan x={x} dy="0.71em">{formatMonthDayIn(payload.value, lang)}</tspan>
            <tspan x={x} dy="1.2em">{payload.value.slice(0, 4)}</tspan>
        </text>
    );
}

function PriceTrendChart({ data }) {
    const t = useT();
    const { lang } = useLanguage();
    if (!data || data.length === 0) return <p>{t('trend.noData')}</p>;
    // ja keeps the ISO date on the axis and in the tooltip.
    const isJa = lang === 'ja';
    const dateLabel = (isoDate) => (isJa ? isoDate : formatFullDateIn(isoDate, lang) ?? isoDate);
    // The formatter gives the width the ticks are spaced by: the wider of the two lines.
    const dateAxis = isJa
        ? { tick: TICK_STYLE }
        : {
            tick: <DateTick lang={lang} />,
            tickFormatter: (isoDate) => formatMonthDayIn(isoDate, lang),
            height: 44,
            tickMargin: 4,
            minTickGap: 16,
        };

    const grouped = data.reduce((acc, item) => {
        const dateStr = item.date.slice(0, 10);
        if (!acc[dateStr]) acc[dateStr] = { prices: [], holiday: item.holiday };
        acc[dateStr].prices.push(Number(item.price_jpy));
        return acc;
    }, {});

    const chartData = Object.entries(grouped)
        .map(([date, { prices, holiday }]) => ({
            date,
            price_jpy: Math.round(prices.reduce((sum, p) => sum + p, 0) / prices.length),
            average_price: Number(data[0]?.average_price),
            holiday: holiday?.name || null
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
    // The holiday names are the data's own and are only compared here; the chart's labels are t() texts.
    const obonStart = chartData.find(item => item.holiday === "お盆")?.date;
    const obonEnd = chartData.findLast(item => item.holiday === "お盆")?.date;
    const goldenWeekStart = chartData.find(item => item.holiday === "ゴールデンウィーク")?.date;
    const goldenWeekEnd = chartData.findLast(item => item.holiday === "ゴールデンウィーク")?.date;
    const newYearStart = chartData.find(item => item.holiday === "年末年始")?.date;
    return (
    <>
        <ResponsiveContainer width="100%" height={300}>
            {/* The wider right margin in en and pt leaves room for the last date and a label near the end. */}
            <LineChart data={chartData} margin={{ top: 8, right: isJa ? 16 : 40, left: 16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis 
                    dataKey="date" 
                    {...dateAxis}
                    tickLine={false}
                />
                <YAxis
                    tickFormatter={(v) => `¥${(v/1000).toFixed(0)}k`}
                    tick={TICK_STYLE}
                    tickLine={false}
                    axisLine={false}
                />
                <Tooltip 
                    formatter={(value) => [formatYen(value), t('trend.priceSeries')]}
                    labelFormatter={dateLabel}
                    labelStyle={{ fontFamily: 'JetBrains Mono', fontSize: 12 }}
                />
                <ReferenceLine 
                    y={chartData[0]?.average_price} 
                    stroke="#0D9488" 
                    strokeDasharray="4 4" 
                    label={{ value: t('trend.averageLine'), fill: '#0D9488', fontSize: 11 }}
                />
                <Line 
                    type="monotone" 
                    dataKey="price_jpy" 
                    stroke="#111827" 
                    dot={false}
                    strokeWidth={1.5}
                />
                {obonStart &&<ReferenceArea 
                    x1={obonStart} 
                    x2={obonEnd} 
                    fill="#0D9488" 
                    fillOpacity={0.1}
                    label={{ value: t('trend.obon'), position: "insideTop", fontSize: 11, fill: "#0D9488" }}
                />}
                {goldenWeekStart &&<ReferenceArea 
                    x1={goldenWeekStart} 
                    x2={goldenWeekEnd} 
                    fill="#0D9488" 
                    fillOpacity={0.1}
                    label={{ value: t('trend.goldenWeek'), position: "insideTop", fontSize: 11, fill: "#0D9488" }}
                />}
            </LineChart>
        </ResponsiveContainer>
        {newYearStart && (
            <p style={{ fontSize: 13, color: '#0D9488', marginTop: 8 }}>
                {t('trend.newYearWarning')}
            </p>
        )}
    </>
    );
}

export default PriceTrendChart;