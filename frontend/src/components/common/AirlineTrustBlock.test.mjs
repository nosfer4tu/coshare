// Renders the trust block to static HTML through Vite's SSR loader (no DOM, no extra dependency).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let render;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const mod = await server.ssrLoadModule('/src/components/common/AirlineTrustBlock.jsx');
    render = (props) => renderToStaticMarkup(createElement(mod.default, { today: new Date(2026, 11, 1), ...props }));
});

after(async () => {
    await server.close();
});

const trust = {
    checked_on: '2026-12-01',
    airlines: {
        BR: {
            name_en: 'EVA Air', alliance: 'star', iosa: { status: 'registered', expires: '2027-03-11' },
            airlineratings: {
                safety: 7, safety_plus: true, product: 7, url: 'https://www.airlineratings.com/airlines/eva-air',
            },
        },
        MM: {
            name_en: 'Peach', alliance: null, iosa: { status: 'not_found' },
            airlineratings: {
                safety: 5, safety_plus: false, product: 3.5, url: 'https://www.airlineratings.com/airlines/peach-aviation',
            },
        },
        CA: { name_en: 'Air China', alliance: 'star' },
        ZY: { name_en: 'Example Air', alliance: 'star' }, // made up: no Japanese display name
        '6E': { name_en: 'IndiGo', alliance: null },
    },
};
const count = (html, pattern) => (html.match(pattern) ?? []).length;
const summaryOf = (html) => html.match(/<summary[^>]*>(.*?)<\/summary>/)[1];
const afterSummary = (html) => html.split('</summary>')[1];

test('closed by default; the summary line has the name and the safety dots', () => {
    const html = render({ operatingCode: 'BR', trust });
    assert.match(html, /<details/);
    assert.doesNotMatch(html, /<details[^>]*\sopen/);
    const summary = summaryOf(html);
    assert.match(summary, /エバー航空/);
    assert.match(summary, /aria-label="安全評価 7\/7 PLUS"/);
    assert.equal(count(summary, /trust-dots__dot--full/g), 7);
    assert.doesNotMatch(summary, /IOSA|航空連合|出典/);
});

test('inside: checklist, divider, safety, service rating, source line and link, in that order', () => {
    const body = afterSummary(render({ operatingCode: 'BR', trust }));
    const order = [
        '国際安全監査(IOSA)に登録 ・ 2027年3月11日まで', '航空連合に加盟(スターアライアンス)',
        'trust-block__divider', '安全評価', '7/7 PLUS', 'サービス評価',
        '出典: IATA IOSA登録簿、各航空連合、AirlineRatings.com(2026-12-01確認)', 'AirlineRatings.comで見る',
    ].map((text) => body.indexOf(text));
    assert.ok(order.every((i) => i > -1), String(order));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.equal(count(body, /✓/g), 2);
    assert.match(body, /href="https:\/\/www\.airlineratings\.com\/airlines\/eva-air"/);
    assert.match(body, /target="_blank"/);
    assert.match(body, /rel="noopener noreferrer"/);
});

test('airlineName wins over name_en; the code is case-insensitive', () => {
    const html = render({ operatingCode: 'zy', airlineName: 'テスト航空', trust });
    assert.match(summaryOf(html), /テスト航空/);
    assert.doesNotMatch(html, /Example Air/);
});

test('expired IOSA: neutral info icon, no tick, no verdict words', () => {
    const body = afterSummary(render({ operatingCode: 'BR', trust, today: new Date(2027, 3, 1) }));
    assert.match(body, /IOSA登録期限を過ぎています\(要確認\)/);
    assert.match(body, /ⓘ/);
    assert.equal(count(body, /✓/g), 1); // the alliance line only
    assert.doesNotMatch(body, /まで|安心|危険|おすすめ/);
});

test('ratings only (Peach): no checklist or divider, exact 3.5/7 with a half dot', () => {
    const html = render({ operatingCode: 'MM', trust });
    assert.doesNotMatch(html, /IOSA|航空連合|✓|trust-block__divider/);
    assert.match(html, />3\.5\/7</);
    assert.equal(count(html, /trust-dots__dot--half/g), 1);
    assert.match(html, /出典: AirlineRatings\.com\(2026-12-01確認\)/);
});

test('alliance only: name and the alliance line, no dots and no ratings link', () => {
    const html = render({ operatingCode: 'CA', trust });
    assert.match(summaryOf(html), /中国国際航空/);
    assert.match(html, /航空連合に加盟\(スターアライアンス\)/);
    assert.match(html, /出典: 各航空連合\(2026-12-01確認\)/);
    assert.doesNotMatch(html, /trust-dots|安全評価|サービス評価|<a /);
});

test('sameFlight adds the same-aircraft line above the block', () => {
    const html = render({ operatingCode: 'BR', airlineName: 'EVA Air', trust, sameFlight: true });
    const line = html.indexOf('どちらも同じ飛行機です(運航: エバー航空)');
    assert.ok(line > -1 && line < html.indexOf('<details'));
    assert.doesNotMatch(render({ operatingCode: 'BR', trust }), /どちらも/);
});

test('renders nothing for an unknown code, an entry with nothing to show, or no data', () => {
    for (const props of [
        { operatingCode: 'XX', trust },
        { operatingCode: '6E', trust },
        { operatingCode: undefined, trust },
        { operatingCode: 'BR', trust: {} },
        { operatingCode: 'BR', trust: null },
        { operatingCode: 'XX', trust, sameFlight: true },
    ]) {
        assert.equal(render(props), '', JSON.stringify(props.operatingCode));
    }
});
