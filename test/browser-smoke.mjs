
import assert from 'node:assert/strict';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import * as fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server.mjs';

const edge = process.env.PRIMO_EDGE || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
].find(existsSync);
assert.ok(edge, 'Set PRIMO_EDGE to your Chromium executable');
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'primo-media-smoke-'));
const folder = path.join(root, 'fixtures'), downloads = path.join(root, 'downloads');
let edgeProc, sock, server;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, why, timeout = 18000) {
  for (const end = Date.now() + timeout; Date.now() < end; ) {
    const result = await fn();
    if (result) return result;
    await sleep(120);
  }
  throw new Error('Timed out: ' + why);
}
try {
  await fs.mkdir(folder);
  await fs.mkdir(downloads);
  const png = path.join(folder, 'photo.png'), movie = path.join(folder, 'movie.mp4');
  await fs.copyFile(new URL('../public/icon-192.png', import.meta.url), png);
  await fs.writeFile(path.join(folder, 'skip.txt'), 'Not media');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=20',
    '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '2.2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', movie], { windowsHide: true });
  const originals = await Promise.all([fs.readFile(png), fs.readFile(movie)]);
  server = createServer({ env: {}, dataDir: path.join(root, 'styles') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const profile = path.join(root, 'profile');
  edgeProc = spawn(edge, ['--headless=new', '--no-first-run', '--disable-background-networking', '--disable-gpu',
    '--user-data-dir=' + profile, '--remote-debugging-port=0', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  edgeProc.on('error', err => { console.error(err.message); });
  const port = await until(async () => {
    try { return (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]; }
    catch { return null; }
  }, 'Edge starts');
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  sock = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  const callbacks = new Map(), posts = [];
  sock.addEventListener('message', e => {
    const response = JSON.parse(e.data);
    if (response.method === 'Network.requestWillBeSent' && response.params.request.method !== 'GET')
      posts.push(response.params.request.url);
    if (response.method === 'Runtime.exceptionThrown') console.error(response.params.exceptionDetails.exception?.description);
    if (!response.id) return;
    callbacks.get(response.id)?.(response);
    callbacks.delete(response.id);
  });
  await new Promise((resolve, reject) => {
    sock.addEventListener('open', resolve, { once: true });
    sock.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { callbacks.delete(id); reject(new Error('CDP timeout: ' + method)); }, 12000);
    callbacks.set(id, result => {
      clearTimeout(timer);
      if (result.error) reject(new Error(method + ': ' + result.error.message));
      else resolve(result.result);
    });
    sock.send(JSON.stringify({ id, method, params }));
  });
  const js = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: expression.startsWith("document.getElementById") });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const click = id => js('document.getElementById("' + id + '").click()');
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  await send('Page.navigate', { url });
  await until(() => js('document.readyState === "complete" && !!document.getElementById("mediaFolder")'), 'page loads');
  assert.ok(await js('!document.querySelector("#view-studio").hidden'));
  const capture = process.env.PRIMO_CAPTURE_DIR;
  if (capture) await fs.mkdir(capture, { recursive: true });
  const setWidth = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const snapshot = async name => {
    if (!capture) return;
    await sleep(265);
    const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    await fs.writeFile(path.join(capture, name), Buffer.from(data, 'base64'));
  };
  await setWidth(1440, 1040);
  assert.ok(await js('document.querySelector("#tab-studio").getAttribute("aria-selected")==="true"'));
  await snapshot('PrimoMEMEs-desktop.png');
  await js('document.querySelector("#tab-studio").focus()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight' });
  assert.equal(await js('document.activeElement.id'), 'tab-snatch');
  assert.ok(await js('!document.querySelector("#view-snatch").hidden && document.querySelector("#tab-snatch").getAttribute("aria-selected")==="true"'));
  for (const width of [320, 390, 768]) {
    await setWidth(width, 844);
    for (const name of ['studio', 'snatch', 'library', 'media', 'howto']) {
      await click('tab-' + name);
      await sleep(35);
      const layout = await js('({width:innerWidth, scroll:document.documentElement.scrollWidth, visible:[...document.querySelectorAll(".view:not([hidden])")].map(el=>el.id)})');
      assert.ok(layout.scroll <= layout.width + 1, name + ' overflows at ' + width + 'px: ' + JSON.stringify(layout));
      assert.deepEqual(layout.visible, ['view-' + name]);
    }
  }
  await setWidth(390, 844);
  await click('tab-media');
  await js('scrollTo(0,0)');
  await js('document.activeElement.blur()');
  await snapshot('PrimoMEMEs-mobile.png');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await js('getComputedStyle(document.querySelector("#view-media")).animationName'), 'none');
  await send('Emulation.setEmulatedMedia', { features: [] });
  await setWidth(1440, 1040);
  console.log('Workspace layout and keyboard navigation passed at 320, 390, 768 and 1440px.');

  await js('document.querySelector("[data-view=media]").click()');
  const { root: { nodeId } } = await send('DOM.getDocument');
  const input = await send('DOM.querySelector', { nodeId, selector: '#mediaFolder' });

  await send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [folder] });
  if (!await js('document.querySelector("#mediaFolder").files.length')) {
    // Some headless builds do not enumerate CDP-supplied directories on Windows.
    // Feed the real file input the same synthetic FileList a folder picker returns.
    const fixtures = [
      ['photo.png', 'image/png', originals[0].toString('base64')],
      ['movie.mp4', 'video/mp4', originals[1].toString('base64')],
      ['skip.txt', 'text/plain', 'c2tpcA==']
    ];
    await js('(()=>{const input=document.querySelector("#mediaFolder"),transfer=new DataTransfer();for(const [name,mime,base64] of ' +
      JSON.stringify(fixtures) + ') {const file=new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],name,{type:mime});' +
      'Object.defineProperty(file,"webkitRelativePath",{value:"samples/"+name});transfer.items.add(file);}' +
      'input.files=transfer.files;input.dispatchEvent(new Event("change"));})()');
  }
  await until(async () => {
    const actual = await js('({files:document.querySelector("#mediaFolder").files.length, hook:!!document.querySelector("#mediaFolder").onchange, status:document.querySelector("#mediaInventory").textContent})');
    if (actual.files && actual.hook && !actual.status.includes('1 images, 1 videos'))
      await js('document.querySelector("#mediaFolder").dispatchEvent(new Event("change"))');
    return actual.status.includes('1 images, 1 videos') && actual.status;
  }, 'folder inventory');

  assert.ok(await js('document.querySelector("#mediaWork").hidden'));
  async function choose(pattern) {
    await js('(()=>{const s=document.querySelector("#mediaFiles"); s.value=[...s.options].find(o=>o.textContent.includes(' +
      JSON.stringify(pattern) + ')).value;s.dispatchEvent(new Event("change"));})()');
    await until(() => js('!document.querySelector("#mediaPrepare").disabled'), 'original loads');
  }
  async function exported(kind) {
    const info = await until(async () => {
      const value = await js('({finished:!document.querySelector("#mediaPrepare").disabled, disabled:document.querySelector("#mediaDownload").disabled, status:document.querySelector("#mediaStatus").textContent})');
      if (!value.finished) return false;
      assert.equal(value.disabled, false, value.status);
      return value;
    }, kind + ' preparation');
    await until(() => js(kind === 'photo' ? 'document.querySelector("#mediaCopy img")?.naturalWidth > 0'
      : 'document.querySelector("#mediaCopy video")?.readyState >= 1'), kind + ' prepared copy opens');
    await click('mediaDownload');
    const file = await until(async () => (await fs.readdir(downloads)).find(name => name.startsWith(kind + '-prepared-') && !name.endsWith('.crdownload')), kind + ' download');
    return path.join(downloads, file);
  }
  await choose('photo.png');
  await click('mediaPrepare');
  const photoCopy = await exported('photo');
  await js('scrollTo(0, Math.max(0, document.getElementById("view-media").offsetTop - 24))');
  await snapshot('PrimoMEMEs-media-workflow.png');

  assert.match(path.basename(photoCopy), /^photo-prepared-x-landscape-1600x900\.png$/);
  const resized = await fs.readFile(photoCopy);
  assert.equal(resized.readUInt32BE(16), 1600);
  assert.equal(resized.readUInt32BE(20), 900);
  await choose('movie.mp4');
  await js('(()=>{const p=document.querySelector("#mediaPlatform");p.value="youtube";p.dispatchEvent(new Event("change"));const t=document.querySelector("#mediaType");t.value="standard";t.dispatchEvent(new Event("change"));})()');
  await click('mediaPrepare');
  const videoCopy = await exported('movie');
  const tracks = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', videoCopy], { encoding: 'utf8', windowsHide: true })).streams;
  const picture = tracks.find(t => t.codec_type === 'video');
  assert.deepEqual([picture.width, picture.height], [1920, 1080]);
  assert.ok(tracks.some(t => t.codec_type === 'audio'), 'prepared video retains an audio track');

  const volume = spawnSync('ffmpeg', ['-hide_banner', '-i', videoCopy, '-af', 'volumedetect', '-vn', '-f', 'null', 'NUL'],
    { encoding: 'utf8', windowsHide: true });
  assert.equal(volume.status, 0, volume.stderr);
  const peak = Number(volume.stderr.match(/max_volume: (-?[\d.]+) dB/)?.[1]);
  assert.ok(peak > -45, 'prepared video has audible test audio; peak was ' + peak);
  assert.deepEqual(await fs.readFile(png), originals[0]);
  assert.deepEqual(await fs.readFile(movie), originals[1]);
  assert.deepEqual(posts, [], 'Media Prep sends no POST requests');
  await until(() => js('!!navigator.serviceWorker.controller'), 'service worker controls page');
  await js('caches.open("primomemes-shell-v1").then(c=>c.keys()).then(keys=>keys.every(r=>!new URL(r.url).pathname.startsWith("/api")))').then(assert.ok);
  await new Promise(resolve => server.close(resolve));
  server = null;
  await send('Page.navigate', { url });
  await until(() => js('document.readyState === "complete" && !!document.querySelector("[data-view=media]")'), 'cached app opens after server stops');
  await js('document.querySelector("[data-view=media]").click()');
  assert.ok(await js('!document.querySelector("#view-media").hidden'));
  console.log('Browser smoke passed: folder inventory, image and video preview/download with audio, untouched originals, no upload, and offline app shell.');
} finally {
  sock?.close();
  if (edgeProc && edgeProc.exitCode === null) {
    edgeProc.kill();
    await Promise.race([new Promise(resolve => edgeProc.once('exit', resolve)), sleep(1800)]);
  }
  server?.closeAllConnections();
  server?.close();
  const safeParent = await fs.realpath(os.tmpdir());
  const safeRoot = await fs.realpath(root).catch(() => null);
  if (safeRoot && path.dirname(safeRoot) === safeParent && path.basename(safeRoot).startsWith('primo-media-smoke-')) {
    await fs.rm(safeRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 }).catch(() => {});
  }
}
