// PrimoMEMEs Meme Studio: canvas editor with text layers, freehand drawing, palette colors,
// lossless 90° rotate/flip, watermark, undo/redo, PNG export and social-media sized exports. No dependencies.
import { SOCIAL, FIT_MODES, getTarget, fitRect, composeUrl, fileName } from './social.js';
// Positions and sizes are stored relative to the canvas, so they survive rotation and export at full size.

const $ = (id) => document.getElementById(id);
const MAX_SIDE = 2048;
const HISTORY_LIMIT = 40;
const WM_KEY = 'primomemes_watermark';
const SOC_KEY = 'primomemes_social';
const DEFAULT_TEXT = { font: 'Impact', textColor: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0.12, uppercase: true };

const canvas = $('canvas');
const ctx = canvas.getContext('2d');

const s = {
  base: null, // canvas holding the (rotated/flipped) picture
  texts: [], // {id, text, x, y, size, font, fill, stroke, strokeW, caps, rot}
  strokes: [], // {color, size, pts:[[x,y],...]}
  selected: null,
  mode: 'move',
  color: '#FFFFFF',
  brush: 1.2, // % of the short side
  editor: { ...DEFAULT_TEXT },
  palette: [],
  wm: { on: true, text: '@nilknarf1972', pos: 'br', opacity: 0.7, size: 3 },
  undo: [],
  redo: []
};

let nextId = 1;
let drag = null;
let drawing = null;
let hooks = { status: () => {}, getSnatchedDataUrl: () => null };

// ---------- helpers ----------
const short = () => Math.min(canvas.width, canvas.height);
const hexOk = (h) => /^#[0-9a-f]{6}$/i.test(h);
const clone = (o) => JSON.parse(JSON.stringify(o));

function status(msg, kind = '') {
  const el = $('studioStatus');
  el.textContent = msg;
  el.className = `status ${kind}`;
}

function snapshot() {
  return { base: s.base, w: canvas.width, h: canvas.height, texts: clone(s.texts), strokes: clone(s.strokes) };
}
function pushHistory() {
  s.undo.push(snapshot());
  if (s.undo.length > HISTORY_LIMIT) s.undo.shift();
  s.redo = [];
  syncHistoryButtons();
}
function restore(snap) {
  s.base = snap.base;
  canvas.width = snap.w;
  canvas.height = snap.h;
  s.texts = clone(snap.texts);
  s.strokes = clone(snap.strokes);
  if (!s.texts.some((t) => t.id === s.selected)) s.selected = null;
  syncTextControls();
  render();
}
function undo() {
  if (!s.undo.length) return;
  s.redo.push(snapshot());
  restore(s.undo.pop());
  syncHistoryButtons();
}
function redo() {
  if (!s.redo.length) return;
  s.undo.push(snapshot());
  restore(s.redo.pop());
  syncHistoryButtons();
}
function syncHistoryButtons() {
  $('undo').disabled = !s.undo.length;
  $('redo').disabled = !s.redo.length;
}

// ---------- picture ----------
function setBase(source, w, h) {
  pushHistory();
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const g = c.getContext('2d');
  if (typeof source === 'string') {
    g.fillStyle = source;
    g.fillRect(0, 0, c.width, c.height);
  } else {
    g.drawImage(source, 0, 0, c.width, c.height);
  }
  s.base = c;
  s.texts = []; // a new picture starts a fresh meme; Undo brings the previous one back
  s.strokes = [];
  s.selected = null;
  canvas.width = c.width;
  canvas.height = c.height;
  $('stageHint').hidden = true;
  syncTextControls();
  render();
}

function loadImageUrl(url, label) {
  const img = new Image();
  img.onload = () => {
    setBase(img, img.naturalWidth, img.naturalHeight);
    status(`${label} loaded (${canvas.width}×${canvas.height}). Add text or draw.`, 'ok');
  };
  img.onerror = () => status('Could not read that image.', 'err');
  img.src = url;
}

export function loadFile(file) {
  if (!file || !file.type.startsWith('image/')) return status('That is not an image.', 'err');
  const url = URL.createObjectURL(file);
  loadImageUrl(url, file.name || 'Image');
}

// 90° steps and flips are pixel-exact; text and drawings are mapped with the picture.
function transform(kind) {
  if (!s.base) return status('Load an image or start a blank canvas first.', 'err');
  pushHistory();
  const src = s.base;
  const turn = kind === 'rotL' || kind === 'rotR';
  const c = document.createElement('canvas');
  c.width = turn ? src.height : src.width;
  c.height = turn ? src.width : src.height;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  if (kind === 'rotR') g.rotate(Math.PI / 2);
  if (kind === 'rotL') g.rotate(-Math.PI / 2);
  if (kind === 'flipH') g.scale(-1, 1);
  if (kind === 'flipV') g.scale(1, -1);
  g.drawImage(src, -src.width / 2, -src.height / 2);
  const map = {
    rotR: ([x, y]) => [1 - y, x],
    rotL: ([x, y]) => [y, 1 - x],
    flipH: ([x, y]) => [1 - x, y],
    flipV: ([x, y]) => [x, 1 - y]
  }[kind];
  for (const t of s.texts) {
    [t.x, t.y] = map([t.x, t.y]);
    if (kind === 'rotR') t.rot += 90;
    if (kind === 'rotL') t.rot -= 90;
    if (kind === 'flipH' || kind === 'flipV') t.rot = -t.rot;
    t.rot = ((((t.rot + 180) % 360) + 360) % 360) - 180;
  }
  for (const st of s.strokes) st.pts = st.pts.map(map);
  s.base = c;
  canvas.width = c.width;
  canvas.height = c.height;
  syncTextControls();
  render();
}

// ---------- text ----------
function fontString(t) {
  const px = (t.size / 100) * short();
  return { px, font: `${t.font === 'Impact' ? '' : 'bold '}${px}px "${t.font}", Impact, sans-serif` };
}
function lines(t) {
  return (t.caps ? t.text.toUpperCase() : t.text).split('\n');
}
function measure(t) {
  const { px, font } = fontString(t);
  ctx.font = font;
  const ls = lines(t);
  const w = Math.max(...ls.map((l) => ctx.measureText(l).width), px * 0.5);
  const h = ls.length * px * 1.1;
  return { w, h, px, font, ls };
}
function addText(where) {
  const raw = $('newText').value.trim();
  if (!raw) return status('Type a caption first.', 'err');
  if (!s.base) setBase(s.editor.background || '#7A7A7A', 1080, 1080);
  pushHistory();
  const y = { top: 0.1, mid: 0.5, bottom: 0.9 }[where];
  const t = {
    id: nextId++,
    text: raw,
    x: 0.5,
    y,
    size: 9,
    font: s.editor.font,
    fill: s.editor.textColor,
    stroke: s.editor.strokeColor,
    strokeW: s.editor.strokeWidth,
    caps: s.editor.uppercase,
    rot: 0
  };
  // keep it inside the picture: shrink long captions to fit 92% of the width
  const m = measure(t);
  const maxW = canvas.width * 0.92;
  if (m.w > maxW) t.size = Math.max(2, +(t.size * (maxW / m.w)).toFixed(2));
  const half = (measure(t).h / 2 + (t.size / 100) * short() * 0.2) / canvas.height;
  t.y = Math.min(Math.max(t.y, half), 1 - half);
  s.texts.push(t);
  s.selected = t.id;
  $('newText').value = '';
  setMode('move');
  syncTextControls();
  render();
}
function selectedText() {
  return s.texts.find((t) => t.id === s.selected) || null;
}
function hitText(px, py) {
  for (let i = s.texts.length - 1; i >= 0; i--) {
    const t = s.texts[i];
    const m = measure(t);
    const a = (-t.rot * Math.PI) / 180;
    const dx = px - t.x * canvas.width;
    const dy = py - t.y * canvas.height;
    const lx = dx * Math.cos(a) - dy * Math.sin(a);
    const ly = dx * Math.sin(a) + dy * Math.cos(a);
    const pad = m.px * 0.25;
    if (Math.abs(lx) <= m.w / 2 + pad && Math.abs(ly) <= m.h / 2 + pad) return t;
  }
  return null;
}
function updateSelected(fn, record = true) {
  const t = selectedText();
  if (!t) return;
  if (record) pushHistory();
  fn(t);
  render();
}

// ---------- render ----------
function drawText(t, g) {
  const m = measure(t);
  g.save();
  g.translate(t.x * canvas.width, t.y * canvas.height);
  g.rotate((t.rot * Math.PI) / 180);
  g.font = m.font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.miterLimit = 2;
  m.ls.forEach((line, i) => {
    const ly = (i - (m.ls.length - 1) / 2) * m.px * 1.1;
    if (t.strokeW > 0) {
      g.lineWidth = Math.max(1, m.px * t.strokeW * 2);
      g.strokeStyle = t.stroke;
      g.strokeText(line, 0, ly);
    }
    g.fillStyle = t.fill;
    g.fillText(line, 0, ly);
  });
  g.restore();
}

function drawStroke(st, g) {
  const lw = Math.max(1, (st.size / 100) * short());
  g.save();
  g.strokeStyle = st.color;
  g.fillStyle = st.color;
  g.lineWidth = lw;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const pts = st.pts.map(([x, y]) => [x * canvas.width, y * canvas.height]);
  if (pts.length === 1) {
    g.beginPath();
    g.arc(pts[0][0], pts[0][1], lw / 2, 0, Math.PI * 2);
    g.fill();
  } else {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const last = pts[pts.length - 1];
    g.lineTo(last[0], last[1]);
    g.stroke();
  }
  g.restore();
}

function drawWatermark(g, W = canvas.width, H = canvas.height) {
  const wm = s.wm;
  if (!wm.on || !wm.text.trim()) return;
  const side = Math.min(W, H);
  const px = (wm.size / 100) * side;
  const margin = side * 0.025;
  g.save();
  g.globalAlpha = wm.opacity;
  g.font = `600 ${px}px "Segoe UI", Arial, sans-serif`;
  g.textBaseline = wm.pos.startsWith('t') ? 'top' : wm.pos === 'c' ? 'middle' : 'bottom';
  g.textAlign = wm.pos.endsWith('l') ? 'left' : wm.pos === 'c' ? 'center' : 'right';
  const x = wm.pos.endsWith('l') ? margin : wm.pos === 'c' ? W / 2 : W - margin;
  const y = wm.pos.startsWith('t') ? margin : wm.pos === 'c' ? H / 2 : H - margin;
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1, px * 0.18);
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.strokeText(wm.text, x, y);
  g.fillStyle = '#FFFFFF';
  g.fillText(wm.text, x, y);
  g.restore();
}

function paint(g, forExport, withWatermark = true) {
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (s.base) g.drawImage(s.base, 0, 0);
  for (const st of s.strokes) drawStroke(st, g);
  if (drawing) drawStroke(drawing, g);
  for (const t of s.texts) drawText(t, g);
  if (withWatermark) drawWatermark(g);
  const sel = !forExport && selectedText();
  if (sel) {
    const m = measure(sel);
    g.save();
    g.translate(sel.x * canvas.width, sel.y * canvas.height);
    g.rotate((sel.rot * Math.PI) / 180);
    g.setLineDash([short() * 0.012, short() * 0.008]);
    g.lineWidth = Math.max(1, short() * 0.003);
    g.strokeStyle = '#E8322F';
    const pad = m.px * 0.2;
    g.strokeRect(-m.w / 2 - pad, -m.h / 2 - pad, m.w + pad * 2, m.h + pad * 2);
    g.restore();
  }
}
function render() {
  paint(ctx, false);
  scheduleSocialPreview();
}

// ---------- social media export ----------
const soc = { platform: 'x', type: 'landscape', fit: 'blur', timer: null };

/** The meme at full size without selection box or watermark (the watermark is re-drawn on the final size). */
function flatMeme() {
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const g = c.getContext('2d');
  paint(g, true, false); // paint() reads canvas.width/height for layout but only draws into g
  return c;
}

/** Compose the meme into the platform's size. scale < 1 is used for the small live preview. */
function composeSocial(target, fit, scale = 1) {
  const W = Math.max(1, Math.round(target.w * scale));
  const H = Math.max(1, Math.round(target.h * scale));
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d');
  const src = flatMeme();
  g.fillStyle = fit === 'color' ? s.color : '#000000';
  g.fillRect(0, 0, W, H);
  if (fit === 'blur') {
    const r = fitRect(src.width, src.height, W, H, 'cover');
    g.save();
    g.filter = `blur(${Math.max(4, Math.round(Math.max(W, H) / 45))}px) brightness(0.7) saturate(1.1)`;
    g.drawImage(src, r.x - W * 0.05, r.y - H * 0.05, r.w + W * 0.1, r.h + H * 0.1);
    g.restore();
  }
  const r = fitRect(src.width, src.height, W, H, fit === 'cover' ? 'cover' : 'contain');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, r.x, r.y, r.w, r.h);
  drawWatermark(g, W, H);
  return out;
}

function toBlob(c, type, quality) {
  return new Promise((resolve) => c.toBlob(resolve, type, quality));
}

/** Encode under the platform's size limit: PNG if it fits, else JPEG with falling quality. */
async function encodeForTarget(c, type) {
  const max = type.maxMB * 1024 * 1024;
  if (type.format === 'image/png') {
    const png = await toBlob(c, 'image/png');
    if (png && png.size <= max) return { blob: png, format: 'image/png', note: 'PNG' };
  }
  for (let q = 0.92; q >= 0.45; q -= 0.07) {
    const jpg = await toBlob(c, 'image/jpeg', q);
    if (jpg && jpg.size <= max) return { blob: jpg, format: 'image/jpeg', note: `JPG q${Math.round(q * 100)}${type.format === 'image/png' ? ' (PNG was over the limit)' : ''}` };
  }
  throw new Error(`Could not get the file under ${type.maxMB} MB.`);
}

function currentTarget() {
  return getTarget(soc.platform, soc.type);
}

function fillSocialTypes() {
  const { platform } = currentTarget();
  const sel = $('socType');
  sel.textContent = '';
  for (const t of platform.types) {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = `${t.label} — ${t.w}×${t.h}`;
    sel.append(o);
  }
  if (!platform.types.some((t) => t.id === soc.type)) soc.type = platform.types[0].id;
  sel.value = soc.type;
}

function updateSocialInfo() {
  const { platform, type } = currentTarget();
  $('socInfo').textContent = `${type.w}×${type.h} px · ${type.format === 'image/png' ? 'PNG' : 'JPG'} · max ${type.maxMB < 1 ? `${Math.round(type.maxMB * 1000)} KB` : `${type.maxMB} MB`}`;
  $('socNote').textContent = platform.note;
  $('socDownload').textContent = `Download for ${platform.name}`;
  $('socOpen').textContent = `Open ${platform.name} ↗`;
  updateCaptionCount();
}

function updateCaptionCount() {
  const { platform } = currentTarget();
  const n = [...$('socCaption').value].length;
  const el = $('socCount');
  el.textContent = platform.captionMax ? `${n} / ${platform.captionMax}` : `${n} characters`;
  el.classList.toggle('over', Boolean(platform.captionMax && n > platform.captionMax));
}

function scheduleSocialPreview() {
  clearTimeout(soc.timer);
  soc.timer = setTimeout(drawSocialPreview, 200);
}

/** In Fill mode, warn when the crop cuts into any caption. */
function cropWarning(type) {
  if (soc.fit !== 'cover' || !s.base || !s.texts.length) return '';
  const r = fitRect(canvas.width, canvas.height, type.w, type.h, 'cover');
  const vx0 = -r.x / r.scale;
  const vx1 = (type.w - r.x) / r.scale;
  const vy0 = -r.y / r.scale;
  const vy1 = (type.h - r.y) / r.scale;
  const cut = s.texts.some((t) => {
    const m = measure(t);
    const cx = t.x * canvas.width;
    const cy = t.y * canvas.height;
    const a = (Math.abs(t.rot) * Math.PI) / 180;
    const hw = (Math.abs(m.w * Math.cos(a)) + Math.abs(m.h * Math.sin(a))) / 2;
    const hh = (Math.abs(m.w * Math.sin(a)) + Math.abs(m.h * Math.cos(a))) / 2;
    return cx - hw < vx0 || cx + hw > vx1 || cy - hh < vy0 || cy + hh > vy1;
  });
  return cut ? '⚠ Fill is cutting off part of your text. Switch to a Fit option or move the text toward the middle.' : '';
}

function drawSocialPreview() {
  const pv = $('socPreview');
  if (!pv) return;
  const { platform, type } = currentTarget();
  const warn = cropWarning(type);
  $('socNote').textContent = warn || platform.note;
  $('socNote').classList.toggle('warn', Boolean(warn));
  const scale = Math.min(1, 300 / Math.max(type.w, type.h));
  pv.width = Math.round(type.w * scale);
  pv.height = Math.round(type.h * scale);
  const g = pv.getContext('2d');
  if (!s.base) {
    g.fillStyle = '#e6e6ea';
    g.fillRect(0, 0, pv.width, pv.height);
    return;
  }
  g.drawImage(composeSocial(type, soc.fit, scale), 0, 0);
}

function saveSocial() {
  try {
    localStorage.setItem(SOC_KEY, JSON.stringify({ platform: soc.platform, type: soc.type, fit: soc.fit }));
  } catch {}
}

async function socialFile() {
  if (!s.base) throw new Error('Make a meme first (load an image or start a blank canvas).');
  const { platform, type } = currentTarget();
  const out = composeSocial(type, soc.fit, 1);
  const enc = await encodeForTarget(out, type);
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  const name = fileName(platform.id, { ...type, format: enc.format }, stamp, soc.fit);
  return { file: new File([enc.blob], name, { type: enc.format }), enc, platform, type };
}

async function socialDownload() {
  try {
    const { file, enc, platform } = await socialFile();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    status(`Saved ${file.name} for ${platform.name} (${(file.size / 1024).toFixed(0)} KB, ${enc.note}).`, 'ok');
  } catch (err) {
    status(err.message, 'err');
  }
}

async function socialShare() {
  try {
    const { file, platform } = await socialFile();
    const data = { files: [file], text: $('socCaption').value.trim() || undefined };
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) throw new Error('This browser cannot share files. Use Download, then attach it on the post page.');
    await navigator.share(data);
    status(`Shared to ${platform.name} via the share sheet.`, 'ok');
  } catch (err) {
    if (err.name !== 'AbortError') status(err.message, 'err');
  }
}

async function socialOpen() {
  const { platform } = currentTarget();
  const caption = $('socCaption').value;
  if (caption.trim()) {
    try {
      await navigator.clipboard.writeText(caption.trim());
    } catch {}
  }
  window.open(composeUrl(platform.id, caption), '_blank', 'noopener');
  status(
    `${platform.name} opened in a new tab${caption.trim() ? ' (caption copied)' : ''}. Attach the downloaded image there${platform.captionParam ? '' : ' and paste the caption'}.`,
    'ok'
  );
}

function initSocial() {
  try {
    Object.assign(soc, JSON.parse(localStorage.getItem(SOC_KEY) || '{}'));
  } catch {}
  if (!SOCIAL.some((p) => p.id === soc.platform)) soc.platform = 'x';
  const ps = $('socPlatform');
  for (const p of SOCIAL) {
    const o = document.createElement('option');
    o.value = p.id;
    o.textContent = p.name;
    ps.append(o);
  }
  ps.value = soc.platform;
  const fs = $('socFit');
  for (const f of FIT_MODES) {
    const o = document.createElement('option');
    o.value = f.id;
    o.textContent = f.label;
    fs.append(o);
  }
  if (!FIT_MODES.some((f) => f.id === soc.fit)) soc.fit = 'blur';
  fs.value = soc.fit;
  fillSocialTypes();
  updateSocialInfo();
  ps.addEventListener('change', () => {
    soc.platform = ps.value;
    soc.type = currentTarget().platform.types[0].id; // each platform starts on its recommended post type
    fillSocialTypes();
    updateSocialInfo();
    saveSocial();
    drawSocialPreview();
  });
  $('socType').addEventListener('change', (e) => {
    soc.type = e.target.value;
    updateSocialInfo();
    saveSocial();
    drawSocialPreview();
  });
  fs.addEventListener('change', () => {
    soc.fit = fs.value;
    saveSocial();
    drawSocialPreview();
  });
  $('socCaption').addEventListener('input', updateCaptionCount);
  $('socDownload').addEventListener('click', socialDownload);
  $('socShare').addEventListener('click', socialShare);
  $('socOpen').addEventListener('click', socialOpen);
  $('socCopyCap').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('socCaption').value);
      status('Caption copied.', 'ok');
    } catch (err) {
      status(`Copy failed: ${err.message}`, 'err');
    }
  });
  // File sharing support check (Edge/Chrome on Windows usually yes; hide the button if not).
  try {
    const probe = new File([new Blob(['x'], { type: 'image/png' })], 'p.png', { type: 'image/png' });
    $('socShare').hidden = !(navigator.canShare && navigator.canShare({ files: [probe] }));
  } catch {
    $('socShare').hidden = true;
  }
}

// ---------- export ----------
function exportBlob() {
  return new Promise((resolve, reject) => {
    if (!s.base) return reject(new Error('Nothing to export yet.'));
    paint(ctx, true); // drop the selection box for the export
    canvas.toBlob((b) => {
      render();
      b ? resolve(b) : reject(new Error('Export failed'));
    }, 'image/png');
  });
}
async function downloadPng() {
  try {
    const blob = await exportBlob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const d = new Date();
    a.download = `primomemes-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    status(`Saved ${a.download} (${canvas.width}×${canvas.height}).`, 'ok');
  } catch (err) {
    status(err.message, 'err');
  }
}
async function copyPng() {
  try {
    const blob = await exportBlob();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    status('Meme copied. Paste it anywhere with Ctrl+V.', 'ok');
  } catch (err) {
    status(`Copy failed (${err.message}). Use Download PNG instead.`, 'err');
  }
}

// ---------- colors & styles ----------
function setColor(hex) {
  if (!hexOk(hex)) return;
  scheduleSocialPreview();
  s.color = hex.toUpperCase();
  $('colorPick').value = hex.toLowerCase();
  $('currentColor').textContent = s.color;
  for (const b of document.querySelectorAll('#swatches2 button')) b.classList.toggle('on', b.dataset.hex === s.color);
}
function renderPalette() {
  const box = $('swatches2');
  box.textContent = '';
  const base = ['#FFFFFF', '#000000'];
  const all = [...new Set([...s.palette.map((h) => h.toUpperCase()), ...base])];
  for (const hex of all) {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.dataset.hex = hex;
    b.title = hex;
    b.style.background = hex;
    b.addEventListener('click', () => setColor(hex));
    box.append(b);
  }
  setColor(s.color);
}

function editorFromStyle(style) {
  const colors = style?.palette?.colors || [];
  const byRole = (r) => colors.find((c) => c.role === r)?.hex;
  const feel = String(style?.typography?.primary_font_feel || '').toLowerCase();
  let font = 'Arial Black';
  if (/impact|condensed/.test(feel)) font = 'Impact';
  else if (/mono/.test(feel)) font = 'Courier New';
  else if (/serif/.test(feel) && !/sans/.test(feel)) font = 'Georgia';
  else if (/comic|hand|script/.test(feel)) font = 'Comic Sans MS';
  const fill = byRole('primary_ink') || '#FFFFFF';
  const stroke = byRole('ground') || byRole('surface') || '#000000';
  return {
    font,
    textColor: fill,
    strokeColor: stroke,
    strokeWidth: 0.08,
    uppercase: /caps|upper/.test(feel),
    background: byRole('ground') || '#7A7A7A'
  };
}

export function applyStyle(record) {
  if (!record) {
    s.editor = { ...DEFAULT_TEXT };
    s.palette = [];
  } else {
    s.editor = { ...DEFAULT_TEXT, ...(record.editor || editorFromStyle(record.style)) };
    s.palette = (record.style?.palette?.colors || []).map((c) => c.hex).filter(hexOk);
  }
  s.color = s.palette.includes(s.editor.textColor) || hexOk(s.editor.textColor) ? s.editor.textColor.toUpperCase() : '#FFFFFF';
  renderPalette();
}

// ---------- controls sync ----------
function syncTextControls() {
  const t = selectedText();
  $('textControls').hidden = !t;
  if (!t) return;
  $('tFont').value = t.font;
  $('tCaps').checked = t.caps;
  $('tSize').value = t.size;
  $('tStroke').value = t.strokeW;
  $('tRot').value = Math.round(t.rot);
  $('tFillBtn').style.background = t.fill;
  $('tStrokeBtn').style.background = t.stroke;
}
function setMode(m) {
  s.mode = m;
  $('modeMove').classList.toggle('active', m === 'move');
  $('modeDraw').classList.toggle('active', m === 'draw');
  canvas.classList.toggle('drawing', m === 'draw');
}

// ---------- pointer ----------
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height];
}
canvas.addEventListener('pointerdown', (e) => {
  if (!s.base) return;
  canvas.setPointerCapture(e.pointerId);
  const [px, py] = toCanvas(e);
  if (s.mode === 'draw') {
    drawing = { color: s.color, size: s.brush, pts: [[px / canvas.width, py / canvas.height]] };
    render();
    return;
  }
  const t = hitText(px, py);
  s.selected = t ? t.id : null;
  if (t) {
    drag = { id: t.id, dx: t.x - px / canvas.width, dy: t.y - py / canvas.height, moved: false, before: snapshot() };
  }
  syncTextControls();
  render();
});
canvas.addEventListener('pointermove', (e) => {
  if (!s.base) return;
  const [px, py] = toCanvas(e);
  if (drawing) {
    const last = drawing.pts[drawing.pts.length - 1];
    const p = [px / canvas.width, py / canvas.height];
    if (Math.hypot((p[0] - last[0]) * canvas.width, (p[1] - last[1]) * canvas.height) > 1.5) drawing.pts.push(p);
    render();
    return;
  }
  if (drag) {
    const t = s.texts.find((x) => x.id === drag.id);
    if (!t) return;
    t.x = Math.min(1, Math.max(0, px / canvas.width + drag.dx));
    t.y = Math.min(1, Math.max(0, py / canvas.height + drag.dy));
    drag.moved = true;
    render();
    return;
  }
  canvas.style.cursor = s.mode === 'move' && hitText(px, py) ? 'move' : '';
});
function endPointer() {
  if (drawing) {
    pushHistory();
    s.strokes.push(drawing);
    drawing = null;
    render();
  }
  if (drag) {
    if (drag.moved) {
      s.undo.push(drag.before);
      s.redo = [];
      syncHistoryButtons();
    }
    drag = null;
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('dblclick', (e) => {
  const t = hitText(...toCanvas(e));
  if (!t) return;
  s.selected = t.id;
  syncTextControls();
  const next = window.prompt('Replace text:', t.text);
  if (next != null && next.trim()) updateSelected((x) => (x.text = next));
});

// ---------- wiring ----------
function bindRange(id, fn) {
  const el = $(id);
  let recorded = false;
  el.addEventListener('pointerdown', () => (recorded = false));
  el.addEventListener('input', () => {
    updateSelected((t) => fn(t, el), !recorded);
    recorded = true;
  });
  el.addEventListener('change', () => (recorded = false));
}

export function initStudio(opts = {}) {
  hooks = { ...hooks, ...opts };
  try {
    const saved = JSON.parse(localStorage.getItem(WM_KEY) || 'null');
    if (saved && typeof saved === 'object') Object.assign(s.wm, saved);
  } catch {}
  $('wmOn').checked = s.wm.on;
  $('wmText').value = s.wm.text;
  $('wmPos').value = s.wm.pos;
  $('wmOpacity').value = s.wm.opacity;
  $('wmSize').value = s.wm.size;
  const saveWm = () => {
    try {
      localStorage.setItem(WM_KEY, JSON.stringify(s.wm));
    } catch {}
    render();
  };
  $('wmOn').addEventListener('change', (e) => ((s.wm.on = e.target.checked), saveWm()));
  $('wmText').addEventListener('input', (e) => ((s.wm.text = e.target.value), saveWm()));
  $('wmPos').addEventListener('change', (e) => ((s.wm.pos = e.target.value), saveWm()));
  $('wmOpacity').addEventListener('input', (e) => ((s.wm.opacity = Number(e.target.value)), saveWm()));
  $('wmSize').addEventListener('input', (e) => ((s.wm.size = Number(e.target.value)), saveWm()));

  $('studioFile').addEventListener('change', (e) => {
    loadFile(e.target.files[0]);
    e.target.value = '';
  });
  $('useSnatched').addEventListener('click', () => {
    const url = hooks.getSnatchedDataUrl();
    if (url) loadImageUrl(url, 'Snatched image');
  });
  $('blank').addEventListener('click', () => {
    const [w, h] = $('blankSize').value.split('x').map(Number);
    setBase(s.editor.background || s.color, w, h);
    status(`Blank ${w}×${h} canvas in ${s.editor.background || s.color}. Add text or draw.`, 'ok');
  });

  $('modeMove').addEventListener('click', () => setMode('move'));
  $('modeDraw').addEventListener('click', () => {
    setMode('draw');
    status('Draw mode: drag on the picture. Switch to Move to select text.');
  });
  for (const k of ['rotL', 'rotR', 'flipH', 'flipV']) $(k).addEventListener('click', () => transform(k));
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  $('exportPng').addEventListener('click', downloadPng);
  $('copyPng').addEventListener('click', copyPng);

  $('colorPick').addEventListener('input', (e) => setColor(e.target.value));
  $('brush').addEventListener('input', (e) => (s.brush = Number(e.target.value)));
  $('clearDraw').addEventListener('click', () => {
    if (!s.strokes.length) return;
    pushHistory();
    s.strokes = [];
    render();
  });

  $('addTop').addEventListener('click', () => addText('top'));
  $('addMid').addEventListener('click', () => addText('mid'));
  $('addBottom').addEventListener('click', () => addText('bottom'));
  $('tFont').addEventListener('change', (e) => updateSelected((t) => (t.font = e.target.value)));
  $('tCaps').addEventListener('change', (e) => updateSelected((t) => (t.caps = e.target.checked)));
  bindRange('tSize', (t, el) => (t.size = Number(el.value)));
  bindRange('tStroke', (t, el) => (t.strokeW = Number(el.value)));
  bindRange('tRot', (t, el) => (t.rot = Number(el.value)));
  $('tFillBtn').addEventListener('click', () => {
    updateSelected((t) => (t.fill = s.color));
    syncTextControls();
  });
  $('tStrokeBtn').addEventListener('click', () => {
    updateSelected((t) => (t.stroke = s.color));
    syncTextControls();
  });
  $('tEdit').addEventListener('click', () => {
    const t = selectedText();
    if (!t) return;
    const raw = $('newText').value.trim();
    if (raw) {
      updateSelected((x) => (x.text = raw));
      $('newText').value = '';
    } else {
      status('Type the new wording in the caption box first, then click Replace text.', 'err');
    }
  });
  $('tDup').addEventListener('click', () => {
    const t = selectedText();
    if (!t) return;
    pushHistory();
    const copy = { ...clone(t), id: nextId++, x: Math.min(1, t.x + 0.04), y: Math.min(1, t.y + 0.04) };
    s.texts.push(copy);
    s.selected = copy.id;
    syncTextControls();
    render();
  });
  $('tDel').addEventListener('click', deleteSelected);

  window.addEventListener('keydown', (e) => {
    if ($('view-studio').hidden) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (typing) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selectedText()) {
        e.preventDefault();
        deleteSelected();
      }
    } else if (e.key === 'v' || e.key === 'V') setMode('move');
    else if (e.key === 'b' || e.key === 'B') setMode('draw');
    else if (e.key.startsWith('Arrow') && selectedText()) {
      e.preventDefault();
      const step = (e.shiftKey ? 10 : 1) / Math.max(canvas.width, canvas.height);
      updateSelected((t) => {
        if (e.key === 'ArrowLeft') t.x -= step;
        if (e.key === 'ArrowRight') t.x += step;
        if (e.key === 'ArrowUp') t.y -= step;
        if (e.key === 'ArrowDown') t.y += step;
      });
    }
  });
  window.addEventListener('paste', (e) => {
    if ($('view-studio').hidden) return;
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) {
      e.preventDefault();
      loadFile(item.getAsFile());
    }
  });
  const stage = $('stage');
  stage.addEventListener('dragover', (e) => e.preventDefault());
  stage.addEventListener('drop', (e) => {
    e.preventDefault();
    loadFile(e.dataTransfer.files[0]);
  });

  initSocial();
  setMode('move');
  applyStyle(null);
  syncHistoryButtons();
  render();
}

function deleteSelected() {
  if (!selectedText()) return;
  pushHistory();
  s.texts = s.texts.filter((t) => t.id !== s.selected);
  s.selected = null;
  syncTextControls();
  render();
}

export function setSnatchedAvailable(yes) {
  $('useSnatched').disabled = !yes;
}

// For tests / debugging in the browser console.
export const _state = s;
