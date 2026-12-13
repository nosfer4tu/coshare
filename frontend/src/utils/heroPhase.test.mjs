// What the top page's hero shows while the real-prices request runs, finishes or fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HERO_PENDING_MS, heroPhase } from './heroExample.js';
import { example } from '../testing/exampleFixture.mjs';

test('pending: the request is running and has not timed out', () => {
    assert.equal(heroPhase('loading', null, false), 'pending');
});

test('loaded: an example shows it', () => {
    assert.equal(heroPhase('found', example, false), 'example');
    assert.equal(heroPhase('found', example, true), 'example');
});

test('loaded without a usable pair: the fallback headline', () => {
    assert.equal(heroPhase('found', null, false), 'fallback');
    assert.equal(heroPhase('notFound', null, false), 'fallback');
});

test('failed: the fallback headline at once, not after the time-out', () => {
    assert.equal(heroPhase('noData', null, false), 'fallback');
    assert.equal(heroPhase('hidden', null, false), 'fallback');
});

test('timed out: still loading after the wait shows the fallback; a late answer replaces it', () => {
    assert.equal(heroPhase('loading', null, true), 'fallback');
    assert.equal(heroPhase('found', example, true), 'example');
});

test('the wait is 1.5 seconds and the hook starts it', () => {
    assert.equal(HERO_PENDING_MS, 1500);
    const hook = readFileSync(new URL('../hooks/useGapExample.js', import.meta.url), 'utf-8');
    assert.match(hook, /setTimeout\(\(\) => setTimedOut\(true\), HERO_PENDING_MS\)/);
    assert.match(hook, /clearTimeout/);
});
