'use strict';
/**
 * Parse the Unicode UCD "grouped" XML (ucd.*.grouped.xml) into the compact
 * data structure embedded in ucode.html.  Node-only (used by build.js + tests).
 *
 * Output:
 *   {
 *     version: "15.0.0",
 *     blocks:  [[first, last, name], ...]           sorted by first
 *     entries: [[first, last, na, gc, age, sc, bc, ccc, dt, dm, nt, nv, ea,
 *                uc, lc, tc, na1, aliases, kind, scx, flags], ...]  sorted by first
 *   }
 *
 *  - Properties are group defaults overridden by the element's own attributes.
 *  - '#' placeholders in dm/uc/lc/tc mean "maps to itself" and are stored as ''.
 *  - na may still contain '#' (replaced by the code point at display time).
 *  - kind: 'c' character, 'r' reserved (unassigned), 'n' noncharacter, 's' surrogate
 *  - flags: string of single-letter flags, currently 'E' = Emoji, 'M' = Bidi_Mirrored
 *  - Trailing empty fields are trimmed to keep the embedded JSON small.
 */

const FIELDS = ['na', 'gc', 'age', 'sc', 'bc', 'ccc', 'dt', 'dm', 'nt', 'nv', 'ea', 'uc', 'lc', 'tc', 'na1'];
const SELF_FIELDS = new Set(['dm', 'uc', 'lc', 'tc']);
const KIND = { char: 'c', reserved: 'r', noncharacter: 'n', surrogate: 's' };

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function unescapeXml(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] !== undefined ? ENTITIES[e] : m;
  });
}

function parseAttrs(str) {
  const attrs = {};
  const re = /([\w:-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(str))) attrs[m[1]] = unescapeXml(m[2]);
  return attrs;
}

function parseUCD(xml) {
  const tagRe = /<(\/?)([\w-]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;
  const out = { version: '', blocks: [], entries: [] };
  let group = null;
  let last = null; // most recent char-like entry (to attach name-alias children)
  let m;
  while ((m = tagRe.exec(xml))) {
    const closing = m[1] === '/';
    const tag = m[2];
    if (closing) {
      if (tag === 'group') { group = null; last = null; }
      continue;
    }
    const attrs = parseAttrs(m[3]);
    switch (tag) {
      case 'description':
        break;
      case 'group':
        group = attrs;
        if (m[4] === '/') group = null;
        break;
      case 'block':
        out.blocks.push([parseInt(attrs['first-cp'], 16), parseInt(attrs['last-cp'], 16), attrs.name]);
        break;
      case 'char': case 'reserved': case 'noncharacter': case 'surrogate': {
        const g = group || {};
        const get = (k) => (attrs[k] !== undefined ? attrs[k] : g[k] !== undefined ? g[k] : '');
        const first = parseInt(attrs.cp !== undefined ? attrs.cp : attrs['first-cp'], 16);
        const lastCp = attrs.cp !== undefined ? first : parseInt(attrs['last-cp'], 16);
        const e = [first, lastCp];
        for (const f of FIELDS) {
          let v = get(f);
          if (SELF_FIELDS.has(f) && v === '#') v = '';
          // drop default values; lib.js treats '' as the default
          if ((f === 'dt' && v === 'none') || (f === 'nt' && v === 'None') || (f === 'nv' && v === 'NaN') || (f === 'ccc' && v === '0')) v = '';
          e.push(v);
        }
        e.push(0);            // aliases (index 17)
        e.push(KIND[tag]);    // kind (18)
        e.push(get('scx') === get('sc') ? '' : get('scx')); // scx (19), only when it differs from sc
        e.push((get('Emoji') === 'Y' ? 'E' : '') + (get('Bidi_M') === 'Y' ? 'M' : '')); // flags (20)
        out.entries.push(e);
        last = e;
        break;
      }
      case 'name-alias':
        if (last) {
          if (!last[17]) last[17] = [];
          last[17].push([attrs.alias, attrs.type]);
        }
        break;
      default:
        break;
    }
  }
  const dm = /<description>([^<]*)<\/description>/.exec(xml);
  out.version = dm ? dm[1].replace(/^Unicode\s+/, '') : '';
  out.blocks.sort((a, b) => a[0] - b[0]);
  out.entries.sort((a, b) => a[0] - b[0]);
  for (const e of out.entries) {
    if (e[17] === 0) e[17] = '';
    while (e.length > 0 && (e[e.length - 1] === '' || e[e.length - 1] === 0)) e.pop();
  }
  return out;
}

module.exports = { parseUCD, parseAttrs, unescapeXml, FIELDS };
