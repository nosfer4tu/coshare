// Checks that every relative import spells its target exactly as the file is named on disk.
// Each path segment is looked up in a directory listing, so a wrong letter case is found even on
// a case-insensitive file system (macOS), where the import would still load.
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const EXTENSIONS = ['', '.js', '.jsx', '.mjs', '.json', '.css'];
const INDEXES = ['index.js', 'index.jsx', 'index.mjs'];

// Relative specifiers of a JS/JSX/MJS file: static, re-export and dynamic imports.
const JS_PATTERNS = [
    /\bimport\s+(?:[\w*${}\s,]+?\s+from\s+)?(['"])(\.{1,2}\/[^'"\n]*)\1/g,
    /\bexport\s+(?:\*|\{[^}]*\})(?:\s+as\s+\w+)?\s+from\s+(['"])(\.{1,2}\/[^'"\n]*)\1/g,
    /\bimport\s*\(\s*(['"])(\.{1,2}\/[^'"\n]*)\1\s*\)/g,
];
// CSS: @import "./x.css", @import url(./x.css) and url(./font.woff2).
const CSS_PATTERNS = [
    /@import\s+(['"])(\.{1,2}\/[^'"\n]*)\1/g,
    /\burl\(\s*(['"]?)(\.{1,2}\/[^'")\n]*)\1\s*\)/g,
];

export function relativeSpecifiers(file, text) {
    const patterns = file.endsWith('.css') ? CSS_PATTERNS : JS_PATTERNS;
    return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[2]));
}

// null when the specifier is spelled exactly as on disk, else a sentence saying what is wrong.
// Only segments below `root` are checked: the checkout's own folder names are not ours to judge.
export function checkSpecifier(fromFile, specifier, root) {
    const target = resolve(dirname(fromFile), specifier.replace(/[?#].*$/, ''));
    const below = relative(root, target);
    if (below.startsWith('..')) return null;

    const segments = below.split(sep).filter(Boolean);
    let directory = root;
    for (let i = 0; i < segments.length; i += 1) {
        const wanted = segments[i];
        const names = readdirSync(directory);
        const last = i === segments.length - 1;
        // The last segment may omit its extension, or name a folder with an index file.
        const candidates = last ? EXTENSIONS.map((ext) => wanted + ext) : [wanted];
        const exact = candidates.find((name) => names.includes(name) && (last || isDirectory(join(directory, name))));
        if (exact === undefined) {
            const lower = candidates.map((name) => name.toLowerCase());
            const real = names.find((name) => lower.includes(name.toLowerCase()));
            return real === undefined
                ? `${specifier}: "${wanted}" does not exist in ${relative(root, directory) || '.'}`
                : `${specifier}: the file is named "${real}", not "${wanted}"`;
        }
        directory = join(directory, exact);
        if (last && isDirectory(directory) && !INDEXES.some((name) => readdirSync(directory).includes(name))) {
            return `${specifier}: ${exact} is a folder without an index file`;
        }
    }
    return null;
}

const isDirectory = (path) => statSync(path).isDirectory();

export function sourceFiles(directory) {
    return readdirSync(directory).flatMap((name) => {
        const path = join(directory, name);
        if (isDirectory(path)) return sourceFiles(path);
        return /\.(jsx?|mjs|css)$/.test(name) ? [path] : [];
    });
}
