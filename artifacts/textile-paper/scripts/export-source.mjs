import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const staging = path.resolve(root, '../../generated-artifacts/textile-paper-source');
const output = path.join(root, 'public/downloads/textile-paper-source.zip');
rmSync(staging, { recursive: true, force: true });
mkdirSync(path.join(staging, 'src'), { recursive: true });
mkdirSync(path.dirname(output), { recursive: true });
cpSync(path.join(root, 'src/WeftDetailsDialog.tsx'), path.join(staging, 'src/WeftDetailsDialog.tsx'));
for (const file of ['DesignFiles.tsx', 'design-files.css', 'design-files-client.ts', 'account-storage.ts', 'workspace-dock.ts']) {
  cpSync(path.join(root, 'src', file), path.join(staging, 'src', file));
}
for (const file of ['TitleDetailsDialog.tsx', 'WarpDetailsDialog.tsx', 'shared-heading.ts', 'weft-one-defaults.ts', 'App.tsx', 'PaperDeck.tsx', 'PaperChoices.tsx', 'paper-template-preferences.ts', 'paper-quality-names.ts', 'shared-warp.ts', 'PaperThumbnail.tsx', 'PaperDeleteDialog.tsx', 'PaperEditorViewport.tsx', 'workspace-zoom.tsx', 'WorkspaceZoomSurface.tsx', 'paper-deck.css', 'paper-workspace.ts', 'sheet-types.ts', 'index.css', 'cell-formatting.tsx', 'cell-formatting.css', 'YarnLibrary.tsx', 'YarnDeleteDialog.tsx', 'ResetSheetDialog.tsx', 'FillGuide.tsx', 'fill-guide-steps.ts', 'fill-guide.css', 'ResizableSwatch.tsx', 'resizable-swatch.css', 'yarn-library.css', 'yarn-library-store.ts', 'weft-calculations.ts', 'warp-calculations.ts', 'wpm-calculations.ts', 'spreadsheet-navigation.ts']) {
  cpSync(path.join(root, 'src', file), path.join(staging, 'src', file));
}
const packages = ['react', 'react-dom', 'lucide-react', '@radix-ui/react-alert-dialog', 'vite', '@vitejs/plugin-react',
  'tailwindcss', '@tailwindcss/vite', '@tailwindcss/typography', 'tw-animate-css', '@clerk/themes'];
const dependencies = Object.fromEntries(packages.map((name) => [
  name, JSON.parse(readFileSync(path.join(root, 'node_modules', name, 'package.json'), 'utf8')).version,
]));
writeFileSync(path.join(staging, 'package.json'), JSON.stringify({
  name: 'textile-paper-builder', version: '1.0.0', private: true, type: 'module',
  scripts: { dev: 'vite --host 0.0.0.0', build: 'vite build', preview: 'vite preview' },
  dependencies,
}, null, 2));
writeFileSync(path.join(staging, 'index.html'), '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Textile Paper Builder</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>');
writeFileSync(path.join(staging, 'src/main.tsx'), "import {createRoot} from 'react-dom/client';\nimport App from './App';\nimport './index.css';\ncreateRoot(document.getElementById('root')!).render(<App/>);\n");
writeFileSync(path.join(staging, 'vite.config.js'), "import {defineConfig} from 'vite';\nimport react from '@vitejs/plugin-react';\nimport tailwindcss from '@tailwindcss/vite';\nexport default defineConfig({plugins:[react(),tailwindcss()],server:{host:'0.0.0.0'}});\n");
writeFileSync(path.join(staging, 'README.md'), `# Textile Paper Builder

1. Install Node.js 20.19+ or 22.12+.
2. Open this folder in VS Code.
3. In the terminal run: npm install
4. Run: npm run dev
5. Open the localhost URL shown in the terminal.

The paper values are editable in place. The first entered Width, Warp rows,
Selvedge and Lino information form a
shared base for all Weft categories and new papers. Updating that source fills
inherited papers; editing Warp on another paper makes its Warp independent.
Existing filled Warp charts are preserved. Reset affects only the current paper.
Main heading edits stay local until Apply Title is confirmed. Apply Title replaces
main headings across all saved 1-12 Weft papers and sets the future-paper default.
Reset Title clears only this paper or all papers plus the shared default, as chosen.
Design No., Quality names, Warp, Weft, images and formatting are not changed.
Design numbers and images are never shared.
Private design-file attachments require the original app's authenticated API server,
PostgreSQL and App Storage; these services are not part of the standalone frontend ZIP.
New papers in each 1-12 Weft quality reuse
that quality's first yarn, Denier, row label, wastage, and Weft cell fill/text colors.
Colors follow the corresponding new rows and stay independently editable.
Reset Weft Details and Apply Weft Details are next to the title actions. They
operate only within the current Weft-count quality. Apply replaces the Weft
setup on saved same-count papers and future defaults; Reset offers this paper
or all same-count papers/defaults. CARD and Design Height remain design-specific.
On Loom Pick defaults to the first Weft row's calculated R x P
(that row's CARD / Design Height). Users can edit it manually for that design;
the override persists until cleared, which restores automatic calculation.
New papers never inherit another design's manual On Loom Pick override.
Weft CARD, calculated R x P/W.P/M and Design Height start blank on the new paper.
Existing designs stay untouched and all inherited inputs remain editable.
Empty Design Height and Weft CARD inputs show a small red segment moving outside
the field. It disappears when filled, respects reduced motion, and never prints.
Warp rows are numbered above a fixed Selvedge
label and editable yarn-name row. Click the blue box to upload JPG/PNG/BMP.
Right-click any table cell or total to change its fill and text color. Custom colors,
No Fill, and restoring the cell's original colors are supported. Formatting is saved
in this browser and included when printing (enable background graphics).
Print / PDF opens the browser's print dialog. Enable background graphics.
Sidebar Zoom has minus/plus buttons, a percentage slider and Fit screen. It controls
the paper, Sales workspace and paper chooser, not navigation or print size.
Cambria is used when installed on your computer; otherwise the browser uses a serif fallback.
Choose a production paper before editing. All papers 1-12 are selected by default.
Choose papers lets you tick individual Weft counts (for example, only
1 and 4) and Apply. This browser remembers your selection. Cancel leaves it
unchanged; hiding a category never deletes its saved designs.
Type a Quality name above any Weft number. Each category has its own name,
automatically saved in this browser, even when the category is hidden.
The category name supplies an uppercase default Design number/title for new
papers and older untitled papers when opened. You can edit or clear that title
independently; changing a quality name never replaces an already entered title.
Selecting a Weft opens the large editor immediately, with that Weft's
vertical paper list on the right. Its newest existing design opens; if none exists,
a blank design with that many Weft rows is created. New paper, above the main
paper at the top-left, creates a separate
paper. Saved papers are listed newest-created first. Opening or editing an old
design does not change its creation order. Back to papers returns directly to
the default horizontal view; there is no intermediate list-only screen.
Each saved paper has a small Delete icon. Confirm in the dialog to remove only
that paper; Cancel leaves it unchanged. Deleting the open paper opens the next
paper of that Weft, or returns to the chooser if none remains. Other designs and
the Yarn Library are not deleted.
Your designs are saved in this browser's local storage, not shared across devices.
Existing filled production sheets are retained in the design history.
Weft row labels are editable text: use numbers, letters (A/B), or grouped labels
such as 1/2/3. Labels are saved with each row and included in printing/PDF.
Existing sheets without custom labels keep their original sequential numbers.
Sales includes a Yarn Library: add, edit, search, and delete yarns, with Denier
before the yarn name, Rate (INR/kg)
and GST percentage. Total Rate (INR/kg) is calculated as Rate * (1 + GST / 100)
and rounded to 2 decimal places. Rate accepts 0 to 1,000,000,000 and GST accepts
0 to 100, each with up to 2 decimal places. Use 0 GST for no tax.
Older name-only library entries keep their IDs and names and show "Not set" for
prices; editing or saving an unrelated yarn does not invent missing prices.
Clear both price fields when editing to leave a yarn unpriced.
Existing browser-local library data remains under the same storage key.
The same yarn name can be saved with different Denier values. Only the same
name and Denier combination is considered a duplicate (also when editing).
Designer suggestions distinguish same-name variants by Denier. Selecting a
variant fills its plain name and its Denier separately, without adding the
suggestion suffix to the production sheet. Typing an ambiguous name alone
does not silently choose the first variant.
Denier is a positive number with up to 2 decimals, required for new yarns.
Existing yarns without Denier keep their names and pricing and show "Not set".
Edit them to fill in Denier; no Denier is inferred from their name.
Designer warp/weft yarn inputs suggest the saved names as you type. When a name
has multiple Denier entries, its suggestions include the Denier to distinguish them.
The same yarn name may be saved at different Denier values. Selecting
an exact library suggestion also fills its Denier in the same row. An entry with no
Denier clears that row's old Denier rather than retaining an unrelated value.
Partial or custom names keep the row's existing Denier; Denier remains manually editable.
You can also type a name not in the library. Renaming or deleting a library item does not
change names already entered on a production sheet. Library names are saved
separately in this browser; resetting the production sheet does not delete them.
This is browser-local storage, not a shared multi-user or cross-device library.
The Yarn Library stores Denier, Rate per kg and GST percentage, and calculates
Total Rate as rate plus GST, rounded to the nearest paisa. Choosing a matching
library suggestion in a Designer Warp or Weft cell fills its Denier. Yarn names saved
before these fields were introduced are preserved; new fields start blank.

WEFT R x P is the average pick count per inch: CARD divided by DESIGN HIGHT.
Changing CARD or DESIGN HIGHT recalculates R x P and Weft weight automatically.
The first Warp CARD is WIDTH multiplied by the first Warp row's R × P; changing
either input recalculates it. Clear a manual CARD override to restore the formula.
Editing Warp R x P recalculates its CARD.
Inside the production chart, Enter and arrow keys move between editable cells;
left/right arrows retain normal cursor movement while editing text.

Calculation notes:
- Warp is unchanged: CARD defaults to R x P multiplied by WIDTH unless manually overridden.
- Weft CARD is entered by the user; DESIGN HIGHT is in inches.
- Weft R x P is read-only Average Pick = CARD / DESIGN HIGHT.
- Weft W.P/M = Average Pick * Denier * WIDTH * (1 + Weft Wastage% / 100) / 9000000.
- Weft Wastage is editable and defaults to 10% (factor 1.10); 0% is supported.
- Blank/invalid inputs and zero Design Height do not produce Infinity or fake weights.
- Row weights display 3 decimals; totals use full calculation precision.
- Legacy implicit Weft Cards are resolved once from their saved Pick and height.
- R x P and CARD totals include weft rows.
- W.P/M total includes warp and weft rows.
- Warp W.P/M retains its existing fixed 10% weightage, clearable manual
  overrides and automatic recalculation when a Warp input changes.
- Existing manual reference total/weight overrides remain editable and explicitly labelled.
  Changing Weft Card, Denier, yarn, height, Width or Wastage switches to automatic totals.
  New/reset sheets use automatic totals. Changing meters recalculates weight.
`);
rmSync(output, { force: true });
execFileSync('zip', ['-qr', output, '.'], { cwd: staging });
console.log(output);
