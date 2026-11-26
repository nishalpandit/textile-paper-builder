import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = new URL('../', import.meta.url).pathname;
const outfile = `${root}.cache/loom-card-layout.cjs`;
await build({
  stdin: { contents: 'export { default as Workspace } from "./src/loom-shed/LoomShedWorkspace"; export * from "./src/loom-shed/loom-shed-model";',
    resolveDir: root, loader: 'tsx' },
  outfile, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/server'], loader: { '.css': 'empty' },
});
const m = require(outfile);
let state = m.addLoomRow(m.EMPTY_LOOM_SHED, 'Horizontal preview', 1, 1, 'horizontal');
state = m.addLoomRow(state, 'Vertical preview', 1, 1, 'vertical');
for (const row of state.rows) {
  const machine = row.machines[1];
  state = m.updateLoomMachine(state, row.id, machine.id, {
    ...machine, pannaCount: 3, status: 'running', beamLength: '1000', beamRemaining: '750', rpm: '450', fabricWidth: '56.5', picksPerInch: '72', warpColors: [
      { id: 'red', yarn: 'Cotton Red', color: '#ef3340', ends: '500' },
      { id: 'gold', yarn: 'Cotton Gold', color: '#ffd100', ends: '300' },
      { id: 'blue', yarn: 'Cotton Blue', color: '#0057b8', ends: '200' },
    ],
  });
  state = m.updateLoomMachine(state, row.id, row.machines[0].id, { ...row.machines[0], pannaCount: 2 });
}
state = m.addLoomLine(state, state.rows[1].id, 'Line 2', 1, 1, 'vertical');
for (const row of state.rows) {
  for (const machine of row.machines.filter(machine => machine.status === 'idle')) {
    assert.equal(machine.rpm, '200', 'New machines default to 200 RPM');
    assert.equal(machine.beamLength, '500', 'New beams default to 500 metres');
    assert.equal(machine.beamRemaining, '500', 'New beams start with 500 metres remaining');
  }
}
// Existing/explicitly cleared values remain unknown rather than being defaulted on read.
const cleared = state.rows[0].machines[0];
state = m.updateLoomMachine(state, state.rows[0].id, cleared.id, { ...cleared, beamLength: '', beamRemaining: '', rpm: '' });
const raw = JSON.stringify(state);
globalThis.localStorage = {
  getItem: key => key === m.loomShedKey ? raw : null,
  setItem() { throw new Error('Rendering cards must not write any saved data'); },
};
const html = renderToStaticMarkup(createElement(m.Workspace, { yarnNames: [] }));
const total = state.rows.reduce((sum, row) => sum + row.machines.length, 0);
const beams = state.rows.reduce((sum, row) => sum + row.machines.reduce((n, machine) => n + (machine.pannaCount ?? 1), 0), 0);
assert.equal((html.match(/class="ls-beam(?: is-empty)?"/g) ?? []).length, beams, 'Each machine draws exactly its selected number of beams');
assert.equal((html.match(/class="ls-loom-side l"/g) ?? []).length, total, 'Several beams share one machine frame, not separate machine drawings');
assert.match(html, /data-facing="up" data-pannas="2"/);
assert.match(html, /data-facing="down" data-pannas="3"/);
assert.match(html, /data-facing="left" data-pannas="2"/);
assert.match(html, /data-facing="right" data-pannas="3"/);
assert.match(html, /data-pannas="1"/, 'Machines without a stored count keep one beam');
assert.equal((html.match(/data-testid="button-loom-status-/g) ?? []).length, total);
assert.equal((html.match(/data-testid="button-loom-history-/g) ?? []).length, total);
assert.equal((html.match(/data-testid="loom-machine-/g) ?? []).length, total, 'Each machine renders in exactly one line');
assert.equal((html.match(/data-testid="loom-line-/g) ?? []).length, 3, 'Two departments contain three internal machine lines');
assert.equal((html.match(/data-testid="button-add-loom-row"/g) ?? []).length, 1, 'Top-level factory creation control retains its stable identity');
assert.match(html, /Create Factory starts a separate factory at M1/);
assert.doesNotMatch(html, /> Add row</);
assert.doesNotMatch(html, /Move machine|class="ls-move"/);
assert.match(html, /data-orientation="horizontal"/);
assert.match(html, /data-orientation="vertical"/);
assert.match(html, /Open status settings/);
assert.match(html, /Machine history for machine/);
assert.match(html, /Cotton Red 50%/);
assert.equal((html.match(/class="ls-machine-beam"/g) ?? []).length, total);
assert.doesNotMatch(html, />Beam Yarn</, 'Do not show the redundant Beam Yarn heading');
assert.equal((html.match(/>Warp \(m\)</g) ?? []).length, total);
assert.equal((html.match(/>RPM</g) ?? []).length, total);
assert.equal((html.match(/>D.A. Pick</g) ?? []).length, total);
assert.equal((html.match(/data-testid="input-loom-card-width-/g) ?? []).length, total, 'Every card has a directly editable Fabric Width');
assert.match(html, /aria-label="Fabric Width for machine 2"[^>]*value="56.5"\/><span>Fabric Width<\/span><\/label><span class="ls-machine-stat"[^>]*><strong>—<\/strong><span>D.A. Pick/,
  'Fabric Width appears immediately above D.A. Pick without moving the machine');
assert.equal((html.match(/data-testid="input-loom-card-rpm-/g) ?? []).length, total, 'Each card has a directly editable RPM input');
assert.doesNotMatch(html, /<button[^>]*class="ls-machine"/, 'Editable inputs must not be nested inside a button');
assert.match(html, /class="ls-machine-no">M2<\/span>[\s\S]*?Cotton Red 50%[\s\S]*?class="ls-machine-beam"[\s\S]*?<strong>750<\/strong>[\s\S]*?aria-label="RPM for machine 2"[^>]*value="450"/,
  'Yarn shares the number header; remaining warp and entered RPM are beside the illustration');
assert.match(html, /<strong>—<\/strong><span>D.A. Pick<\/span>/, 'D.A. Pick remains unassigned: do not assume it means picks per inch');
assert.match(html, /<strong>—<\/strong><span>Warp \(m\)<\/span>/, 'Unknown remaining length is a placeholder, not an invented zero');
assert.doesNotMatch(html, /750 m left/, 'Remaining length is not duplicated below the illustration');
const css = await readFile(`${root}src/loom-shed/loom-shed.css`, 'utf8');
assert.match(css, /\.ls-loom-wrap \{[^}]*grid-template-columns: minmax\(0, 1fr\)/,
  'Center the rotated 104px illustration in its actual 78px wrapper on both sides, not in an overflowing intrinsic grid track');
assert.match(css, /data-side="A"\].*ls-loom-wrap \{ justify-self: end;/);
assert.match(css, /data-side="B"\].*ls-loom-wrap \{ justify-self: start;/);
assert.match(css, /data-side="A"\].*ls-machine-beam \{ grid-area: 2 \/ 1;/, 'A details use the space behind the aisle-aligned machine');
assert.match(css, /data-side="B"\].*ls-machine-beam \{ grid-area: 2 \/ 2;/, 'B details mirror A without moving the illustration');
assert.match(css, /\.ls-lines \{[^}]*display: flex;[^}]*overflow-x: auto;/, 'Machine lines share a side-by-side scroller inside their department');
// A synthetic, read-only SSR fixture uses the real component and CSS for
// inexpensive screenshots without accessing a signed-in user's records.
await writeFile(`${root}.cache/loom-card-preview.html`,
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Loom card layout check</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f7fb}button{font-family:inherit;cursor:pointer}${css}</style><body>${html}</body></html>`);
console.log('PASS: real card markup has status/history buttons, no machine arrows, both orientations, multicolor proportions and aisle-edge alignment rules; rendering did not write data.');
