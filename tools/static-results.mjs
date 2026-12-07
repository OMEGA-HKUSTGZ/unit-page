// Static HTML that index.html carries so the page still shows its results without
// JavaScript, built from the same data files the scripts draw from, so it cannot drift:
//   results      a summary table beside the radar   (assets/js/results-data.js)
//   paradigms    the Fig. 2 capability matrix        (assets/js/analysis-data.js)
//
//   node tools/static-results.mjs           print the blocks
//   node tools/static-results.mjs --write   replace the blocks in index.html
// tests/page-shape.test.mjs fails when index.html and the data disagree.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));

function load(file, name) {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(`${root}assets/js/${file}`, 'utf8'), sandbox);
  return sandbox.window[name];
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ordinal = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;

const TASKS = [
  ['reconstruction', 'Multi-view reconstruction'],
  ['pose', 'Camera pose'],
  ['videoDepth', 'Video depth'],
  ['monoDepth', 'Monocular depth'],
];

// Inside <noscript>: with JavaScript on, the radar is the view of these numbers.
function results(data = load('results-data.js', 'UNIT_RESULTS')) {
  const rows = [];
  for (const [key, name] of TASKS) {
    const spec = data[key];
    for (const cond of spec.conditions) {
      for (const group of cond.groups) {
        const ours = group.rows.find((r) => r.method === 'UniT');
        const others = group.rows.filter((r) => r.method !== 'UniT').sort((a, b) => a.rank - b.rank);
        const place = others.filter((r) => r.rank < ours.rank).length + 1;
        const setting = [cond.label, group.label && group.label.toLowerCase()].filter(Boolean).join(', ');
        rows.push(
          `                <tr><th scope="row">${esc(name)}</th><td>${esc(setting)}</td>` +
            `<td>${ours.rank} (${ordinal(place)} of ${group.rows.length})</td>` +
            `<td>${esc(others[0].method)}, ${others[0].rank}</td><td>${esc(spec.datasets.join(', '))}</td></tr>`,
        );
      }
    }
  }
  return [
    '<noscript>',
    '          <div class="static-results" tabindex="0" role="region" aria-label="Results summary">',
    '            <table>',
    '              <caption>UniT against the compared methods in Tables 3 to 6 of the paper: the paper’s average rank over three benchmarks and three metrics, where 1 is best.</caption>',
    '              <thead><tr><th scope="col">Task</th><th scope="col">Setting</th><th scope="col">UniT</th><th scope="col">Best other method</th><th scope="col">Benchmarks</th></tr></thead>',
    '              <tbody>',
    ...rows,
    '              </tbody>',
    '            </table>',
    '          </div>',
    '        </noscript>',
  ];
}

// Plain markup that assets/js/analysis.js would otherwise build (it skips a matrix that exists).
function paradigms(data = load('analysis-data.js', 'UNIT_ANALYSIS').paradigms) {
  const caps = data.capabilities;
  const rows = data.rows.map((r) => {
    const cells = r.has
      .map((on, j) => `<td${on ? ' class="is-on"' : ''}><span class="pm-mark" aria-label="${esc(caps[j])}: ${on ? 'yes' : 'no'}">${on ? '✓' : '×'}</span></td>`)
      .join('');
    return `                      <tr${r.ours ? ' class="is-ours"' : ''}><th class="pm-m" scope="row"><strong>${esc(r.name)}</strong><span>${esc(r.how)}</span></th>${cells}</tr>`;
  });
  return [
    '<table class="pm">',
    `                    <thead><tr><th class="pm-m"></th>${caps.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>`,
    '                    <tbody>',
    ...rows,
    '                    </tbody>',
    '                  </table>',
  ];
}

const BLOCKS = { results: [results, '        '], paradigms: [paradigms, '                  '] };
export const markers = (name) => [`<!-- static-${name}:start -->`, `<!-- static-${name}:end -->`];

export function buildBlock(name) {
  const [build, indent] = BLOCKS[name];
  const [start, end] = markers(name);
  return [start, `${indent}${build().join('\n')}`, `${indent}${end}`].join('\n');
}

export function currentBlock(html, name) {
  const [start, end] = markers(name);
  const a = html.indexOf(start);
  const b = html.indexOf(end);
  return a < 0 || b < a ? null : html.slice(a, b + end.length);
}

export const BLOCK_NAMES = Object.keys(BLOCKS);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = `${root}index.html`;
  let html = readFileSync(file, 'utf8');
  for (const name of BLOCK_NAMES) {
    const block = buildBlock(name);
    if (!process.argv.includes('--write')) { console.log(block); continue; }
    const old = currentBlock(html, name);
    if (!old) throw new Error(`index.html has no static-${name} block`);
    html = html.replace(old, () => block);
  }
  if (process.argv.includes('--write')) {
    writeFileSync(file, html);
    console.log('index.html static blocks updated');
  }
}
