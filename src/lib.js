'use strict';
/**
 * ucode utility library — pure functions, no DOM.
 * Inlined into ucode.html by build.js, and require()d by the unit tests.
 */
const UCode = (() => {
  const MAX_CP = 0x10FFFF;
  const PAGE_SIZE = 256;      // code points per page for large blocks (16 rows)
  const WHOLE_BLOCK_MAX = 512; // blocks up to this size are shown on one page

  // ---------- small formatting helpers ----------
  function hex(cp, min) {
    const s = cp.toString(16).toUpperCase();
    const n = min === undefined ? 4 : min;
    return s.length >= n ? s : '0'.repeat(n - s.length) + s;
  }
  const cpLabel = (cp) => 'U+' + hex(cp, 4);

  /** "0041 0300" -> [0x41, 0x300] */
  function parseCpList(s) {
    return s ? s.split(/\s+/).filter(Boolean).map((h) => parseInt(h, 16)) : [];
  }

  // ---------- encodings ----------
  function utf8Bytes(cp) {
    if (cp >= 0xD800 && cp <= 0xDFFF) return null;
    if (cp < 0x80) return [cp];
    if (cp < 0x800) return [0xC0 | (cp >> 6), 0x80 | (cp & 63)];
    if (cp < 0x10000) return [0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
    return [0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
  }
  function utf16Units(cp) {
    if (cp >= 0xD800 && cp <= 0xDFFF) return [cp];
    if (cp < 0x10000) return [cp];
    const c = cp - 0x10000;
    return [0xD800 + (c >> 10), 0xDC00 + (c & 0x3FF)];
  }

  // ---------- algorithmic names ----------
  const JAMO_L = ['G', 'GG', 'N', 'D', 'DD', 'R', 'M', 'B', 'BB', 'S', 'SS', '', 'J', 'JJ', 'C', 'K', 'T', 'P', 'H'];
  const JAMO_V = ['A', 'AE', 'YA', 'YAE', 'EO', 'E', 'YEO', 'YE', 'O', 'WA', 'WAE', 'OE', 'YO', 'U', 'WEO', 'WE', 'WI', 'YU', 'EU', 'YI', 'I'];
  const JAMO_T = ['', 'G', 'GG', 'GS', 'N', 'NJ', 'NH', 'D', 'L', 'LG', 'LM', 'LB', 'LS', 'LT', 'LP', 'LH', 'M', 'B', 'BS', 'S', 'SS', 'NG', 'J', 'C', 'K', 'T', 'P', 'H'];
  function hangulName(cp) {
    const s = cp - 0xAC00;
    if (s < 0 || s >= 11172) return null;
    return 'HANGUL SYLLABLE ' + JAMO_L[Math.floor(s / 588)] + JAMO_V[Math.floor((s % 588) / 28)] + JAMO_T[s % 28];
  }
  /** Resolve an XML name template ("CJK UNIFIED IDEOGRAPH-#") for a code point. */
  function expandName(tpl, cp) {
    if (!tpl) return '';
    if (tpl.indexOf('#') < 0) return tpl;
    if (tpl.startsWith('HANGUL SYLLABLE')) return hangulName(cp) || tpl;
    return tpl.replace('#', hex(cp, 4));
  }

  // ---------- property vocabularies ----------
  const GC_NAMES = {
    Lu: 'Uppercase Letter', Ll: 'Lowercase Letter', Lt: 'Titlecase Letter', Lm: 'Modifier Letter', Lo: 'Other Letter',
    Mn: 'Nonspacing Mark', Mc: 'Spacing Mark', Me: 'Enclosing Mark',
    Nd: 'Decimal Number', Nl: 'Letter Number', No: 'Other Number',
    Pc: 'Connector Punctuation', Pd: 'Dash Punctuation', Ps: 'Open Punctuation', Pe: 'Close Punctuation',
    Pi: 'Initial Punctuation', Pf: 'Final Punctuation', Po: 'Other Punctuation',
    Sm: 'Math Symbol', Sc: 'Currency Symbol', Sk: 'Modifier Symbol', So: 'Other Symbol',
    Zs: 'Space Separator', Zl: 'Line Separator', Zp: 'Paragraph Separator',
    Cc: 'Control', Cf: 'Format', Cs: 'Surrogate', Co: 'Private Use', Cn: 'Unassigned',
  };
  const BIDI_NAMES = {
    L: 'Left-to-Right', R: 'Right-to-Left', AL: 'Arabic Letter', EN: 'European Number', ES: 'European Separator',
    ET: 'European Terminator', AN: 'Arabic Number', CS: 'Common Separator', NSM: 'Nonspacing Mark', BN: 'Boundary Neutral',
    B: 'Paragraph Separator', S: 'Segment Separator', WS: 'Whitespace', ON: 'Other Neutral',
    LRE: 'LR Embedding', LRO: 'LR Override', RLE: 'RL Embedding', RLO: 'RL Override', PDF: 'Pop Directional Format',
    LRI: 'LR Isolate', RLI: 'RL Isolate', FSI: 'First Strong Isolate', PDI: 'Pop Directional Isolate',
  };
  const EA_NAMES = { A: 'Ambiguous', F: 'Fullwidth', H: 'Halfwidth', N: 'Neutral', Na: 'Narrow', W: 'Wide' };
  const DT_NAMES = {
    none: '', can: 'canonical', com: 'compat', enc: 'circle', fin: 'final', font: 'font', fra: 'fraction',
    init: 'initial', iso: 'isolated', med: 'medial', nar: 'narrow', nb: 'no-break', sml: 'small', sqr: 'square',
    sub: 'subscript', sup: 'superscript', vert: 'vertical', wide: 'wide',
  };

  // ---------- database ----------
  const F = { first: 0, last: 1, na: 2, gc: 3, age: 4, sc: 5, bc: 6, ccc: 7, dt: 8, dm: 9, nt: 10, nv: 11, ea: 12,
              uc: 13, lc: 14, tc: 15, na1: 16, aliases: 17, kind: 18, scx: 19, flags: 20 };

  function createDB(data) {
    const blocks = data.blocks;
    const entries = data.entries;

    function findEntry(cp) {
      let lo = 0, hi = entries.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const e = entries[mid];
        if (cp < e[0]) hi = mid - 1;
        else if (cp > e[1]) lo = mid + 1;
        else return e;
      }
      return null;
    }

    function blockIndexOf(cp) {
      let lo = 0, hi = blocks.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const b = blocks[mid];
        if (cp < b[0]) hi = mid - 1;
        else if (cp > b[1]) lo = mid + 1;
        else return mid;
      }
      return -1;
    }

    /** Full property record for a code point (works for unassigned/unlisted ones too). */
    function info(cp) {
      const e = findEntry(cp);
      const bi = blockIndexOf(cp);
      const block = bi >= 0 ? blocks[bi][2] : '';
      if (!e) {
        return { cp, kind: 'r', assigned: false, name: '', gc: 'Cn', block, blockIndex: bi, aliases: [], flags: '' };
      }
      const g = (i) => (e[i] === undefined ? '' : e[i]);
      const kind = e[F.kind];
      const aliases = e[F.aliases] || [];
      let name = kind === 'c' ? expandName(g(F.na), cp) : '';
      if (kind === 'c' && !name) {
        const ctl = aliases.find((a) => a[1] === 'control');
        name = ctl ? ctl[0] : '';
      }
      return {
        cp, kind, assigned: kind === 'c' && g(F.gc) !== 'Cn', name, block, blockIndex: bi,
        gc: g(F.gc) || 'Cn', age: g(F.age), sc: g(F.sc), scx: g(F.scx) || g(F.sc), bc: g(F.bc), ccc: g(F.ccc) || '0',
        dt: g(F.dt) || 'none', dm: parseCpList(g(F.dm)), nt: g(F.nt) || 'None', nv: g(F.nv) || 'NaN', ea: g(F.ea),
        uc: parseCpList(g(F.uc)), lc: parseCpList(g(F.lc)), tc: parseCpList(g(F.tc)),
        na1: g(F.na1), aliases, flags: g(F.flags),
      };
    }

    // ----- search index -----
    const index = [];   // single code points with a name
    const ranges = [];  // templated ranges (CJK etc.)
    for (const e of entries) {
      if (e[F.kind] !== 'c') continue;
      const na = e[F.na] || '';
      const aliases = e[F.aliases] || [];
      if (e[F.first] !== e[F.last]) {
        if (na.startsWith('HANGUL SYLLABLE')) {
          for (let cp = e[0]; cp <= e[1]; cp++) {
            const n = hangulName(cp);
            index.push({ cp, name: n, hay: n.toLowerCase() });
          }
        } else if (na.indexOf('#') >= 0) {
          const tpl = na.toLowerCase();
          ranges.push({ first: e[0], last: e[1], tpl: na, lower: tpl, hay: tpl.replace('#', '').trim() });
        }
        continue;
      }
      const cp = e[0];
      let name = expandName(na, cp);
      const parts = [];
      if (name) parts.push(name);
      for (const a of aliases) if (a[0] !== name) parts.push(a[0]);
      if (!name) {
        const ctl = aliases.find((a) => a[1] === 'control');
        if (ctl) name = ctl[0];
      }
      if (e[F.na1] && e[F.na1] !== name) parts.push(e[F.na1]);
      if (!parts.length) continue;
      index.push({ cp, name, hay: parts.join(' | ').toLowerCase() });
    }

    function search(query) {
      return searchDB(api, index, ranges, query);
    }

    const api = { blocks, entries, findEntry, blockIndexOf, info, search, version: data.version };
    return api;
  }

  // ---------- search ----------
  function parseHexQuery(t) {
    let m = /^(?:u\+|0x|\\u\{?|&#x)([0-9a-f]{1,6})[;}]?$/i.exec(t);
    if (m) return parseInt(m[1], 16);
    m = /^([0-9a-f]{4,6})$/i.exec(t);
    return m ? parseInt(m[1], 16) : null;
  }

  /**
   * Results are plain objects: {cp, name, exact?, range?:{first,last}}.
   * Exact code-point hits (hex / literal character) come first, then name matches
   * ranked: whole-name match, name prefix, word match, any substring.
   */
  function searchDB(db, index, ranges, query) {
    const t = (query || '').trim();
    if (!t) return [];
    const out = [];
    const seen = new Set();
    const addExact = (cp) => {
      if (cp < 0 || cp > MAX_CP || seen.has(cp)) return;
      seen.add(cp);
      out.push({ cp, name: db.info(cp).name, exact: true });
    };

    const hv = parseHexQuery(t);
    if (hv !== null) addExact(hv);
    const chars = Array.from(t);
    if (chars.length <= 3 && (chars.length === 1 || chars.some((c) => c.codePointAt(0) >= 0x80))) {
      for (const c of chars) addExact(c.codePointAt(0));
    }

    const q = t.toLowerCase();
    // "CJK UNIFIED IDEOGRAPH-4E01" style full names for templated ranges
    for (const r of ranges) {
      const prefix = r.lower.split('#')[0];
      if (q.startsWith(prefix)) {
        const rest = q.slice(prefix.length);
        if (/^[0-9a-f]{4,6}$/.test(rest)) {
          const cp = parseInt(rest, 16);
          if (cp >= r.first && cp <= r.last) addExact(cp);
        }
      }
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const item of index) {
      if (seen.has(item.cp)) continue;
      let ok = true;
      for (const tk of tokens) if (item.hay.indexOf(tk) < 0) { ok = false; break; }
      if (!ok) continue;
      const nm = (item.name || '').toLowerCase();
      let score = 3;
      if (nm === q) score = 0;
      else if (nm.startsWith(q)) score = 1;
      else if ((' ' + nm).indexOf(' ' + q) >= 0) score = 2;
      scored.push({ s: score, item });
    }
    scored.sort((a, b) => a.s - b.s || a.item.cp - b.item.cp);
    for (const { item } of scored) out.push({ cp: item.cp, name: item.name });

    for (const r of ranges) {
      if (tokens.every((tk) => r.hay.indexOf(tk) >= 0)) {
        out.push({ cp: r.first, name: r.tpl.replace('#', 'xxxx'), range: { first: r.first, last: r.last } });
      }
    }
    return out;
  }

  // ---------- block paging ----------
  const blockSize = (b) => b[1] - b[0] + 1;
  function pageCount(b) {
    const n = blockSize(b);
    return n <= WHOLE_BLOCK_MAX ? 1 : Math.ceil(n / PAGE_SIZE);
  }
  /** [firstCp, lastCp] of a page within a block */
  function pageRange(b, page) {
    if (pageCount(b) === 1) return [b[0], b[1]];
    const start = b[0] + page * PAGE_SIZE;
    return [start, Math.min(b[1], start + PAGE_SIZE - 1)];
  }
  function pageOfCp(b, cp) {
    if (pageCount(b) === 1) return 0;
    return Math.floor((cp - b[0]) / PAGE_SIZE);
  }
  /** Step by +1/-1 pages across block boundaries. Returns {block, page} or null at the ends. */
  function stepPage(blocks, bi, page, dir) {
    const np = page + dir;
    if (np >= 0 && np < pageCount(blocks[bi])) return { block: bi, page: np };
    const nb = bi + dir;
    if (nb < 0 || nb >= blocks.length) return null;
    return { block: nb, page: dir > 0 ? 0 : pageCount(blocks[nb]) - 1 };
  }

  // ---------- rendering helpers ----------
  const NO_GLYPH_GC = new Set(['Cc', 'Cs', 'Co', 'Cn', 'Cf', 'Zs', 'Zl', 'Zp']);
  /** The string to draw in a table cell ('' when the character shouldn't be drawn). */
  function glyphFor(i) {
    if (i.kind !== 'c' || NO_GLYPH_GC.has(i.gc)) return '';
    const ch = String.fromCodePoint(i.cp);
    return i.gc[0] === 'M' ? '◌' + ch : ch;
  }
  /** Short label for characters that have no visible glyph (e.g. NUL, SP, ZWJ). */
  function abbrevFor(i) {
    const a = (i.aliases || []).find((x) => x[1] === 'abbreviation');
    return a ? a[0] : '';
  }

  /** Hash-state (de)serialisation: "#cp=01A5&q=grave&b=...&p=0" */
  function parseHash(h) {
    const s = {};
    const p = new URLSearchParams((h || '').replace(/^#/, ''));
    if (p.has('q')) s.q = p.get('q');
    if (p.has('cp')) { const v = parseInt(p.get('cp'), 16); if (v >= 0 && v <= MAX_CP) s.cp = v; }
    if (p.has('b')) s.b = p.get('b');
    if (p.has('p')) { const v = parseInt(p.get('p'), 10); if (v >= 0) s.p = v; }
    return s;
  }
  function formatHash(s) {
    const p = new URLSearchParams();
    if (s.q) p.set('q', s.q);
    if (s.cp !== undefined && s.cp !== null) p.set('cp', hex(s.cp, 4));
    if (s.b) p.set('b', s.b);
    if (s.p) p.set('p', String(s.p));
    const str = p.toString();
    return str ? '#' + str : '';
  }

  return {
    MAX_CP, PAGE_SIZE, WHOLE_BLOCK_MAX, hex, cpLabel, parseCpList, utf8Bytes, utf16Units,
    hangulName, expandName, GC_NAMES, BIDI_NAMES, EA_NAMES, DT_NAMES, createDB, parseHexQuery,
    pageCount, pageRange, pageOfCp, stepPage, glyphFor, abbrevFor, parseHash, formatHash,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = UCode;
