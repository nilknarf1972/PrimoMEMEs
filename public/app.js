// PrimoMEMEs front end. Model output is only ever inserted with textContent (never innerHTML).
import { initStudio, applyStyle, setSnatchedAvailable } from './studio.js';
const $ = (id) => document.getElementById(id);
const MAX_SIDE = 1600; // downscale before upload: fewer tokens, well under the 12 MB limit
const THUMB_SIDE = 320;

const state = { image: null, style: null, source: {}, config: null, styles: [] };

async function api(path, opts = {}) {
  // Relative URL so the app also works under a path prefix (e.g. primoittech.com/primomemes/).
  const res = await fetch(path.replace(/^\//, ''), {
    ...opts,
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function setStatus(msg, kind = '') {
  const el = $('status');
  el.textContent = msg;
  el.className = `status ${kind}`;
}

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

// ---------- tabs ----------
const tabs = Array.from(document.querySelectorAll('.tab[data-view]'));
for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('click', () => showView(tab.dataset.view));
  tab.addEventListener('keydown', event => {
    const count = tabs.length;
    const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count,
      Home: 0, End: count - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[next].focus();
    showView(tabs[next].dataset.view);
  });
}
$('studioQuickLoad')?.addEventListener('click', () => $('studioFile').click());
function showView(name) {
  for (const tab of tabs) {
    const selected = tab.dataset.view === name;
    tab.classList.toggle('active', selected);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== `view-${name}`;
  if (name === 'library' || name === 'studio') loadLibrary().catch((e) => setStatus(e.message, 'err'));
}

// ---------- image intake ----------
function drawScaled(img, maxSide, type, quality) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; // transparent PNGs become white, not black, as JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return { dataUrl: c.toDataURL(type, quality), w, h };
}

async function takeFile(file) {
  if (!file || !file.type.startsWith('image/')) return setStatus('That is not an image.', 'err');
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const full = drawScaled(img, MAX_SIDE, 'image/jpeg', 0.9);
    const thumb = drawScaled(img, THUMB_SIDE, 'image/jpeg', 0.72);
    URL.revokeObjectURL(url);
    state.image = { base64: full.dataUrl.split(',')[1], mimeType: 'image/jpeg', thumb: thumb.dataUrl, name: file.name || 'pasted-image' };
    state.source = { fileName: state.image.name };
    $('preview').src = full.dataUrl;
    $('preview').hidden = false;
    $('dropText').hidden = true;
    $('fileInfo').textContent = `${state.image.name} · ${img.naturalWidth}×${img.naturalHeight} → sent as ${full.w}×${full.h} JPEG`;
    if (!$('styleName').value) $('styleName').value = (file.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 80);
    updateButtons();
    setSnatchedAvailable(true);
    setStatus('Image ready.');
  };
  img.onerror = () => setStatus('Could not read that image.', 'err');
  img.src = url;
}

const drop = $('drop');
drop.addEventListener('click', (e) => {
  if (e.target.id !== 'file') $('file').click();
});
drop.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') $('file').click();
});
$('file').addEventListener('change', (e) => takeFile(e.target.files[0]));
for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  takeFile(e.dataTransfer.files[0]);
});
window.addEventListener('paste', (e) => {
  if ($('view-snatch').hidden) return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (item) {
    e.preventDefault();
    takeFile(item.getAsFile());
  }
});

// ---------- providers ----------
async function loadConfig() {
  const [ver, cfg] = await Promise.all([api('/api/version'), api('/api/config')]);
  $('build').textContent = ver.build?.displayStamp || `v${ver.build?.productVersion || '1.0.0'}`;
  state.config = cfg.providers;
  const sel = $('provider');
  sel.textContent = '';
  for (const [key, p] of Object.entries(cfg.providers)) {
    if (!p.enabled) continue;
    const o = el('option', `${p.label} · ${p.model}`);
    o.value = key;
    sel.append(o);
  }
  const anyEnabled = sel.options.length > 0;
  const cloudOn = ['gemini', 'anthropic', 'xai'].some((k) => cfg.providers[k]?.enabled);
  if (!anyEnabled) {
    const o = el('option', cfg.publicDemo ? 'Public demo — manual mode' : 'No API key set — manual mode');
    o.value = '';
    sel.append(o);
    $('providerNote').textContent = cfg.publicDemo
      ? 'Public demo: AI snatching and saving styles are off. Copy prompt, run it in any vision AI app with your image, paste the JSON on the right, then Download style.json to keep the style.'
      : 
      'Add GEMINI_API_KEY, ANTHROPIC_API_KEY, or XAI_API_KEY to .env and restart, or use Ollama locally. Until then: Copy prompt, run it in a vision app with your image, and paste the JSON on the right.';
  } else if (!cloudOn) {
    $('providerNote').textContent =
      'Ollama is local and needs no key, but only works if a vision model is installed (default llava). Copy prompt still works for manual mode. Add XAI_API_KEY, GEMINI_API_KEY or ANTHROPIC_API_KEY to .env and restart for those providers. Set OLLAMA_ENABLED=0 to hide Ollama.';
  } else {
    $('providerNote').textContent = 'Your key stays on this PC; the image goes only to the provider you pick. Ollama, if listed, stays on this machine.';
  }
  $('checkModels').hidden = !cfg.providers.gemini?.enabled;
  updateButtons();
}

$('checkModels').addEventListener('click', async () => {
  setStatus('Asking Gemini which models your key can use…');
  try {
    const r = await api('/api/models');
    const neon = r.models.filter((m) => /neon/i.test(m));
    setStatus(
      r.configuredAvailable
        ? `OK: "${r.configured}" is available to your key.`
        : `"${r.configured}" is NOT in your key's list. Set GEMINI_MODEL in .env to one of: ${(neon.length ? neon : r.models.slice(0, 12)).join(', ')}`,
      r.configuredAvailable ? 'ok' : 'err'
    );
  } catch (err) {
    setStatus(err.message, 'err');
  }
});

$('copyPrompt').addEventListener('click', async () => {
  const { prompt } = await api('/api/prompt');
  await navigator.clipboard.writeText(prompt);
  setStatus('Forensic prompt copied. Paste it into Gemini with your image, then paste the JSON reply on the right.', 'ok');
});

$('analyze').addEventListener('click', async () => {
  if (!state.image) return;
  const provider = $('provider').value;
  $('analyze').disabled = true;
  setStatus('Extracting the 7 layers… (usually 10–60 seconds)');
  try {
    const r = await api('/api/extract', { method: 'POST', body: { provider, imageBase64: state.image.base64, mimeType: state.image.mimeType } });
    state.source = { fileName: state.image.name, provider: r.provider, model: r.model };
    $('json').value = JSON.stringify(r.style, null, 2);
    applyCheck(r.style, r.check);
    setStatus(r.check.ok ? 'Style extracted.' : 'Extracted, but the JSON needs fixing (see below).', r.check.ok ? 'ok' : 'err');
  } catch (err) {
    setStatus(err.message, 'err');
  } finally {
    updateButtons();
  }
});

// ---------- style.json ----------
async function validateText() {
  const text = $('json').value.trim();
  if (!text) return applyCheck(null, null);
  const r = await api('/api/validate', { method: 'POST', body: { text } });
  if (r.style && !state.source.provider) state.source = { ...state.source, provider: 'manual' };
  applyCheck(r.style, r.check);
}
$('validate').addEventListener('click', () => validateText().catch((e) => setStatus(e.message, 'err')));

function applyCheck(style, check) {
  state.style = check?.ok ? style : null;
  const list = $('issues');
  list.textContent = '';
  for (const e of check?.errors || []) list.append(el('li', e, 'e'));
  for (const w of check?.warnings || []) list.append(el('li', w, 'w'));
  if (check?.ok && !check.warnings.length) list.append(el('li', 'All 7 layers present and valid.', 'ok'));
  renderSummary(state.style);
  updateButtons();
}

function renderSummary(style) {
  $('summary').hidden = !style;
  if (!style) return;
  const bar = $('bar');
  const sw = $('swatches');
  bar.textContent = '';
  sw.textContent = '';
  for (const c of style.palette.colors) {
    const seg = el('span');
    seg.style.background = c.hex;
    seg.style.flex = String(Math.max(Number(c.dominance_pct) || 0, 0.5));
    seg.title = `${c.role || ''} ${c.hex} ${c.dominance_pct}%`;
    bar.append(seg);
    const s = el('span', null, 'sw');
    const dot = el('i');
    dot.style.background = c.hex;
    s.append(dot, document.createTextNode(`${c.hex} · ${c.role || '—'} · ${c.dominance_pct}%`));
    sw.append(s);
  }
  const fill = (id, items) => {
    const ul = $(id);
    ul.textContent = '';
    for (const i of items || []) ul.append(el('li', String(i)));
  };
  fill('keep', style.reproduction_guardrails.must_preserve);
  fill('never', style.reproduction_guardrails.never_do);
  const banned = $('banned');
  banned.textContent = '';
  for (const h of style.palette.banned_hues || []) banned.append(el('span', String(h), 'chip'));
  $('seed').textContent = style.reproduction_guardrails.style_prompt_seed;
}

function updateButtons() {
  $('analyze').disabled = !state.image || !$('provider').value;
  $('download').disabled = !state.style;
  $('save').disabled = !state.style;
}

$('download').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state.style, null, 2)], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${($('styleName').value || 'style').replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-') || 'style'}.style.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('save').addEventListener('click', async () => {
  try {
    const r = await api('/api/styles', {
      method: 'POST',
      body: { name: $('styleName').value, style: state.style, source: state.source, thumbnail: state.image?.thumb || null }
    });
    setStatus(`Saved "${r.record.name}" to the library.`, 'ok');
    await loadLibrary();
  } catch (err) {
    setStatus(err.message, 'err');
  }
});

// ---------- library ----------
async function loadLibrary() {
  const { styles } = await api('/api/styles');
  state.styles = styles;
  const grid = $('libraryGrid');
  grid.textContent = '';
  $('libraryEmpty').hidden = styles.length > 0;
  for (const s of styles) {
    const card = el('div', null, 'card');
    if (s.thumbnail) {
      const img = el('img');
      img.src = s.thumbnail;
      img.alt = '';
      card.append(img);
    }
    const mini = el('div', null, 'mini');
    for (const c of s.colors) {
      const seg = el('span');
      seg.style.background = c.hex;
      seg.style.flex = String(Math.max(Number(c.pct) || 0, 0.5));
      mini.append(seg);
    }
    const title = el('h4', s.name);
    if (s.preset) title.append(' ', el('span', 'PRESET', 'badge'));
    card.append(mini, title, el('p', s.seed));
    const meta = el('p', s.preset ? 'Built-in preset' : `${new Date(s.createdAt).toLocaleString()} · ${s.source?.provider || 'manual'}`);
    const row = el('div', null, 'row');
    const use = el('button', 'Use in Studio', 'primary');
    use.addEventListener('click', async () => {
      showView('studio');
      $('studioStyle').value = s.id;
      await pickStudioStyle(s.id);
    });
    const dl = el('button', 'style.json', 'ghost');
    dl.addEventListener('click', async () => {
      const { record } = await api(`/api/styles/${encodeURIComponent(s.id)}`);
      const a = el('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(record.style, null, 2)], { type: 'application/json' }));
      a.download = `${s.id}.style.json`;
      a.click();
    });
    const del = el('button', 'Delete', 'ghost');
    del.addEventListener('click', async () => {
      if (!window.confirm(`Delete "${s.name}" from the library? This cannot be undone.`)) return;
      await api(`/api/styles/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
      loadLibrary();
    });
    row.append(use, dl);
    if (!s.preset) row.append(del);
    card.append(meta, row);
    grid.append(card);
  }
  const sel = $('studioStyle');
  const keep = sel.value;
  sel.textContent = '';
  const none = el('option', 'No style (plain white text)');
  none.value = '';
  sel.append(none);
  for (const [label, rows] of [['Presets', styles.filter((x) => x.preset)], ['My styles', styles.filter((x) => !x.preset)]]) {
    if (!rows.length) continue;
    const g = el('optgroup');
    g.label = label;
    for (const s of rows) {
      const o = el('option', s.name);
      o.value = s.id;
      g.append(o);
    }
    sel.append(g);
  }
  if (keep && styles.some((s) => s.id === keep)) sel.value = keep;
  else if (!state.studioInit) {
    state.studioInit = true;
    sel.value = 'preset-classic-meme';
    await pickStudioStyle('preset-classic-meme');
  }
}

async function pickStudioStyle(id) {
  if (!id) return applyStyle(null);
  try {
    const { record } = await api(`/api/styles/${encodeURIComponent(id)}`);
    applyStyle(record);
  } catch (err) {
    setStatus(err.message, 'err');
  }
}
$('studioStyle').addEventListener('change', (e) => pickStudioStyle(e.target.value));
$('refresh').addEventListener('click', loadLibrary);

// ---------- meme prompt ----------
$('compose').addEventListener('click', async () => {
  const styleId = $('studioStyle').value;
  if (!styleId) {
    $('memeOut').value = 'Pick a style first (Style & colors).';
    return;
  }
  try {
    const r = await api('/api/compose', {
      method: 'POST',
      body: {
        styleId,
        subject: $('subject').value,
        topText: $('topText').value,
        bottomText: $('bottomText').value,
        aspectRatio: $('aspect').value,
        mode: $('mode').value
      }
    });
    $('memeOut').value = r.prompt;
    $('copyMeme').disabled = false;
  } catch (err) {
    $('memeOut').value = `Error: ${err.message}`;
  }
});
$('copyMeme').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('memeOut').value);
  $('copyMeme').textContent = 'Copied!';
  setTimeout(() => ($('copyMeme').textContent = 'Copy prompt'), 1500);
});

initStudio({ getSnatchedDataUrl: () => (state.image ? `data:${state.image.mimeType};base64,${state.image.base64}` : null) });
showView('studio');
loadConfig().catch((e) => setStatus(`Could not reach the server: ${e.message}`, 'err'));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
