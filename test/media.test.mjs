
import test from 'node:test';
import assert from 'node:assert/strict';
import { scanLocalFiles, preparedName } from '../public/media.js';
import { VIDEO_TARGETS } from '../public/social.js';
import { createServer } from '../server.mjs';

test('folder scan inventories types, sizes and relative paths without opening any source', () => {
  const original = { name: 'photo.JPG', type: '', size: 123, webkitRelativePath: 'Pictures/sub/photo.JPG' };
  const video = { name: 'clip.mov', type: 'application/octet-stream', size: 456 };
  const doc = { name: 'report.pdf', type: 'application/pdf' };
  const result = scanLocalFiles([original, video, doc]);
  assert.deepEqual(result.counts, { image: 1, video: 1, skipped: 1 });
  assert.equal(result.media[0].file, original);
  assert.equal(result.media[0].path, 'Pictures/sub/photo.JPG');
  assert.equal(result.media[1].kind, 'video');
  assert.equal(original.name, 'photo.JPG');
});

test('prepared names remain distinct and match the actual encoded format', () => {
  const t = { id: 'reel', w: 1080, h: 1920 };
  assert.equal(preparedName('photo.PNG', 'instagram', t, 'image/jpeg'), 'photo-prepared-instagram-reel-1080x1920.jpg');
  assert.equal(preparedName('test.MOV', 'instagram', t, 'video/mp4;codecs=avc1'), 'test-prepared-instagram-reel-1080x1920.mp4');
  assert.equal(preparedName('test.MOV', 'instagram', t, 'video/webm'), 'test-prepared-instagram-reel-1080x1920.webm');
  assert.equal(preparedName('photo.PNG', 'instagram', t, 'image/jpeg', 'contain'), 'photo-prepared-instagram-reel-1080x1920-fit.jpg');
  assert.equal(preparedName('photo.PNG', 'instagram', t, 'image/jpeg', 'cover'), 'photo-prepared-instagram-reel-1080x1920-fill.jpg');
  assert.notEqual(
    preparedName('photo.PNG', 'instagram', t, 'image/jpeg', 'contain'),
    preparedName('photo.PNG', 'instagram', t, 'image/jpeg', 'cover')
  );
});

test('video frames use even dimensions and unique preset IDs', () => {
  assert.equal(new Set(VIDEO_TARGETS.map(p => p.id)).size, VIDEO_TARGETS.length);
  for (const platform of VIDEO_TARGETS) {
    assert.equal(new Set(platform.types.map(t => t.id)).size, platform.types.length);
    for (const { w, h } of platform.types) assert.ok(w > 0 && h > 0 && w % 2 === 0 && h % 2 === 0);
  }
});

test('app serves Media Prep and an installable shell manifest with two real PNG icons', async t => {
  const server = createServer({ env: {} });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const home = await fetch(base + '/');
  assert.match(home.headers.get('content-security-policy'), /media-src 'self' blob:/);
  const html = await home.text();
  assert.match(html, /id="mediaFolder"[^>]*webkitdirectory/);
  assert.match(html, /rel="manifest"/);
  const manifest = await (await fetch(base + '/app.webmanifest')).json();
  assert.equal(manifest.display, 'standalone');
  for (const [i, n] of [192, 512].entries()) {
    const res = await fetch(new URL(manifest.icons[i].src, base + '/app.webmanifest')); // icons are manifest-relative
    const data = Buffer.from(await res.arrayBuffer());
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(data.readUInt32BE(16), n);
    assert.equal(data.readUInt32BE(20), n);
  }
  assert.equal((await fetch(base + '/media.js')).status, 200);
  assert.equal((await fetch(base + '/sw.js')).status, 200);
  // No root-absolute asset or API paths, so the app also works under a prefix like /primomemes/.
  assert.doesNotMatch(html, /(?:href|src)="\//);
  assert.doesNotMatch(await (await fetch(base + '/app.js')).text(), /register\('\//);
});
