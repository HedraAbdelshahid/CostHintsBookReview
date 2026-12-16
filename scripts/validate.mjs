#!/usr/bin/env node
// Checks manifest.json and books/ the way the phone will. Exits 1 if a phone would refuse anything.
// Usage: node scripts/validate.mjs [repo dir] [--previous <manifest.json the phones have now>]
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkOffersRepo, validateManifest } from './check.js';

const args = process.argv.slice(2);
const at = args.indexOf('--previous');
const previousFile = at >= 0 ? args.splice(at, 2)[1] : null;
const dir = resolve(args[0] ?? '.');

let previous = null;
if (previousFile && existsSync(previousFile)) {
  const raw = JSON.parse(readFileSync(previousFile, 'utf8') || 'null');
  const ok = raw && validateManifest(raw);
  previous = ok?.ok ? ok.value : null;
}

const books = {};
for (const name of readdirSync(join(dir, 'books')).filter((f) => f.endsWith('.json'))) {
  books[`books/${name}`] = new Uint8Array(readFileSync(join(dir, 'books', name)));
}
const problems = await checkOffersRepo({
  manifest: new Uint8Array(readFileSync(join(dir, 'manifest.json'))),
  books,
  previous,
  sha256: async (b) => createHash('sha256').update(b).digest('hex'),
});

const errors = problems.filter((p) => !p.warning);
const lines = problems.map((p) => `${p.warning ? 'warning' : 'error'}: ${p.file} ${p.path} ${p.message}`.replace(/ +/g, ' '));
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const summary = errors.length
  ? `Not published: ${errors.length} problem(s).`
  : `OK: manifest version ${manifest.version}, ${manifest.books.length} book(s)${previous ? `, phones have version ${previous.version}` : ''}.`;
console.log([summary, ...lines].join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, [`### ${summary}`, ...lines.map((l) => `- ${l}`)].join('\n') + '\n');
process.exit(errors.length ? 1 : 0);
