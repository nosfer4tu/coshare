// Every relative import in src/ must match the real file name letter for letter. macOS ignores case
// and Linux (Vercel's build) does not, so a mismatch that works here breaks the deploy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { checkSpecifier, relativeSpecifiers, sourceFiles } from './importCase.mjs';

const srcDir = new URL('..', import.meta.url).pathname;
const frontendDir = join(srcDir, '..');

test('every relative import in src/ matches the case of the file on disk', () => {
    const problems = [];
    let checked = 0;
    for (const file of sourceFiles(srcDir)) {
        // These two hold sample import text on purpose.
        if (file.includes(`${join('src', 'testing', 'importCase')}`)) continue;
        for (const specifier of relativeSpecifiers(file, readFileSync(file, 'utf-8'))) {
            checked += 1;
            const problem = checkSpecifier(file, specifier, frontendDir);
            if (problem) problems.push(`${relative(frontendDir, file)}: ${problem}`);
        }
    }
    assert.ok(checked > 100, `only ${checked} imports found; the scan is probably broken`);
    assert.deepEqual(problems, []);
});

test('the checker catches a wrong case in a folder, a file name and an extension-less import', () => {
    const root = mkdtempSync(join(tmpdir(), 'import-case-'));
    try {
        mkdirSync(join(root, 'src', 'Components'), { recursive: true });
        mkdirSync(join(root, 'src', 'lib'), { recursive: true });
        writeFileSync(join(root, 'src', 'Components', 'NavBar.css'), '');
        writeFileSync(join(root, 'src', 'Components', 'Widget.jsx'), '');
        writeFileSync(join(root, 'src', 'lib', 'index.js'), '');
        const from = join(root, 'src', 'App.jsx');
        const check = (specifier) => checkSpecifier(from, specifier, root);

        assert.equal(check('./Components/NavBar.css'), null);
        assert.equal(check('./Components/Widget'), null);
        assert.equal(check('./Components/Widget.jsx'), null);
        assert.equal(check('./lib'), null);
        assert.equal(check('./Components/NavBar.css?inline'), null);
        assert.equal(check('../../outside/Anything'), null);

        assert.match(check('./Components/Navbar.css'), /named "NavBar\.css", not "Navbar\.css"/);
        assert.match(check('./components/NavBar.css'), /named "Components", not "components"/);
        assert.match(check('./Components/widget'), /named "Widget\.jsx"/);
        assert.match(check('./Components/Missing'), /does not exist/);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});

test('relativeSpecifiers reads JS and CSS forms and ignores package and absolute imports', () => {
    const js = [
        "import a from './A';", 'import "./b.css"', "import { c, d } from '../C.js';", "import * as e from './E.js'",
        "export { f } from './F.js';", "export * from './G.js';", "const h = await import('./H.js');",
        "import react from 'react';", "import i from '/abs/I.js';", "const x = 'import nothing from ./no';",
    ].join('\n');
    assert.deepEqual(relativeSpecifiers('x.jsx', js).sort(), ['../C.js', './A', './E.js', './F.js', './G.js', './H.js', './b.css']);
    const css = "@import './a.css';\n@import url('./b.css');\n@import url('https://fonts.example/x.css');\nbody { background: url(../img/c.png) }";
    assert.deepEqual(relativeSpecifiers('x.css', css).sort(), ['../img/c.png', './a.css', './b.css']);
});
