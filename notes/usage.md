# Using ucode

Open `ucode.html` (in the repository root) in any modern browser. No server or internet connection is needed.

## Browsing code charts
- Pick a block from the **Blocks** list on the left (grouped by plane). Use the filter box to narrow it by name or starting code point.
- Each block is shown as a 16-column table. The row label plus the column digit gives the code point (row `00C`, column `0` is U+00C0).
- **Prev / Next** step through the blocks in order. Very large blocks (CJK, Hangul, private use, …) are split into pages of 256 code points; use the page box or Prev/Next to move through them.
- Click any cell to select it and see its details below the table: name, aliases, category, script, age, bidi class, decomposition, case mappings, numeric value, UTF-8/UTF-16 bytes and HTML escapes. Links in the details (e.g. a decomposition) jump to that character. **Copy character** copies it to the clipboard.

## Searching
- Type in the search box at the top. You can search by:
  - **name or alias**: `grave`, `snowman`, `capital letter a`, `nul` (all words must match, any order, case-insensitive)
  - **code point**: `U+1F600`, `0x263A`, or 4–6 hex digits such as `00C0`
  - **the character itself**: paste `À`
- Matches appear under **Results**. Click one to open its block with that character highlighted. The search stays active, so you can click other results in turn. Press **Enter** to open the first match; the **×** button or **Esc** clears the search.
- Long result lists show 100 at a time; use **Show more**.

## Colors
- Cell tints show the general category: letter (cream), mark (blue), number (green), punctuation (yellow), symbol (lavender), separator (grey), control/format/private use (darker grey).
- Diagonal hatching marks unassigned or reserved code points.
- The red cell is the current selection; its row and column labels are red too.

## Keyboard
| Key | Action |
|---|---|
| Arrow keys | Move the selected cell |
| PgUp / PgDn | Previous / next page (or block) |
| `/` | Focus the search box |
| Esc | Clear the search (while in the box) |

## Links and bookmarks
The address bar tracks what you are viewing (e.g. `#cp=00C0`, `#q=grave&cp=00C0`), so Back/Forward work and you can bookmark or share a specific character.

## Good to know
- Glyphs come from fonts installed on your computer. An empty box means none of them has that character.
- Data is the Unicode 15.0.0 character database, without Unihan, so CJK ideographs are found by code point or name only.
