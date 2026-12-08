import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PRESETS, getPreset, presetSummaries } from '../src/presets.mjs';
import { validateStyle, composeMemePrompt } from '../src/forensic.mjs';
import { createServer } from '../server.mjs';

test('every preset is a valid, warning-free style with editor defaults', () => {
  assert.ok(PRESETS.length >= 5);
  for (const p of PRESETS) {
    const r = validateStyle(p.style);
    assert.equal(r.ok, true, `${p.id}: ${r.errors.join('; ')}`);
    assert.deepEqual(r.warnings, [], `${p.id}: ${r.warnings.join('; ')}`);
    assert.match(p.id, /^preset-[a-z0-9-]+$/);
    for (const k of ['textColor', 'strokeColor', 'background']) assert.match(p.editor[k], /^#[0-9A-F]{6}$/i, `${p.id}.${k}`);
    assert.ok(composeMemePrompt(p.style, { subject: 'x' }).startsWith('STYLE: '));
  }
  assert.equal(getPreset('preset-classic-meme').editor.font, 'Impact');
  assert.equal(getPreset('nope'), null);
  assert.equal(presetSummaries()[0].preset, true);
});

test('server serves presets first, protects them, and composes from them', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'memes-srv-'));
  const srv = createServer({ env: {}, dataDir });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;

  const list = await (await fetch(`${base}/api/styles`)).json();
  assert.equal(list.styles[0].id, 'preset-classic-meme');
  assert.equal(list.styles.filter((s) => s.preset).length, PRESETS.length);

  const one = await (await fetch(`${base}/api/styles/preset-neon-night`)).json();
  assert.equal(one.record.name, 'Neon Night');
  assert.equal(one.record.editor.textColor, '#00E5FF');

  assert.equal((await fetch(`${base}/api/styles/preset-neon-night`, { method: 'DELETE' })).status, 403);

  const c = await (await fetch(`${base}/api/compose`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ styleId: 'preset-retro-newsprint', subject: 'cat editor' }) })).json();
  assert.match(c.prompt, /cat editor/);
  assert.match(c.prompt, /#C8102E/);

  for (const f of ['/', '/studio.js', '/app.js', '/app.css']) assert.equal((await fetch(base + f)).status, 200, f);
  const html = await (await fetch(base + '/')).text();
  assert.match(html, /PrimoMEMEs/);
  assert.match(html, /@nilknarf1972/);
  const ver = await (await fetch(`${base}/api/version`)).json();
  assert.ok(ver.build);
});

import { SOCIAL, FIT_MODES, getTarget, fitRect, composeUrl, fileName } from '../public/social.js';

test('social targets cover the asked-for platforms with sane specs', () => {
  const ids = SOCIAL.map((p) => p.id);
  for (const want of ['x', 'instagram', 'truth', 'facebook', 'tiktok']) assert.ok(ids.includes(want), want);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of SOCIAL) {
    assert.match(p.url, /^https:\/\//);
    assert.ok(p.types.length >= 1, p.id);
    for (const t of p.types) {
      assert.ok(t.w >= 500 && t.w <= 2048 && t.h >= 500 && t.h <= 2048, `${p.id}.${t.id}`);
      assert.ok(['image/png', 'image/jpeg'].includes(t.format));
      assert.ok(t.maxMB > 0 && t.maxMB <= 20);
    }
  }
  assert.deepEqual([getTarget('x', 'landscape').type.w, getTarget('x', 'landscape').type.h], [1600, 900]);
  assert.deepEqual([getTarget('instagram', 'portrait').type.w, getTarget('instagram', 'portrait').type.h], [1080, 1350]);
  assert.deepEqual([getTarget('tiktok').type.w, getTarget('tiktok').type.h], [1080, 1920]);
  assert.equal(getTarget('x', 'nope').type.id, 'landscape');
  assert.equal(getTarget('myspace'), null);
  assert.equal(FIT_MODES.length, 3);
});

test('fitRect contains or covers and stays centered', () => {
  const c = fitRect(2000, 1000, 1080, 1080, 'contain');
  assert.equal(Math.round(c.w), 1080);
  assert.equal(Math.round(c.h), 540);
  assert.equal(Math.round(c.y), 270);
  const v = fitRect(2000, 1000, 1080, 1080, 'cover');
  assert.equal(Math.round(v.h), 1080);
  assert.equal(Math.round(v.w), 2160);
  assert.equal(Math.round(v.x), -540);
});

test('composeUrl puts the caption only where the platform supports it', () => {
  assert.equal(composeUrl('x', 'hi there #meme'), 'https://x.com/intent/post?text=hi+there+%23meme');
  assert.match(composeUrl('bluesky', 'yo'), /^https:\/\/bsky\.app\/intent\/compose\?text=yo$/);
  assert.equal(composeUrl('instagram', 'ignored'), 'https://www.instagram.com/');
  assert.equal(composeUrl('x', '   '), 'https://x.com/intent/post');
  assert.equal(composeUrl('nope', 'x'), null);
  assert.equal(fileName('x', getTarget('x', 'landscape').type, '20261129-1700'), 'primomemes-x-landscape-1600x900-20261129-1700.png');
});

test('same-minute Fit and Fill social exports generate distinct filenames across X, Instagram, and TikTok', () => {
  const stamp = '20261208-1336';
  for (const [platform, typeId] of [['x', 'landscape'], ['instagram', 'portrait'], ['tiktok', 'photo']]) {
    const t = getTarget(platform, typeId).type;
    const fitBlur = fileName(platform, t, stamp, 'blur');
    const fitColor = fileName(platform, t, stamp, 'color');
    const fillCover = fileName(platform, t, stamp, 'cover');
    assert.equal(new Set([fitBlur, fitColor, fillCover]).size, 3, `${platform} Fit/Fill names must not collide`);
    assert.match(fitBlur, /-fit-blur-/);
    assert.match(fitColor, /-fit-color-/);
    assert.match(fillCover, /-fill-/);
  }
});
