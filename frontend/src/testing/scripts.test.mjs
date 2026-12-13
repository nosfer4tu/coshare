// The npm scripts load vite.config.js with Node itself (the default loader bundles it first and can hang).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8'));

test('dev, build and preview use the native config loader', () => {
    for (const name of ['dev', 'build', 'preview']) {
        assert.match(scripts[name], /^vite( \w+)? .*--configLoader native$|^vite --configLoader native$/, name);
    }
});
