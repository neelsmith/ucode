#!/usr/bin/env node
'use strict';
/**
 * Build the single-file app:  node src/build.js [path/to/ucd.*.grouped.xml] [out.html]
 *
 * Reads the UCD XML, extracts the compact data set, and inlines it together with
 * src/lib.js into src/template.html -> ucode.html in the repository root (default).
 * The result has no external dependencies and runs from file://.
 */
const fs = require('fs');
const path = require('path');
const { parseUCD } = require('./parse-ucd');

const root = path.resolve(__dirname, '..');
const xmlPath = path.resolve(process.argv[2] || path.join(root, 'scratch', 'ucd.nounihan.grouped.xml'));
const outPath = path.resolve(process.argv[3] || path.join(root, 'ucode.html'));

// App version: first line of version.txt in the repository root (shown discreetly in the top bar).
let version = '';
try { version = fs.readFileSync(path.join(root, 'version.txt'), 'utf8').split(/\r?\n/)[0].trim(); }
catch (e) { console.warn('warning: version.txt not found; no version will be shown'); }

const xml = fs.readFileSync(xmlPath, 'utf8');
const data = parseUCD(xml);
const json = JSON.stringify(data).replace(/</g, '\\u003c');
const lib = fs.readFileSync(path.join(__dirname, 'lib.js'), 'utf8');
const tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');

const html = tpl
  .replace('/*__LIB__*/', () => lib)
  .replace('/*__DATA__*/null', () => json)
  .replace('/*__VERSION__*/""', () => JSON.stringify(version).replace(/</g, '\\u003c'));

fs.writeFileSync(outPath, html);
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log(`app version: ${version || '(none)'}`);
console.log(`Unicode ${data.version}: ${data.blocks.length} blocks, ${data.entries.length} entries`);
console.log(`data ${kb(json.length)}, wrote ${outPath} (${kb(html.length)})`);
