import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrustLoader } from './airlineTrustData.js';

const document = { checked_on: '2026-12-01', airlines: { BR: { name_en: 'EVA Air' } } };
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

test('requests /api/airline-trust once, however often it is asked', async () => {
    const urls = [];
    const load = createTrustLoader(async (url) => { urls.push(url); return ok(document); });
    const [first, second] = await Promise.all([load(), load()]);
    assert.deepEqual(await load(), document);
    assert.equal(first, second);
    assert.deepEqual(urls, ['/api/airline-trust']);
});

test('an empty document is no data, without a warning', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    assert.deepEqual(await createTrustLoader(async () => ok({}))(), {});
    assert.equal(warn.mock.callCount(), 0);
});

test('any failure resolves to null with one warning, and is not retried', async (t) => {
    const failures = {
        network: async () => { throw new Error('offline'); },
        status: async () => ({ ok: false, status: 500, json: async () => ({}) }),
        json: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } }),
        shape: async () => ok(['not', 'a', 'document']),
    };
    const warn = t.mock.method(console, 'warn', () => {});
    for (const [name, fetchImpl] of Object.entries(failures)) {
        warn.mock.resetCalls();
        let calls = 0;
        const load = createTrustLoader((url) => { calls += 1; return fetchImpl(url); });
        assert.equal(await load(), null, name);
        assert.equal(await load(), null, name);
        assert.equal(calls, 1, name);
        assert.equal(warn.mock.callCount(), 1, name);
    }
});
