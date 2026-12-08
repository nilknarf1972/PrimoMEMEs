
import { SOCIAL, VIDEO_TARGETS, fitRect, fitModeTag } from './social.js';

const imageExt = /\.(jpe?g|png|gif|webp|avif|bmp|heic|heif|tiff?)$/i;
const videoExt = /\.(mp4|m4v|mov|webm|ogv|avi|mkv|mpeg|mpg|3gp)$/i;
const limit = 250;
const maxSeconds = 180;
const $ = id => document.getElementById(id);

export function scanLocalFiles(files) {
  const media = [], counts = { image: 0, video: 0, skipped: 0 };
  for (const file of files) {
    const kind = file.type?.startsWith('image/') || imageExt.test(file.name) ? 'image'
      : file.type?.startsWith('video/') || videoExt.test(file.name) ? 'video' : null;
    if (!kind) { counts.skipped++; continue; }
    media.push({ file, kind, path: file.webkitRelativePath || file.name });
    counts[kind]++;
  }
  return { media, counts };
}

export function preparedName(name, platform, target, mime, fitMode = '') {
  const stem = name.replace(/\.[^./\\]+$/, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .trim().replace(/[. ]+$/, '').slice(0, 90) || 'media';
  const ext = mime.startsWith('video/mp4') ? 'mp4' : mime.startsWith('video/') ? 'webm'
    : mime === 'image/png' ? 'png' : 'jpg';
  const mode = fitModeTag(fitMode);
  return stem + '-prepared-' + platform + '-' + target.id + '-' + target.w + 'x' + target.h + (mode ? '-' + mode : '') + '.' + ext;
}

const bytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const dims = (w, h) => w + ' × ' + h;
const option = (value, label) => new Option(label, value);
const canvasFor = ({ w, h }) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const abortError = () => new DOMException('Preparation cancelled.', 'AbortError');

function paint(ctx, source, sw, sh, target, fit) {
  const r = fitRect(sw, sh, target.w, target.h, fit);
  ctx.fillStyle = '#171717';
  ctx.fillRect(0, 0, target.w, target.h);
  ctx.drawImage(source, r.x, r.y, r.w, r.h);
}

function ready(el, event, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      el.removeEventListener(event, loaded);
      el.removeEventListener('error', failed);
      signal?.removeEventListener('abort', aborted);
      clearTimeout(timer);
    };
    const loaded = () => { cleanup(); resolve(); };
    const failed = () => { cleanup(); reject(new Error('This browser cannot open this file. Try an ordinary JPG, PNG, MP4 or WebM.')); };
    const aborted = () => { cleanup(); reject(abortError()); };
    const timer = setTimeout(failed, 15000);
    signal?.addEventListener('abort', aborted, { once: true });
    el.addEventListener(event, loaded, { once: true });
    el.addEventListener('error', failed, { once: true });
    if (signal?.aborted) aborted();
  });
}

const asBlob = (canvas, mime, quality) => new Promise((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The browser could not encode this image.')), mime, quality));

async function prepareImage(image, target, fit, signal) {
  const canvas = canvasFor(target);
  paint(canvas.getContext('2d'), image, image.naturalWidth, image.naturalHeight, target, fit);
  const max = target.maxMB * 1000000;
  if (target.format === 'image/png') {
    const png = await asBlob(canvas, 'image/png');
    if (png.size <= max) return png;
  }
  for (const quality of [.93, .85, .75, .62, .48, .34, .22]) {
    if (signal.aborted) throw abortError();
    const jpeg = await asBlob(canvas, 'image/jpeg', quality);
    if (jpeg.size <= max) return jpeg;
  }
  throw new Error('Could not reach the preset file-size limit at these dimensions.');
}

const encodings = ['video/mp4;codecs=avc1.420028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];


function startAudio(audio, signal) {
  return new Promise((resolve, reject) => {
    const finish = (fn, value) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      fn(value);
    };
    const abort = () => finish(reject, abortError());
    const timer = setTimeout(() => finish(reject, new Error('The browser blocked video audio. Click Prepare preview again in the active app window.')), 5000);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    else audio.resume().then(() => finish(resolve), err => finish(reject, err));
  });
}

async function prepareVideo(url, target, fit, signal, progress) {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream || !window.AudioContext)
    throw new Error('Video preparation requires a current Edge or Chrome. The original remains unchanged.');
  const mimeType = encodings.find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error('This browser has no supported MP4 or WebM encoder.');
  const video = Object.assign(document.createElement('video'), { preload: 'auto', playsInline: true });
  const audio = new AudioContext();
  let stream, recorder, frame;
  try {
    await startAudio(audio, signal); // invoked from the Prepare button, before waiting for media
    audio.createMediaElementSource(video).connect((stream = audio.createMediaStreamDestination()));
    const load = ready(video, 'loadeddata', signal);
    video.src = url;
    await load;
    if (!(video.duration > 0 && video.duration <= maxSeconds))
      throw new Error('Browser video export supports clips up to ' + maxSeconds + ' seconds. Trim a copy first.');
    const canvas = canvasFor(target);
    const ctx = canvas.getContext('2d');
    const render = () => paint(ctx, video, video.videoWidth, video.videoHeight, target, fit);
    render();
    for (const track of canvas.captureStream(30).getVideoTracks()) stream.stream.addTrack(track);
    recorder = new MediaRecorder(stream.stream, { mimeType, videoBitsPerSecond: 3000000, audioBitsPerSecond: 128000 });
    const parts = [];
    let rejectRecording;
    const recorded = new Promise((resolve, reject) => {
      rejectRecording = reject;
      recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      recorder.onerror = () => reject(new Error('Video encoding failed. Try a smaller clip.'));
      recorder.onstop = () => resolve(new Blob(parts, { type: recorder.mimeType || mimeType }));
    });
    const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    const abort = () => { rejectRecording(abortError()); stop(); };
    const hidden = () => {
      if (document.hidden) {
        rejectRecording(new Error('Keep this app visible while preparing video. Try again when ready.'));
        stop();
      }
    };
    const update = () => {
      if (recorder.state === 'inactive') return;
      render();
      progress(Math.floor(Math.min(99, 100 * video.currentTime / video.duration)));
      frame = requestAnimationFrame(update);
    };
    signal.addEventListener('abort', abort, { once: true });
    document.addEventListener('visibilitychange', hidden);
    video.addEventListener('ended', stop, { once: true });
    video.addEventListener('error', () => rejectRecording(new Error('The original video stopped decoding.')));
    try {
      recorder.start(1000);
      if (signal.aborted) abort();
      else video.play().then(update, () => rejectRecording(new Error('Video playback could not start.')));
      const result = await recorded;
      if (!result.size) throw new Error('The video encoder returned an empty file.');
      return result;
    } finally {
      signal.removeEventListener('abort', abort);
      document.removeEventListener('visibilitychange', hidden);
    }
  } finally {
    cancelAnimationFrame(frame);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    video.pause();
    video.removeAttribute('src');
    video.load();
    stream?.stream.getTracks().forEach(track => track.stop());
    await audio.close().catch(() => {});
  }
}

function init() {
  const folder = $('mediaFolder'), files = $('mediaFiles'), search = $('mediaSearch');
  const platform = $('mediaPlatform'), type = $('mediaType'), fit = $('mediaFit');
  const prepare = $('mediaPrepare'), download = $('mediaDownload'), cancel = $('mediaCancel'), progress = $('mediaProgress');
  const status = $('mediaStatus'), originalSlot = $('mediaOriginal'), copySlot = $('mediaCopy');
  let entries = [], counts, selected, original, originalUrl, copyUrl, filename, job, rows = limit;
  let loading;
  const say = (msg, error = false) => { status.textContent = msg; status.classList.toggle('err', error); };

  function clearCopy() {
    copySlot.replaceChildren();
    if (copyUrl) URL.revokeObjectURL(copyUrl);
    copyUrl = '';
    $('mediaCopyInfo').textContent = 'Not prepared yet.';
    download.disabled = true;
  }

  function clearOriginal() {
    loading?.abort();
    originalSlot.replaceChildren();
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    originalUrl = '';
    original = null;
  }

  function renderList() {
    const needle = search.value.trim().toLowerCase();
    const items = entries.map((entry, i) => ({ entry, i })).filter(({ entry }) => entry.path.toLowerCase().includes(needle));
    files.replaceChildren(...items.slice(0, rows).map(({ entry, i }) => option(i, entry.path + ' (' + bytes(entry.file.size) + ')')));
    files.selectedIndex = -1;
    if (selected) files.value = String(entries.indexOf(selected));
    $('mediaListing').hidden = !entries.length;
    $('mediaMore').hidden = items.length <= rows;
    $('mediaInventory').textContent = counts ? counts.image + ' images, ' + counts.video + ' videos, ' +
      counts.skipped + ' other files skipped. Showing ' + Math.min(rows, items.length) + ' of ' + items.length + ' matches.' : 'No folder selected.';
  }

  function syncTarget() {
    clearCopy();
    say('');
    const t = type.selectedOptions[0]?.target;
    $('mediaTarget').textContent = !t ? '' : dims(t.w, t.h) + (selected.kind === 'video'
      ? '. Export runs in real time. MP4 when supported, otherwise WebM. Check upload requirements before posting.'
      : '. PNG or JPEG, up to ' + t.maxMB + ' MB. Animated images export as stills.');
  }

  function updateTypes() {
    const p = (selected.kind === 'image' ? SOCIAL : VIDEO_TARGETS).find(entry => entry.id === platform.value);
    type.replaceChildren(...p.types.map(t => Object.assign(option(t.id, t.label), { target: t })));
    syncTarget();
  }

  $('mediaPick').onclick = () => { folder.value = ''; folder.click(); };
  folder.onchange = () => {
    if (job) return;
    if (!folder.files.length) return;
    clearOriginal(); clearCopy(); selected = null;
    const found = scanLocalFiles(folder.files);
    entries = found.media; counts = found.counts;
    rows = limit; search.value = '';
    $('mediaWork').hidden = true;
    renderList();
  };
  search.oninput = () => { rows = limit; renderList(); };
  $('mediaMore').onclick = () => { rows += limit; renderList(); };
  files.onchange = async () => {
    if (job || files.selectedIndex < 0) return;
    clearOriginal(); clearCopy();
    const entry = selected = entries[Number(files.value)];
    $('mediaWork').hidden = false;
    prepare.disabled = true;
    const targets = entry.kind === 'image' ? SOCIAL : VIDEO_TARGETS;
    const lastPlatform = platform.value;
    platform.replaceChildren(...targets.map(p => option(p.id, p.name)));
    if (targets.some(p => p.id === lastPlatform)) platform.value = lastPlatform;
    updateTypes();
    $('mediaOriginalInfo').textContent = entry.path + ' · ' + bytes(entry.file.size);
    const el = document.createElement(entry.kind === 'image' ? 'img' : 'video');
    if (entry.kind === 'image') el.alt = 'Original image';
    else Object.assign(el, { controls: true, preload: 'metadata', playsInline: true });
    const controller = loading = new AbortController();
    const readyPromise = ready(el, entry.kind === 'image' ? 'load' : 'loadedmetadata', controller.signal);
    el.src = originalUrl = URL.createObjectURL(entry.file);
    originalSlot.replaceChildren(el);
    try {
      await readyPromise;
      if (controller.signal.aborted) return;
      original = el;
      const dimensions = entry.kind === 'image' ? dims(el.naturalWidth, el.naturalHeight) : dims(el.videoWidth, el.videoHeight);
      $('mediaOriginalInfo').textContent += ' · ' + dimensions;
      if (entry.kind === 'video' && Number.isFinite(el.duration)) $('mediaOriginalInfo').textContent += ' · ' + el.duration.toFixed(1) + ' s';
      prepare.disabled = false;
    } catch (err) {
      if (err.name !== 'AbortError') say(err.message, true);
    }
  };
  platform.onchange = updateTypes;
  type.onchange = fit.onchange = syncTarget;
  cancel.onclick = () => job?.abort();
  const locked = [$('mediaPick'), files, search, $('mediaMore'), platform, type, fit, prepare];

  prepare.onclick = async () => {
    if (!original || job) return;
    clearCopy();
    const target = type.selectedOptions[0].target;
    const image = selected.kind === 'image';
    job = new AbortController();
    locked.forEach(el => { el.disabled = true; });
    cancel.hidden = progress.hidden = false;
    if (image) progress.removeAttribute('value');
    else { progress.value = 0; original.pause(); }
    say(image ? 'Preparing image…' : 'Preparing video. Keep this app visible.');
    try {
      const blob = image ? await prepareImage(original, target, fit.value, job.signal)
        : await prepareVideo(originalUrl, target, fit.value, job.signal, value => { progress.value = value; });
      if (job.signal.aborted) throw abortError();
      filename = preparedName(selected.file.name, platform.value, target, blob.type, fit.value);
      copyUrl = URL.createObjectURL(blob);
      const preview = document.createElement(image ? 'img' : 'video');
      if (image) preview.alt = 'Prepared image preview';
      else Object.assign(preview, { controls: true, preload: 'metadata', playsInline: true });
      preview.addEventListener('error', () => {
        download.disabled = true;
        say('The prepared file could not be previewed. Try a different browser or preset.', true);
      }, { once: true });
      preview.src = copyUrl;
      copySlot.replaceChildren(preview);
      $('mediaCopyInfo').textContent = filename + ' · ' + dims(target.w, target.h) + ' · ' + bytes(blob.size);
      download.disabled = false;
      say(!image && blob.type.startsWith('video/webm')
        ? 'WebM preview ready. Some platforms require MP4; check before uploading.'
        : 'Preview ready. Download to save a separate copy.');
    } catch (err) {
      say(err.message, err.name !== 'AbortError');
    } finally {
      job = null;
      locked.forEach(el => { el.disabled = false; });
      cancel.hidden = progress.hidden = true;
    }
  };
  download.onclick = () => {
    if (!copyUrl) return;
    const link = Object.assign(document.createElement('a'), { href: copyUrl, download: filename });
    document.body.append(link); link.click(); link.remove();
  };
}

if (typeof document !== 'undefined' && $('mediaFolder')) init();
