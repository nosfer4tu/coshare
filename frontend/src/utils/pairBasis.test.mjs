// The one price basis of a real-price pair (pairPricing), the only place the basis and gap are decided.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAirlineOwnSite, pairPricing, realPairView } from './pairSummary.js';

const side = (airline, price_jpy, seller, site = null) => (
    { airline, flight_number: `${airline}1`, price_jpy, seller, airline_site_price_jpy: site }
);
const prices = (pricing) => pricing.fares.map((fare) => fare.price);

test('basis official: both sides have a stored site price; boxes and gap use those', () => {
    const pricing = pairPricing([side('A', 39509, 'Kiwi.com', 39510), side('B', 101590, 'TeaFlight', 103230)]);
    assert.equal(pricing.basis, 'official');
    assert.deepEqual(prices(pricing), [39510, 103230]);
    assert.equal(pricing.gap, 63720);
    assert.deepEqual(pricing.fares.map((fare) => fare.priceSource), ['公式サイトの価格', '公式サイトの価格']);
});

test('basis official: the seller listing is kept only where it differs; no site-price line', () => {
    const [a, b] = pairPricing([side('A', 100, 'Kiwi.com', 100), side('B', 150, 'TeaFlight', 200)]).fares;
    assert.equal(a.sellerPrice, null);
    assert.equal(b.sellerPrice, 150);
    assert.equal(b.seller, 'TeaFlight');
    assert.deepEqual([a.sitePrice, b.sitePrice], [null, null]);
});

test('basis seller: one side without a site price keeps both on seller prices', () => {
    const pricing = pairPricing([side('A', 40688, 'Flightnetwork'), side('B', 196807, 'Kiwi.com', 206510)]);
    assert.equal(pricing.basis, 'seller');
    assert.deepEqual(prices(pricing), [40688, 196807]);
    assert.equal(pricing.gap, 156119);
    assert.deepEqual(pricing.fares.map((fare) => fare.priceSource), ['Flightnetworkでの価格', 'Kiwi.comでの価格']);
    assert.deepEqual(pricing.fares.map((fare) => fare.sitePrice), [null, 206510]);
    assert.deepEqual(pricing.fares.map((fare) => fare.sellerPrice), [null, null]);
});

test('basis seller: no side with a site price; an absent field counts as none', () => {
    const bare = { airline: 'B', price_jpy: 300, seller: 'HIS' };
    const pricing = pairPricing([side('A', 100, 'HIS'), bare]);
    assert.equal(pricing.basis, 'seller');
    assert.equal(pricing.gap, 200);
    assert.deepEqual(pricing.fares.map((fare) => fare.sitePrice), [null, null]);
});

test('basis seller: a site price equal to the shown price gets no extra line', () => {
    const [a] = pairPricing([side('A', 100, 'HIS', 100), side('B', 300, 'HIS')]).fares;
    assert.equal(a.sitePrice, null);
});

test('the cheaper fare comes first on the chosen basis, even if seller prices rank the other way', () => {
    const pricing = pairPricing([side('A', 100, 'HIS', 500), side('B', 200, 'HIS', 400)]);
    assert.deepEqual(pricing.fares.map((fare) => fare.airline), ['B', 'A']);
    assert.deepEqual(prices(pricing), [400, 500]);
    assert.equal(pricing.gap, 100);
});

test('tie on the basis: gap 0 although the seller prices differ; the given order is kept', () => {
    const pricing = pairPricing([side('A', 100, 'HIS', 500), side('B', 200, 'HIS', 500)]);
    assert.equal(pricing.gap, 0);
    assert.deepEqual(pricing.fares.map((fare) => fare.airline), ['A', 'B']);
});

test('airline own site: the airline name, alone or followed by 公式サイト', () => {
    assert.equal(isAirlineOwnSite('ANA公式サイト', 'ANA'), true);
    assert.equal(isAirlineOwnSite('Air India公式サイト', 'Air India'), true);
    assert.equal(isAirlineOwnSite(' eva air ', 'EVA Air'), true);
    for (const [seller, airline] of [
        ['ANA Travel', 'ANA'], ['Kiwi.com', 'ANA'], ['ANA公式サイト', 'Air India'], ['公式サイト', 'ANA'],
        ['最安の予約サイト', 'Peach'], ['', ''], [undefined, undefined],
    ]) {
        assert.equal(isAirlineOwnSite(seller, airline), false, `${seller} / ${airline}`);
    }
});

test('own-site seller on the seller basis: labelled as the official-site price', () => {
    const pricing = pairPricing([side('ANA', 100, 'ANA公式サイト'), side('B', 300, 'Kiwi.com')]);
    assert.equal(pricing.basis, 'seller');
    assert.deepEqual(pricing.fares.map((fare) => fare.priceSource), ['公式サイトの価格', 'Kiwi.comでの価格']);
    assert.equal(pricing.showSellerNote, true);
});

test('seller note: off on the official basis, and when both shown prices are own-site prices', () => {
    assert.equal(pairPricing([side('A', 1, 'HIS', 2), side('B', 3, 'HIS', 4)]).showSellerNote, false);
    assert.equal(pairPricing([side('ANA', 100, 'ANA公式サイト'), side('B', 300, 'B')]).showSellerNote, false);
    assert.equal(pairPricing([side('A', 100, 'HIS'), side('B', 300, 'HIS', 310)]).showSellerNote, true);
});

test('real pair view: fares and gap come from the chosen basis, not from the stored gap', () => {
    const view = realPairView({
        pair: { cheaper: side('A', 100, 'HIS', 500), pricier: side('B', 200, 'HIS', 400), gap_jpy: 100000 },
        entries: [],
        search: null,
    });
    assert.equal(view.basis, 'official');
    assert.equal(view.gap, 100);
    assert.deepEqual(view.fares.map((fare) => fare.price), [400, 500]);
});
