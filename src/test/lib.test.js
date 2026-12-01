'use strict';
// Unit tests for src/lib.js  —  run with:  node --test src/test
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../lib.js');

// A tiny hand-made data set in the same shape parse-ucd.js produces.
// entry: [first,last,na,gc,age,sc,bc,ccc,dt,dm,nt,nv,ea,uc,lc,tc,na1,aliases,kind,scx,flags]
const DATA = {
  version: '15.0.0',
  blocks: [
    [0x0000, 0x007F, 'Basic Latin'],
    [0x0300, 0x036F, 'Combining Diacritical Marks'],
    [0x3400, 0x4DBF, 'CJK Unified Ideographs Extension A'],
    [0xAC00, 0xD7AF, 'Hangul Syllables'],
  ],
  entries: [
    [0x00, 0x00, '', 'Cc', '1.1', 'Zyyy', 'BN', '', '', '', '', '', 'N', '', '', '', 'NULL', [['NUL', 'abbreviation'], ['NULL', 'control']], 'c'],
    [0x20, 0x20, 'SPACE', 'Zs', '1.1', 'Zyyy', 'WS', '', '', '', '', '', 'Na', '', '', '', '', [['SP', 'abbreviation']], 'c'],
    [0x41, 0x41, 'LATIN CAPITAL LETTER A', 'Lu', '1.1', 'Latn', 'L', '', '', '', '', '', 'Na', '', '0061', '', '', '', 'c'],
    [0x61, 0x61, 'LATIN SMALL LETTER A', 'Ll', '1.1', 'Latn', 'L', '', '', '', '', '', 'Na', '0041', '', '0041', '', '', 'c'],
    [0xC0, 0xC0, 'LATIN CAPITAL LETTER A WITH GRAVE', 'Lu', '1.1', 'Latn', 'L', '', 'can', '0041 0300', '', '', 'A', '', '00E0', '', '', '', 'c'],
    [0x300, 0x300, 'COMBINING GRAVE ACCENT', 'Mn', '1.1', 'Zinh', 'NSM', '230', '', '', '', '', 'A', '', '', '', '', '', 'c'],
    [0x378, 0x379, '', 'Cn', 'unassigned', 'Zzzz', 'L', '', '', '', '', '', 'N', '', '', '', '', '', 'r'],
    [0x4E00, 0x4E02, 'CJK UNIFIED IDEOGRAPH-#', 'Lo', '1.1', 'Hani', 'L', '', '', '', '', '', 'W', '', '', '', '', '', 'c'],
    [0xAC00, 0xD7A3, 'HANGUL SYLLABLE #', 'Lo', '2.0', 'Hang', 'L', '', '', '', '', '', 'W', '', '', '', '', '', 'c'],
    [0xD800, 0xDB7F, '', 'Cs', '2.0', 'Zzzz', 'L', '', '', '', '', '', 'N', '', '', '', '', '', 's'],
  ],
};
const db = U.createDB(DATA);

test('hex / cpLabel pad to at least 4 digits and upper-case', () => {
  assert.equal(U.hex(0x41), '0041');
  assert.equal(U.hex(0x1f600), '1F600');
  assert.equal(U.hex(5, 2), '05');
  assert.equal(U.cpLabel(0xa), 'U+000A');
  assert.equal(U.cpLabel(0x10ffff), 'U+10FFFF');
});

test('parseCpList', () => {
  assert.deepEqual(U.parseCpList('0041 0300'), [0x41, 0x300]);
  assert.deepEqual(U.parseCpList(''), []);
});

test('UTF-8 and UTF-16 encodings', () => {
  assert.deepEqual(U.utf8Bytes(0x41), [0x41]);
  assert.deepEqual(U.utf8Bytes(0xe9), [0xc3, 0xa9]);
  assert.deepEqual(U.utf8Bytes(0x20ac), [0xe2, 0x82, 0xac]);
  assert.deepEqual(U.utf8Bytes(0x1f600), [0xf0, 0x9f, 0x98, 0x80]);
  assert.equal(U.utf8Bytes(0xd800), null);
  assert.deepEqual(U.utf16Units(0x41), [0x41]);
  assert.deepEqual(U.utf16Units(0x1f600), [0xd83d, 0xde00]);
});

test('Hangul algorithmic names', () => {
  assert.equal(U.hangulName(0xac00), 'HANGUL SYLLABLE GA');
  assert.equal(U.hangulName(0xac01), 'HANGUL SYLLABLE GAG');
  assert.equal(U.hangulName(0xd7a3), 'HANGUL SYLLABLE HIH');
  assert.equal(U.hangulName(0xc544), 'HANGUL SYLLABLE A');
  assert.equal(U.hangulName(0xabff), null);
  assert.equal(U.hangulName(0xd7a4), null);
});

test('expandName handles templates', () => {
  assert.equal(U.expandName('SPACE', 0x20), 'SPACE');
  assert.equal(U.expandName('CJK UNIFIED IDEOGRAPH-#', 0x4e01), 'CJK UNIFIED IDEOGRAPH-4E01');
  assert.equal(U.expandName('CJK UNIFIED IDEOGRAPH-#', 0x20001), 'CJK UNIFIED IDEOGRAPH-20001');
  assert.equal(U.expandName('HANGUL SYLLABLE #', 0xac01), 'HANGUL SYLLABLE GAG');
  assert.equal(U.expandName('', 5), '');
});

test('db.info: ordinary, range, control, reserved, surrogate and unlisted code points', () => {
  const a = db.info(0x41);
  assert.equal(a.name, 'LATIN CAPITAL LETTER A');
  assert.equal(a.gc, 'Lu');
  assert.deepEqual(a.lc, [0x61]);
  assert.equal(a.block, 'Basic Latin');

  const grave = db.info(0xc0);
  assert.deepEqual(grave.dm, [0x41, 0x300]);
  assert.equal(grave.dt, 'can');

  assert.equal(db.info(0x4e01).name, 'CJK UNIFIED IDEOGRAPH-4E01');
  assert.equal(db.info(0xac01).name, 'HANGUL SYLLABLE GAG');

  const nul = db.info(0);
  assert.equal(nul.name, 'NULL', 'controls take their "control" alias as name');
  assert.equal(U.abbrevFor(nul), 'NUL');

  const res = db.info(0x378);
  assert.equal(res.assigned, false);
  assert.equal(res.name, '');
  assert.equal(db.info(0xd900).kind, 's');

  const unlisted = db.info(0x50000);
  assert.equal(unlisted.assigned, false);
  assert.equal(unlisted.blockIndex, -1);
  assert.equal(unlisted.gc, 'Cn');
});

test('block lookup by code point', () => {
  assert.equal(db.blockIndexOf(0x0), 0);
  assert.equal(db.blockIndexOf(0x7f), 0);
  assert.equal(db.blockIndexOf(0x80), -1);
  assert.equal(db.blockIndexOf(0x36f), 1);
  assert.equal(db.blockIndexOf(0xd7af), 3);
});

test('glyphFor: marks get a dotted circle, invisibles get none', () => {
  assert.equal(U.glyphFor(db.info(0x41)), 'A');
  assert.equal(U.glyphFor(db.info(0x300)), '◌̀');
  assert.equal(U.glyphFor(db.info(0x20)), '');
  assert.equal(U.glyphFor(db.info(0)), '');
  assert.equal(U.glyphFor(db.info(0x378)), '');
  assert.equal(U.glyphFor(db.info(0xd900)), '');
});

test('paging: small blocks are one page, large blocks are 256-cp pages', () => {
  const [basic, , cjkA, hangul] = DATA.blocks;
  assert.equal(U.pageCount(basic), 1);
  assert.deepEqual(U.pageRange(basic, 0), [0, 0x7f]);
  assert.equal(U.pageCount(cjkA), 26); // 6,592 cps / 256 = 25.75 -> 26 pages
  assert.deepEqual(U.pageRange(cjkA, 0), [0x3400, 0x34ff]);
  assert.deepEqual(U.pageRange(cjkA, 25), [0x3400 + 25 * 256, 0x4dbf]);
  assert.equal(U.pageOfCp(cjkA, 0x3400), 0);
  assert.equal(U.pageOfCp(cjkA, 0x34ff), 0);
  assert.equal(U.pageOfCp(cjkA, 0x3500), 1);
  assert.equal(U.pageOfCp(hangul, 0xd7a3), U.pageCount(hangul) - 1);
  assert.equal(U.pageOfCp(basic, 0x41), 0);
});

test('stepPage walks pages then crosses block boundaries and stops at the ends', () => {
  const blocks = DATA.blocks;
  assert.deepEqual(U.stepPage(blocks, 0, 0, +1), { block: 1, page: 0 });
  assert.deepEqual(U.stepPage(blocks, 1, 0, -1), { block: 0, page: 0 });
  assert.equal(U.stepPage(blocks, 0, 0, -1), null);
  assert.deepEqual(U.stepPage(blocks, 2, 0, +1), { block: 2, page: 1 });
  const last = U.pageCount(blocks[2]) - 1;
  assert.deepEqual(U.stepPage(blocks, 2, last, +1), { block: 3, page: 0 });
  assert.deepEqual(U.stepPage(blocks, 3, 0, -1), { block: 2, page: last });
  assert.equal(U.stepPage(blocks, 3, U.pageCount(blocks[3]) - 1, +1), null);
});

test('parseHexQuery', () => {
  assert.equal(U.parseHexQuery('U+1F600'), 0x1f600);
  assert.equal(U.parseHexQuery('u+41'), 0x41);
  assert.equal(U.parseHexQuery('0x263A'), 0x263a);
  assert.equal(U.parseHexQuery('00C0'), 0xc0);
  assert.equal(U.parseHexQuery('c0'), null, 'bare short hex is ambiguous with words');
  assert.equal(U.parseHexQuery('grave'), null);
});

test('search: by name word, ranked with whole-name and prefix matches first', () => {
  const r = db.search('grave');
  assert.deepEqual(r.map((x) => x.cp).sort((a, b) => a - b), [0xc0, 0x300]);
  assert.ok(r.some((x) => x.cp === 0xc0));
  assert.ok(r.some((x) => x.cp === 0x300));

  const exact = db.search('space');
  assert.equal(exact[0].cp, 0x20);

  const multi = db.search('capital letter a');
  assert.ok(multi.some((x) => x.cp === 0x41));
  assert.ok(!multi.some((x) => x.cp === 0x61), 'all words must match');
  assert.equal(db.search('LATIN small')[0].cp, 0x61, 'case-insensitive, any order');
});

test('search: matches aliases (controls) and returns nothing for junk', () => {
  assert.equal(db.search('nul')[0].cp, 0);
  assert.deepEqual(db.search('zzzzqqq'), []);
  assert.deepEqual(db.search('   '), []);
});

test('search: exact code point by hex or literal character comes first', () => {
  const r = db.search('U+00C0');
  assert.equal(r[0].cp, 0xc0);
  assert.equal(r[0].exact, true);
  assert.equal(db.search('À')[0].cp, 0xc0);
  assert.equal(db.search('U+378')[0].cp, 0x378, 'unassigned code points can still be looked up');
  assert.deepEqual(db.search('U+110000'), [], 'beyond Unicode range');
});

test('search: algorithmic and templated names', () => {
  assert.equal(db.search('hangul syllable gag')[0].cp, 0xac01);
  assert.equal(db.search('CJK UNIFIED IDEOGRAPH-4E01')[0].cp, 0x4e01);
  assert.equal(db.search('CJK UNIFIED IDEOGRAPH-4E09').length, 0, 'outside the listed range');
  const rep = db.search('cjk unified')[0];
  assert.deepEqual(rep.range, { first: 0x4e00, last: 0x4e02 });
});

test('hash state round-trips', () => {
  assert.equal(U.formatHash({}), '');
  assert.equal(U.formatHash({ cp: 0xc0 }), '#cp=00C0');
  assert.equal(U.formatHash({ q: 'a b', cp: 0x1f600 }), '#q=a+b&cp=1F600');
  assert.deepEqual(U.parseHash('#q=a+b&cp=1F600'), { q: 'a b', cp: 0x1f600 });
  assert.deepEqual(U.parseHash('#b=Basic%20Latin&p=2'), { b: 'Basic Latin', p: 2 });
  assert.deepEqual(U.parseHash(''), {});
  assert.deepEqual(U.parseHash('#cp=ZZZZ'), {});
  assert.deepEqual(U.parseHash('#cp=FFFFFFF'), {}, 'out of range');
});
