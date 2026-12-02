// The copy button's "コピーしました" state: the timing logic with fake timers, and the markup.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { COPIED_LABEL_MS, createCopyConfirmation } from '../../utils/pairSummary.js';

let server;
let renderPanel;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const mod = await server.ssrLoadModule('/src/components/results/RealPricesPanel.jsx');
    renderPanel = (props) => renderToStaticMarkup(createElement(mod.default, props));
});

after(async () => {
    await server.close();
});

// A clock the test moves by hand, so no real two seconds pass.
function fakeClock() {
    let now = 0;
    let next = 1;
    const timers = new Map();
    return {
        setTimer: (fn, ms) => { timers.set(next, { fn, at: now + ms }); return next++; },
        clearTimer: (id) => { timers.delete(id); },
        advance(ms) {
            now += ms;
            for (const [id, timer] of [...timers]) {
                if (timer.at <= now) { timers.delete(id); timer.fn(); }
            }
        },
        pending: () => timers.size,
    };
}

const working = { clipboard: { writeText: async () => {} } };
const setup = (nav = working) => {
    const clock = fakeClock();
    const shown = [];
    const confirmation = createCopyConfirmation({ show: (value) => shown.push(value), nav, ...clock });
    return { clock, shown, confirmation };
};

test('the confirmation lasts about two seconds, then the label goes back', async () => {
    assert.equal(COPIED_LABEL_MS, 2000);
    const { clock, shown, confirmation } = setup();
    assert.equal(await confirmation.copy('abc'), true);
    assert.deepEqual(shown, [true]);
    clock.advance(1999);
    assert.deepEqual(shown, [true]);
    clock.advance(1);
    assert.deepEqual(shown, [true, false]);
    assert.equal(clock.pending(), 0);
});

test('copying again restarts the two seconds', async () => {
    const { clock, shown, confirmation } = setup();
    await confirmation.copy('abc');
    clock.advance(1500);
    await confirmation.copy('abc');
    clock.advance(1999);
    assert.deepEqual(shown, [true, true]);
    clock.advance(1);
    assert.deepEqual(shown, [true, true, false]);
});

test('a failed copy shows nothing, schedules nothing and reports it', async () => {
    for (const nav of [
        { clipboard: { writeText: () => Promise.reject(new Error('denied')) } },
        { clipboard: { writeText: () => { throw new Error('blocked'); } } },
        {},
    ]) {
        const { clock, shown, confirmation } = setup(nav);
        assert.equal(await confirmation.copy('abc'), false);
        assert.deepEqual(shown, []);
        assert.equal(clock.pending(), 0);
    }
});

test('a failed copy leaves a running confirmation alone', async () => {
    const nav = { clipboard: { writeText: async () => {} } };
    const { clock, shown, confirmation } = setup(nav);
    await confirmation.copy('abc');
    nav.clipboard.writeText = () => Promise.reject(new Error('denied'));
    assert.equal(await confirmation.copy('abc'), false);
    clock.advance(2000);
    assert.deepEqual(shown, [true, false]);
});

test('cancel drops a pending reset', async () => {
    const { clock, shown, confirmation } = setup();
    await confirmation.copy('abc');
    confirmation.cancel();
    assert.equal(clock.pending(), 0);
    clock.advance(5000);
    assert.deepEqual(shown, [true]);
});

const panel = () => renderPanel({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries: [],
            summary: { codeshare_pairs: [{
                cheaper: { airline: 'A', flight_number: 'AA1', price_jpy: 100, seller: 'HIS' },
                pricier: { airline: 'B', flight_number: 'BB1', price_jpy: 200, seller: 'HIS' },
                gap_jpy: 100,
            }] },
        },
    },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
});

function withNavigator(value, run) {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value, configurable: true });
    try {
        run();
    } finally {
        if (original) Object.defineProperty(globalThis, 'navigator', original);
        else delete globalThis.navigator;
    }
}

test('markup: the button starts as コピー inside a polite live region; no region without a clipboard', () => {
    withNavigator(working, () => {
        assert.match(panel(), /<span aria-live="polite"><button type="button" class="pair-summary__copy">コピー<\/button><\/span>/);
        assert.doesNotMatch(panel(), /コピーしました/);
    });
    for (const missing of [undefined, {}, { clipboard: {} }]) {
        withNavigator(missing, () => {
            assert.doesNotMatch(panel(), /aria-live|コピー/);
        });
    }
});
