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
