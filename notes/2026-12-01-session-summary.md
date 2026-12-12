# Session summary — 2026-12-01: first working version

## What exists
A single-file web app, `ucode.html` in the repository root (~5.5 MB, no external dependencies, runs from `file://`), for browsing and
searching Unicode 15.0.0.

1. **Code charts** – each Unicode block is shown as a 16-column grid (row = high digits, column = 0–F), like the
   PDF code charts. Cells show the glyph and hex code, tinted by general category; unassigned/reserved cells are
   hatched; combining marks are drawn on a dotted circle; controls/format chars show their abbreviation (NUL, SP, ZWJ…).
   Prev/Next step through the blocks in order. Blocks over 512 code points (CJK, Hangul, Tangut, private use…) are
   split into pages of 256 code points with a page-number box; Prev/Next walk pages and then cross into the next block.
   The sidebar lists all 327 blocks grouped by plane, with a filter box.
2. **Search** – matches character names, name aliases (e.g. `NUL`, `LF`), and Unicode 1.0 names; all words must match
   (any order, case-insensitive). Also accepts `U+1F600` / `0x1F600` / bare 4–6 digit hex, or a pasted character.
   Results list in the sidebar (exact code-point hits first, then whole-name > prefix > word > substring matches).
   Clicking a result opens that code point's block (on the right page) with the cell highlighted and a detail pane
   (properties, case mappings, decomposition links, UTF-8/16, HTML escapes). Enter in the search box opens the first hit.
3. **Linkable state** – everything lives in `location.hash` (`#cp=00C0`, `#q=grave&cp=00C0`, `#b=Greek%20and%20Coptic&p=0`),
   so Back/Forward and bookmarks work.
4. Keyboard: arrows move the selected cell, PgUp/PgDn change page/block, `/` focuses search, Esc clears it.

## Layout (follows CLAUDE.md)
- `src/parse-ucd.js` – XML → compact data (group defaults applied, ranges kept as ranges). Node only.
- `src/lib.js` – pure utilities (lookup, names incl. Hangul algorithm, paging, search, hash state). Inlined in the page; also `require`d by tests.
- `src/template.html` – UI (HTML/CSS/JS) with `/*__LIB__*/` and `/*__DATA__*/null` placeholders.
- `src/build.js` – builds `ucode.html` (repo root, not `src`) from the XML + template + lib.
- `src/test/` – `lib.test.js`, `parse-ucd.test.js` (unit; includes integrity checks on the real XML), `ui.test.js` (Playwright flows).
- `scratch/` is git-ignored; the XML is not in the repo. Nothing in `quarto/`, `docs/`, `README.md`, `releases.md` was touched.

## Commands (from the repo root)
```
node src/build.js                       # uses scratch/ucd.nounihan.grouped.xml; or: node src/build.js path/to.xml
node --test src/test/lib.test.js src/test/parse-ucd.test.js     # unit tests (no dependencies)
node --test src/test/ui.test.js         # UI tests; needs `playwright` + a browser, skipped otherwise; run build first
```
(Node ≥ 20. Pass a different XML location to the parser test with `UCD_XML=...`.)

## Attribution
A footer at the bottom of the main pane carries the Unicode copyright line from the data file ("© 2022 Unicode®, Inc.", trademark
sentence) and links to the Unicode Terms of Use / copyright page. Keep it if the data set is updated (and update the year/version
text in `src/template.html` to match the new file's header).

## App icon
`ucode.html` has a favicon and iOS touch icon: a gold magnifying glass inspecting the blue "UNi" tile from Unicode's logo
(`New_Unicode_logo.png`; only the tile is used, the wordmark is unreadable at icon size). The magnifier is drawn in code:
`src/make-icons.py` (Pillow, dev-only) composites it over `src/icons/source.png` and writes `icon-1024.png` + `icon-512.png` (square masters, for a project web site),
`icon-180.png` and `icon-32.png`; `--plain` produces the bare tile instead. `build.js` inlines the 32 and 180 px PNGs as
`data:` URIs so the app stays a single file, and omits an icon with a warning if its PNG is missing.
Note: the logo is Unicode's own mark (see the footer's trademark notice); check Unicode's logo-usage guidance before a
public release.

## Versioning
`node src/build.js` reads the first line of `version.txt` (repo root, owned by the user) and embeds it; the app shows it
discreetly (`v0.1.0`) at the right end of the top bar. If the file is missing the build warns and shows no version.
Rebuild after changing `version.txt`.

## Test status at end of session
38/38 passing (22 unit incl. real-data checks: 327 blocks, no overlapping entries, 149,186 graphic+format characters;
15 UI flows in Chromium).

## Decisions / things to know
- Data is embedded as JSON; ranges (CJK ideographs, Hangul, PUA…) stay as ranges and names are generated on demand;
  Hangul syllable names use the standard algorithm and are added to the search index at load (~11k entries).
- Fonts: system fonts only (a single file can't embed fonts covering all of Unicode). Characters with no installed font
  show as an empty box — expected, and noted on the page.
- Search finds ranged names via exact form (`CJK UNIFIED IDEOGRAPH-4E01`) or as one "range" result for loose text.
- The grouped XML has no NamesList data, so the PDF's informative annotations (cross-references, notes) and sub-headings
  are not shown. Unihan data (kDefinition, etc.) was excluded by choice, so CJK characters search by code point/name only.
- `ucode.html` is a generated 5.5 MB file; decide whether to commit it or git-ignore it and build on release.

## Ideas for next time
- Search by property (e.g. `gc:Sm`, `script:Grek`, `age:15.0`); filter results by block.
- Named sequences, standardized variants and CJK radicals are parsed out of the XML's reach today but present in it.
- Add NamesList.txt for chart-style annotations; add Unihan for CJK definitions.
