import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extractJson, validateStyle, composeMemePrompt, FORENSIC_PROMPT, LAYERS } from '../src/forensic.mjs';
import { extractWithGemini, extractWithAnthropic, extractWithXai, extractWithOllama, providerConfig, listGeminiModels, runExtraction, DEFAULT_MODELS } from '../src/providers.mjs';
import { createLibrary } from '../src/library.mjs';
import { loadDotEnv } from '../src/env.mjs';
import { createServer } from '../server.mjs';

const SAMPLE = {
  medium: { classification: 'editorial', rendering_technique: 'flat vector, crisp 1px hairlines', era_or_movement: 'Swiss-influenced technical infographic' },
  palette: {
    polarity: 'light',
    temperature: 'neutral',
    colors: [
      { role: 'ground', hex: '#F2F2F3', dominance_pct: 55 },
      { role: 'surface', hex: '#FFFFFF', dominance_pct: 25 },
      { role: 'primary_ink', hex: '#141414', dominance_pct: 12 },
      { role: 'secondary_ink', hex: '#6B6B70', dominance_pct: 5 },
      { role: 'accent', hex: '#E8322F', dominance_pct: 3 }
    ],
    saturation_ceiling: 'muted',
    banned_hues: ['blue', 'green', 'yellow', 'purple']
  },
  lighting_and_atmosphere: { key_light_direction: 'none, strictly flat', shadows: 'none', highlights_and_glow: 'strictly flat', texture_and_grain: 'smooth digital' },
  composition_and_camera: { aspect_ratio: '4:5 portrait', layout_grammar: 'grid', focal_hierarchy: 'headline, then 3-step row, then code panel', depth_and_lens: 'flat 2D', negative_space_ratio: 'generous' },
  materials_and_geometry: { surfaces: 'flat vector', shapes_and_edges: '12px radius cards, 1px borders', icon_and_line_style: '1.5px outline icons' },
  typography: { primary_font_feel: 'geometric grotesk, bold, sentence case', secondary_and_mono: 'monospace labels at 0.45x', text_treatment: 'pink highlighter bars behind key words' },
  reproduction_guardrails: {
    must_preserve: ['single red accent', 'mono uppercase labels', 'numbered circle badges', 'hairline card borders', 'highlighter bars'],
    never_do: ['gradients', 'drop shadows', 'second accent hue', 'photographic textures', 'rounded bubbly type'],
    style_prompt_seed:
      'Flat editorial infographic on pale gray ground with white hairline-bordered cards, near-black geometric grotesk headlines, small uppercase monospace labels, one red accent for numbered badges, arrows and highlighter bars, generous grid spacing, no shadows, no gradients, crisp vector icons throughout.'
  }
};

test('prompt names all 7 layers', () => {
  for (const l of LAYERS) assert.ok(FORENSIC_PROMPT.includes(`"${l}"`), l);
});

test('extractJson handles fences, prose and bad input', () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Here you go: {"a":{"b":2}} hope it helps'), { a: { b: 2 } });
  assert.throws(() => extractJson('no json here'), /No JSON/);
  assert.throws(() => extractJson(''), /Empty/);
});

test('validateStyle accepts the sample and flags real problems', () => {
  const good = validateStyle(SAMPLE);
  assert.equal(good.ok, true, good.errors.join());
  assert.deepEqual(good.warnings, []);

  const bad = structuredClone(SAMPLE);
  delete bad.lighting_and_atmosphere;
  bad.palette.colors[0].hex = 'gray';
  const r = validateStyle(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('lighting_and_atmosphere')));
  assert.ok(r.errors.some((e) => e.includes('hex')));

  const drift = structuredClone(SAMPLE);
  drift.typography = null; // allowed: "null if absent"
  drift.reproduction_guardrails.never_do.pop();
  drift.medium.rendering_technique = 'clean modern look';
  const d = validateStyle(drift);
  assert.equal(d.ok, true);
  assert.ok(d.warnings.some((w) => w.includes('never_do')));
  assert.ok(d.warnings.some((w) => w.includes('Vague')));
});

test('composeMemePrompt locks style and swaps subject/captions', () => {
  const p = composeMemePrompt(SAMPLE, { subject: 'a cat reading a spreadsheet', topText: 'ME AT 2AM', bottomText: 'ONE MORE ROW' });
  assert.match(p, /^STYLE: Flat editorial infographic/);
  assert.match(p, /SUBJECT: a cat reading a spreadsheet/);
  assert.match(p, /Top: "ME AT 2AM"/);
  assert.match(p, /#E8322F accent 3%/);
  assert.match(p, /NEVER USE THESE HUES: blue; green/);
  assert.match(p, /ASPECT RATIO: 4:5 portrait/);
  assert.doesNotMatch(p, /"medium"/);
  assert.match(composeMemePrompt(SAMPLE, { mode: 'full' }), /"medium"/);
  assert.throws(() => composeMemePrompt({}, {}), /not valid/);
});

const IMG = Buffer.alloc(200, 7).toString('base64');

test('Gemini call: key in header (not URL), image inline, JSON parsed', async () => {
  let seen;
  const fetchFn = async (url, init) => {
    seen = { url, init };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(SAMPLE) }] } }] }), { status: 200 });
  };
  const r = await extractWithGemini({ apiKey: 'SECRET123', model: 'gemini-4-neon', imageBase64: IMG, mimeType: 'image/jpeg', fetchFn });
  assert.deepEqual(r.style, SAMPLE);
  assert.equal(seen.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent');
  assert.ok(!seen.url.includes('SECRET123'));
  assert.equal(seen.init.headers['x-goog-api-key'], 'SECRET123');
  const body = JSON.parse(seen.init.body);
  assert.equal(body.contents[0].parts[1].inline_data.mime_type, 'image/jpeg');
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
});

test('Gemini 404 explains how to fix the model id', async () => {
  const fetchFn = async () => new Response(JSON.stringify({ error: { message: 'models/x is not found' } }), { status: 404 });
  await assert.rejects(
    extractWithGemini({ apiKey: 'k', model: 'x', imageBase64: IMG, mimeType: 'image/png', fetchFn }),
    /GEMINI_MODEL/
  );
});

test('Claude call uses Messages API with base64 image', async () => {
  let seen;
  const fetchFn = async (url, init) => {
    seen = { url, init };
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '```json\n' + JSON.stringify(SAMPLE) + '\n```' }] }), { status: 200 });
  };
  const r = await extractWithAnthropic({ apiKey: 'AK', model: 'claude-sonnet-5-5', imageBase64: IMG, mimeType: 'image/png', fetchFn });
  assert.deepEqual(r.style, SAMPLE);
  assert.equal(seen.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(seen.init.headers['x-api-key'], 'AK');
  assert.equal(seen.init.headers['anthropic-version'], '2023-06-01');
  assert.equal(JSON.parse(seen.init.body).messages[0].content[0].source.media_type, 'image/png');
});

test('rejects unsupported image types before calling out', async () => {
  let called = false;
  const fetchFn = async () => { called = true; };
  await assert.rejects(extractWithGemini({ apiKey: 'k', model: 'm', imageBase64: IMG, mimeType: 'image/svg+xml', fetchFn }), /Unsupported/);
  assert.equal(called, false);
});

test('listGeminiModels keeps generateContent models and follows pages', async () => {
  let n = 0;
  const fetchFn = async () => {
    n++;
    return new Response(
      JSON.stringify(
        n === 1
          ? { models: [{ name: 'models/gemini-4-neon', supportedGenerationMethods: ['generateContent'] }, { name: 'models/embed', supportedGenerationMethods: ['embedContent'] }], nextPageToken: 't' }
          : { models: [{ name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'] }] }
      ),
      { status: 200 }
    );
  };
  assert.deepEqual(await listGeminiModels({ apiKey: 'k', fetchFn }), ['gemini-4-neon', 'gemini-4-hydrogen']);
});

test('providerConfig and .env loader', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pis-env-'));
  const f = path.join(dir, '.env');
  fs.writeFileSync(f, '# c\nGEMINI_API_KEY="abc"\nGEMINI_MODEL=gemini-4-hydrogen\nEMPTY=\n');
  const env = loadDotEnv(f, { GEMINI_MODEL: 'keep-me' });
  assert.equal(env.GEMINI_API_KEY, 'abc');
  assert.equal(env.GEMINI_MODEL, 'keep-me');
  const cfg = providerConfig(env);
  assert.equal(cfg.gemini.enabled, true);
  assert.equal(cfg.anthropic.enabled, false);
  assert.equal(cfg.xai.enabled, false);
  assert.equal(cfg.ollama.enabled, true);
  assert.equal(cfg.ollama.model, DEFAULT_MODELS.ollama);
  assert.equal(cfg.xai.model, DEFAULT_MODELS.xai);
  const off = providerConfig({ OLLAMA_ENABLED: '0', XAI_API_KEY: 'XK', XAI_MODEL: 'grok-custom', OLLAMA_HOST: 'http://127.0.0.1:11434/', OLLAMA_MODEL: 'llama3.2-vision' });
  assert.equal(off.ollama.enabled, false);
  assert.equal(off.xai.enabled, true);
  assert.equal(off.xai.model, 'grok-custom');
  assert.equal(off.ollama.host, 'http://127.0.0.1:11434');
  assert.equal(off.ollama.model, 'llama3.2-vision');
});

test('library saves, lists, gets, deletes and blocks path tricks', () => {
  const lib = createLibrary(fs.mkdtempSync(path.join(os.tmpdir(), 'pis-lib-')));
  const rec = lib.save({ name: 'Red Editorial!!', style: SAMPLE, source: { provider: 'gemini' }, thumbnail: 'javascript:alert(1)' });
  assert.match(rec.id, /^red-editorial-[0-9a-f]{6}$/);
  assert.equal(rec.thumbnail, null);
  assert.equal(lib.list().length, 1);
  assert.deepEqual(lib.get(rec.id).style, SAMPLE);
  assert.throws(() => lib.get('../../etc/passwd'), /Invalid/);
  assert.throws(() => lib.save({ name: 'x', style: {} }), /not valid/);
  assert.equal(lib.remove(rec.id), true);
  assert.equal(lib.list().length, 0);
});


test('Grok/xAI call uses chat completions, Bearer header, data-URL image', async () => {
  let seen;
  const fetchFn = async (url, init) => {
    seen = { url, init };
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(SAMPLE) } }] }), { status: 200 });
  };
  const r = await extractWithXai({ apiKey: 'XAISECRET', model: 'grok-4.7', imageBase64: IMG, mimeType: 'image/jpeg', fetchFn });
  assert.deepEqual(r.style, SAMPLE);
  assert.equal(seen.url, 'https://api.x.ai/v1/chat/completions');
  assert.ok(!seen.url.includes('XAISECRET'));
  assert.equal(seen.init.headers.Authorization, 'Bearer XAISECRET');
  const body = JSON.parse(seen.init.body);
  assert.equal(body.model, 'grok-4.7');
  assert.equal(body.messages[0].content[0].type, 'image_url');
  assert.equal(body.messages[0].content[0].image_url.url, `data:image/jpeg;base64,${IMG}`);
  assert.equal(body.messages[0].content[1].type, 'text');
});

test('Ollama call uses local /api/chat with images array and no key', async () => {
  let seen;
  const fetchFn = async (url, init) => {
    seen = { url, init };
    return new Response(JSON.stringify({ message: { content: '```json\n' + JSON.stringify(SAMPLE) + '\n```' } }), { status: 200 });
  };
  const r = await extractWithOllama({ host: 'http://127.0.0.1:11434/', model: 'llava', imageBase64: IMG, mimeType: 'image/png', fetchFn });
  assert.deepEqual(r.style, SAMPLE);
  assert.equal(seen.url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(seen.init.headers.Authorization, undefined);
  const body = JSON.parse(seen.init.body);
  assert.equal(body.model, 'llava');
  assert.equal(body.stream, false);
  assert.deepEqual(body.messages[0].images, [IMG]);
});

test('Ollama unreachable and Grok missing key are clear errors', async () => {
  const boom = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(extractWithOllama({ host: 'http://127.0.0.1:11434', model: 'llava', imageBase64: IMG, mimeType: 'image/jpeg', fetchFn: boom }), /not reachable/);
  await assert.rejects(runExtraction({ provider: 'xai', imageBase64: IMG, mimeType: 'image/jpeg', env: {}, fetchFn: async () => {} }), /XAI_API_KEY/);
  await assert.rejects(runExtraction({ provider: 'ollama', imageBase64: IMG, mimeType: 'image/jpeg', env: { OLLAMA_ENABLED: '0' }, fetchFn: async () => {} }), /disabled/);
});

test('Gemini retries 503 up to twice then succeeds', async () => {
  let n = 0;
  const delays = [];
  const fetchFn = async () => {
    n++;
    if (n < 3) return new Response(JSON.stringify({ error: { message: 'The model is overloaded. Please try again later.' } }), { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(SAMPLE) }] } }] }), { status: 200 });
  };
  const r = await extractWithGemini({
    apiKey: 'k',
    model: 'gemini-3.8-flash',
    imageBase64: IMG,
    mimeType: 'image/jpeg',
    fetchFn,
    sleepFn: async (ms) => { delays.push(ms); }
  });
  assert.deepEqual(r.style, SAMPLE);
  assert.equal(n, 3);
  assert.deepEqual(delays, [1000, 2000]);
});

test('Gemini 503 after two retries says Google is busy', async () => {
  let n = 0;
  const delays = [];
  const fetchFn = async () => {
    n++;
    return new Response(JSON.stringify({ error: { message: 'high demand' } }), { status: 503 });
  };
  let err;
  try {
    await extractWithGemini({ apiKey: 'k', model: 'm', imageBase64: IMG, mimeType: 'image/png', fetchFn, sleepFn: async (ms) => { delays.push(ms); } });
  } catch (e) { err = e; }
  assert.match(err?.message || '', /Google is busy, try again in a minute/);
  assert.equal(err.statusCode, 503);
  assert.equal(n, 3);
  assert.deepEqual(delays, [1000, 2000]);
});

test('Gemini 429 limit 0 is not retried and says this model needs billing', async () => {
  let n = 0;
  const fetchFn = async () => {
    n++;
    return new Response(
      JSON.stringify({ error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details. limit: 0' } }),
      { status: 429 }
    );
  };
  let err;
  try {
    await extractWithGemini({
      apiKey: 'k',
      model: 'gemini-4-neon',
      imageBase64: IMG,
      mimeType: 'image/jpeg',
      fetchFn,
      sleepFn: async () => { throw new Error('should not sleep on 429'); }
    });
  } catch (e) { err = e; }
  assert.match(err?.message || '', /this model needs billing/);
  assert.equal(err.statusCode, 429);
  assert.equal(n, 1);
});

test('xAI credit and spending-limit errors say the account is out of credits', async () => {
  const fetchFn = async () =>
    new Response(
      JSON.stringify({ error: { message: 'Your team is out of credits', type: 'permission_denied', code: 'spending_limit' } }),
      { status: 403 }
    );
  let err;
  try {
    await extractWithXai({ apiKey: 'XK', model: 'grok-4.7', imageBase64: IMG, mimeType: 'image/jpeg', fetchFn });
  } catch (e) { err = e; }
  assert.match(err?.message || '', /xAI account is out of credits/);
  assert.equal(err.statusCode, 403);
});
test('HTTP server end to end with a mocked provider', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pis-srv-'));
  const fetchFn = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(SAMPLE) }] } }] }), { status: 200 });
  const srv = createServer({ env: { GEMINI_API_KEY: 'TOPSECRET' }, fetchFn, dataDir });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;
  const post = (p, body, headers = {}) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

  const cfgText = await (await fetch(`${base}/api/config`)).text();
  assert.ok(!cfgText.includes('TOPSECRET'), 'config must not leak the key');
  assert.equal(JSON.parse(cfgText).providers.gemini.enabled, true);

  const html = await fetch(`${base}/`);
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-security-policy'), /script-src 'self'/);

  const ex = await (await post('/api/extract', { provider: 'gemini', imageBase64: IMG, mimeType: 'image/jpeg' })).json();
  assert.equal(ex.ok, true);
  assert.equal(ex.check.ok, true);

  const v = await (await post('/api/validate', { text: 'Sure!\n```json\n' + JSON.stringify(SAMPLE) + '\n```' })).json();
  assert.equal(v.check.ok, true);

  const saved = await post('/api/styles', { name: 'Test style', style: SAMPLE, source: { provider: 'gemini' } });
  assert.equal(saved.status, 201);
  const { record } = await saved.json();
  const list = await (await fetch(`${base}/api/styles`)).json();
  assert.equal(list.styles.filter((x) => !x.preset).length, 1); // presets are listed too

  const meme = await (await post('/api/compose', { styleId: record.id, subject: 'dog in a server room', topText: 'IT WORKS' })).json();
  assert.match(meme.prompt, /dog in a server room/);

  assert.equal((await fetch(`${base}/api/styles/..%2F..%2Fsecret`)).status, 400);
  assert.equal((await post('/api/styles', { name: 'x', style: SAMPLE }, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await post('/api/extract', { provider: 'gemini' }, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/extract', { provider: 'anthropic', imageBase64: IMG, mimeType: 'image/jpeg' })).status, 400);

  const big = await fetch(`${base}/api/extract`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(13 * 1024 * 1024) }).catch((e) => e);
  assert.ok(big instanceof Error || big.status === 413, 'oversized body is refused');

  assert.equal((await fetch(`${base}/api/styles/${record.id}`, { method: 'DELETE' })).status, 200);
});
