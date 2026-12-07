// Page-level rules that review keeps catching by hand. Run by tools/check.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BLOCK_NAMES, buildBlock, currentBlock } from '../tools/static-results.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(`${root}${p}`, 'utf8');
const html = read('index.html');

// three.js r128 from npm three@0.128.0, byte-identical to the cdnjs and jsDelivr copies the
// page used to load. A different file means a different version: update these on purpose.
const VENDOR = {
  'assets/js/vendor/three-r128.min.js': '9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2',
  'assets/js/vendor/OrbitControls-r128.js': '02bb4ade710f3e607329e37a21f098bc3ac70eb6e33daf8a65e79f4db785e7b2',
};

test('vendored three.js files are the pinned r128 builds', () => {
  for (const [file, sha] of Object.entries(VENDOR)) {
    assert.equal(createHash('sha256').update(readFileSync(`${root}${file}`)).digest('hex'), sha, file);
  }
  assert.ok(statSync(`${root}assets/js/vendor/three-LICENSE.txt`).size > 0);
});

test('no script comes from another host', () => {
  for (const [, src] of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) assert.ok(!/^(https?:)?\/\//.test(src), src);
  const viewer = read('assets/js/viewer.js');
  const deps = viewer.match(/DEMO_DEPENDENCY_SCRIPTS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(deps, 'viewer.js lists DEMO_DEPENDENCY_SCRIPTS');
  assert.ok(!/https?:\/\//.test(deps[1]), 'viewer dependencies are served by the page itself');
});

test('the head script runs before the stylesheet, and the header links to the Chinese site', () => {
  const head = html.indexOf('assets/js/omega-head.js');
  assert.ok(head > 0 && head < html.indexOf('rel="stylesheet"'));
  assert.match(html, /<a class="lang-link" href="\.\.\/\.\.\/zh-CN\/projects\/#unit" lang="zh-CN" hreflang="zh-CN"[^>]*>中文<\/a>/);
});

test('static results match the data files', () => {
  for (const name of BLOCK_NAMES) {
    assert.equal(currentBlock(html, name), buildBlock(name), `run: node tools/static-results.mjs --write (${name})`);
  }
});

test('the intro video does not autoplay from markup and has a small rendition', () => {
  const video = html.match(/<video\s+class="intro-video"[\s\S]*?><\/video>/)?.[0];
  assert.ok(video);
  assert.ok(!/\sautoplay\b/.test(video), 'autoplay is decided in main.js');
  assert.match(video, /preload="none"/);
  const small = video.match(/data-src-small="([^"?]+)/)?.[1];
  assert.ok(small);
  assert.ok(statSync(`${root}${small}`).size < 1_000_000, `${small} stays under 1 MB`);
});
