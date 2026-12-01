'use strict';
// Unit tests for src/parse-ucd.js — run with: node --test src/test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parseUCD, unescapeXml } = require('../parse-ucd.js');
const U = require('../lib.js');

const SAMPLE = `<?xml version="1.0" encoding="utf-8"?>
<ucd xmlns="http://www.unicode.org/ns/2003/ucd/1.0">
 <description>Unicode 15.0.0</description>
 <repertoire>
  <group age="1.1" na="" gc="Cc" ccc="0" dt="none" dm="#" nt="None" nv="NaN" bc="BN" sc="Zyyy" scx="Zyyy" uc="#" lc="#" tc="#" Emoji="N" Bidi_M="N">
   <char cp="0000" na1="NULL">
    <name-alias alias="NUL" type="abbreviation"/>
    <name-alias alias="NULL" type="control"/>
   </char>
  </group>
  <group age="1.1" na="" gc="Lu" ccc="0" dt="none" dm="#" nt="None" nv="NaN" bc="L" sc="Latn" scx="Latn" uc="#" lc="#" tc="#" Emoji="N" Bidi_M="N">
   <char cp="00C0" na="LATIN CAPITAL LETTER A WITH GRAVE" dt="can" dm="0041 0300" lc="00E0"/>
   <char cp="0028" na="LEFT PARENTHESIS" gc="Ps" Bidi_M="Y"/>
  </group>
  <group age="1.1" na="CJK UNIFIED IDEOGRAPH-#" gc="Lo" sc="Hani" scx="Hani Hira">
   <char first-cp="4E00" last-cp="4E02"/>
   <char first-cp="4E04" last-cp="4E06" age="3.0"/>
  </group>
  <group age="unassigned" na="" gc="Cn" sc="Zzzz" scx="Zzzz">
   <reserved first-cp="0378" last-cp="0379"/>
   <noncharacter first-cp="FFFE" last-cp="FFFF" age="1.1"/>
  </group>
  <group age="2.0" na="" gc="Cs"><surrogate first-cp="D800" last-cp="DB7F"/></group>
  <group age="6.1" na="WITH &amp; AMP" gc="So" Emoji="Y"><char cp="1F600"/></group>
 </repertoire>
 <blocks>
  <block first-cp="0080" last-cp="00FF" name="Latin-1 Supplement"/>
  <block first-cp="0000" last-cp="007F" name="Basic Latin"/>
 </blocks>
 <named-sequences><named-sequence name="X" cps="0041 0042"/></named-sequences>
</ucd>`;

test('parses version, sorts blocks and entries', () => {
  const d = parseUCD(SAMPLE);
  assert.equal(d.version, '15.0.0');
  assert.deepEqual(d.blocks, [[0, 0x7f, 'Basic Latin'], [0x80, 0xff, 'Latin-1 Supplement']]);
  const firsts = d.entries.map((e) => e[0]);
  assert.deepEqual(firsts, [...firsts].sort((a, b) => a - b));
});

test('group defaults are inherited and element attributes override them', () => {
  const db = U.createDB(parseUCD(SAMPLE));
  const lp = db.info(0x28);
  assert.equal(lp.gc, 'Ps', 'own attribute wins');
  assert.equal(lp.sc, 'Latn', 'inherited from the group');
  assert.ok(lp.flags.includes('M'), 'Bidi_M=Y becomes the M flag');
  const a = db.info(0xc0);
  assert.equal(a.dt, 'can');
  assert.deepEqual(a.dm, [0x41, 0x300]);
  assert.deepEqual(a.lc, [0xe0]);
  assert.deepEqual(a.uc, [], "'#' means maps to itself -> empty list");
  assert.equal(a.ccc, '0');
});

test('ranges stay ranges and inherit the name template', () => {
  const d = parseUCD(SAMPLE);
  const r = d.entries.find((e) => e[0] === 0x4e00);
  assert.equal(r[1], 0x4e02);
  assert.equal(r[2], 'CJK UNIFIED IDEOGRAPH-#');
  assert.equal(U.createDB(d).info(0x4e01).name, 'CJK UNIFIED IDEOGRAPH-4E01');
  assert.equal(U.createDB(d).info(0x4e05).age, '3.0');
  assert.equal(U.createDB(d).info(0x4e05).scx, 'Hani Hira');
});

test('name aliases attach to the preceding char only', () => {
  const db = U.createDB(parseUCD(SAMPLE));
  assert.deepEqual(db.info(0).aliases, [['NUL', 'abbreviation'], ['NULL', 'control']]);
  assert.deepEqual(db.info(0xc0).aliases, []);
});

test('reserved, noncharacter and surrogate kinds', () => {
  const db = U.createDB(parseUCD(SAMPLE));
  assert.equal(db.info(0x378).kind, 'r');
  assert.equal(db.info(0xffff).kind, 'n');
  assert.equal(db.info(0xd900).kind, 's');
  assert.equal(db.info(0x378).assigned, false);
});

test('XML entities are decoded; Emoji flag recorded', () => {
  assert.equal(unescapeXml('a &amp; b &lt;&#x41;&#66;&gt; &quot;'), 'a & b <AB> "');
  const db = U.createDB(parseUCD(SAMPLE));
  assert.equal(db.info(0x1f600).name, 'WITH & AMP');
  assert.ok(db.info(0x1f600).flags.includes('E'));
});

// ---- integrity checks against the real Unicode 15.0 data (skipped if the XML isn't present) ----
const XML = process.env.UCD_XML || path.resolve(__dirname, '../../scratch/ucd.nounihan.grouped.xml');
const real = fs.existsSync(XML) ? { skip: false } : { skip: 'scratch/ucd.nounihan.grouped.xml not found' };

test('real UCD: counts, no overlaps, spot checks', real, () => {
  const d = parseUCD(fs.readFileSync(XML, 'utf8'));
  assert.equal(d.version, '15.0.0');
  assert.equal(d.blocks.length, 327);
  for (let i = 1; i < d.entries.length; i++) assert.ok(d.entries[i][0] > d.entries[i - 1][1], 'overlap at ' + d.entries[i][0].toString(16));
  for (const b of d.blocks) assert.ok(b[0] % 16 === 0 && (b[1] + 1) % 16 === 0, 'block not 16-aligned: ' + b[2]);

  const db = U.createDB(d);
  assert.equal(db.info(0x41).name, 'LATIN CAPITAL LETTER A');
  assert.equal(db.info(0x1f600).name, 'GRINNING FACE');
  assert.equal(db.info(0x4e00).name, 'CJK UNIFIED IDEOGRAPH-4E00');
  assert.equal(db.info(0xd7a3).name, 'HANGUL SYLLABLE HIH');
  assert.equal(db.info(0x2603).name, 'SNOWMAN');
  assert.equal(db.info(0x2603).block, 'Miscellaneous Symbols');
  assert.equal(db.info(0x300).gc, 'Mn');
  assert.equal(db.info(0x10fffd).gc, 'Co');
  // Unicode 15.0 announces 149,186 characters = graphic + format (everything except controls, private use, surrogates)
  let graphic = 0;
  for (const e of d.entries) if (e[18] === 'c' && e[3] !== 'Cn' && e[3] !== 'Co' && e[3] !== 'Cc') graphic += e[1] - e[0] + 1;
  assert.equal(graphic, 149186);
});
