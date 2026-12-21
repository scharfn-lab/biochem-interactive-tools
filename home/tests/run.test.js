// Runs every suite with Node's built-in test runner. No dependencies:
//   node --test home/        (from the repo root)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUITES } from './suites.js';

const HOME = join(dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : walk(p);
    return /\.(js|html|css|json|md|webmanifest|bat|svg)$/.test(name) ? [p] : [];
  });
}

const files = walk(HOME).map((p) => ({ path: relative(HOME, p).replaceAll('\\', '/'), text: readFileSync(p, 'utf8') }));

for (const [suite, cases, opts] of SUITES) {
  // The sync suite needs a browser's localStorage; run it from tests/index.html.
  const skip = opts?.needs === 'localStorage' && typeof localStorage === 'undefined' ? 'needs a browser (open tests/index.html)' : false;
  for (const [name, fn] of cases) test(`${suite}: ${name}`, { skip }, () => fn(assert, files));
}
